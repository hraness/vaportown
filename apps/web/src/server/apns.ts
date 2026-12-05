export interface ApnsConfig {
  readonly keyP8: string;
  readonly keyId: string;
  readonly teamId: string;
  readonly bundleId: string;
}

export interface ApnsPushTarget {
  readonly apnsToken: string;
  readonly environment?: string | null;
}

export interface ApnsNotificationPayload {
  readonly title: string;
  readonly subtitle?: string;
  readonly body: string;
  readonly sound?: string;
  readonly category?: string;
  readonly threadId?: string;
  readonly vapor?: Record<string, unknown>;
}

export interface ApnsSendResult {
  readonly ok: boolean;
  readonly status: number;
  readonly apnsId?: string | undefined;
  readonly reason?: string | undefined;
  readonly invalidToken?: boolean | undefined;
}

export interface ApnsJwtCacheEntry {
  readonly cacheKey: string;
  readonly token: string;
  readonly issuedAtSecs: number;
}

const JWT_TTL_SECS = 50 * 60; // 50 minutes (Apple allows up to 60 min)

let defaultJwtCache: ApnsJwtCacheEntry | null = null;

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlEncodeJson(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return base64UrlEncode(bytes);
}

/**
 * Decodes a PKCS#8 PEM private key (supporting literal or escaped \n) into DER bytes.
 */
export function decodePkcs8Pem(pem: string): ArrayBuffer {
  const normalized = pem.replace(/\\n/g, "\n");
  const stripped = normalized
    .replace(/-----[A-Z0-9 ]+-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(stripped);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Generates or returns a cached APNs ES256 provider authentication JWT (valid 50 minutes).
 */
export async function getApnsJwt(
  config: ApnsConfig,
  nowSecs = Math.floor(Date.now() / 1000),
  cacheHolder?: { current: ApnsJwtCacheEntry | null },
): Promise<string> {
  const cacheKey = `${config.teamId}:${config.keyId}`;
  const current = cacheHolder ? cacheHolder.current : defaultJwtCache;

  if (
    current &&
    current.cacheKey === cacheKey &&
    nowSecs - current.issuedAtSecs < JWT_TTL_SECS &&
    nowSecs >= current.issuedAtSecs
  ) {
    return current.token;
  }

  const pkcs8Der = decodePkcs8Pem(config.keyP8);
  const signingKey = await crypto.subtle.importKey(
    "pkcs8",
    pkcs8Der,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );

  const headerPart = base64UrlEncodeJson({ alg: "ES256", kid: config.keyId });
  const payloadPart = base64UrlEncodeJson({ iss: config.teamId, iat: nowSecs });
  const signingInput = `${headerPart}.${payloadPart}`;

  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    signingKey,
    new TextEncoder().encode(signingInput),
  );

  // Web Crypto ECDSA P-256 returns raw IEEE P1363 (r || s, 64 bytes), matching JWS ES256.
  const token = `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
  const entry: ApnsJwtCacheEntry = { cacheKey, token, issuedAtSecs: nowSecs };

  if (cacheHolder) {
    cacheHolder.current = entry;
  } else {
    defaultJwtCache = entry;
  }

  return token;
}

export function resolveApnsEndpoint(apnsToken: string, environment?: string | null): string {
  const host =
    environment === "sandbox"
      ? "api.sandbox.push.apple.com"
      : "api.push.apple.com";
  return `https://${host}/3/device/${encodeURIComponent(apnsToken)}`;
}

export async function sendApnsPush(
  config: ApnsConfig,
  target: ApnsPushTarget,
  notification: ApnsNotificationPayload,
  opts?: {
    readonly fetchImpl?: typeof fetch | undefined;
    readonly nowSecs?: number | undefined;
    readonly cacheHolder?: { current: ApnsJwtCacheEntry | null } | undefined;
  },
): Promise<ApnsSendResult> {
  const fetchImpl = opts?.fetchImpl ?? fetch;
  const jwt = await getApnsJwt(config, opts?.nowSecs, opts?.cacheHolder);
  const url = resolveApnsEndpoint(target.apnsToken, target.environment);

  const alert: Record<string, string> = {
    title: notification.title.slice(0, 80),
    body: notification.body.slice(0, 256),
  };
  if (notification.subtitle) {
    alert["subtitle"] = notification.subtitle.slice(0, 80);
  }

  const aps: Record<string, unknown> = {
    alert,
    sound: notification.sound ?? "default",
  };
  if (notification.category) {
    aps["category"] = notification.category;
  }
  if (notification.threadId) {
    aps["thread-id"] = notification.threadId;
  }

  const body: Record<string, unknown> = { aps };
  if (notification.vapor) {
    body["vapor"] = Object.fromEntries(Object.entries(notification.vapor).map(([key, value]) => [key, typeof value === "string" ? value.slice(0, 128) : value]));
  }

  const res = await fetchImpl(url, {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: {
      authorization: `bearer ${jwt}`,
      "apns-topic": config.bundleId,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const apnsId = res.headers.get("apns-id") ?? undefined;
  if (res.ok) {
    return { ok: true, status: res.status, apnsId };
  }

  let reason: string | undefined;
  try {
    const parsed = (await res.json()) as { reason?: unknown };
    if (typeof parsed.reason === "string") {
      reason = parsed.reason;
    }
  } catch {
    // ignore non-JSON body
  }

  const invalidToken =
    res.status === 410 ||
    reason === "BadDeviceToken" ||
    reason === "Unregistered";

  return {
    ok: false,
    status: res.status,
    apnsId,
    reason,
    invalidToken,
  };
}

export interface PoolEventNotification {
  readonly dedupeKey: string;
  readonly notification: ApnsNotificationPayload;
}

function asObj(val: unknown): Record<string, unknown> | null {
  return typeof val === "object" && val !== null && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asStr(val: unknown): string | null {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

/**
 * Translates notable Vapor `PoolEvent`s into APNs push notifications.
 * Returns null for non-notifiable events.
 */
export function buildPushForPoolEvent(
  event: Record<string, unknown>,
  hostId: string,
  hostName: string,
): PoolEventNotification | null {
  const type = asStr(event["type"]);
  if (!type) return null;

  switch (type) {
    case "limit_hit": {
      const accountId =
        asStr(event["account_id"]) ??
        asStr(event["accountId"]) ??
        asStr(event["account"]) ??
        "account";
      const provider = asStr(event["provider"]);
      const label = provider ? `${provider} (${accountId})` : accountId;
      return {
        dedupeKey: `limit_hit:${hostId}:${accountId}`,
        notification: {
          title: "Rate limit hit",
          subtitle: hostName,
          body: `${label} hit its usage limit on ${hostName}.`,
          threadId: `vapor-host-${hostId}`,
          category: "VAPOR_LIMIT",
          vapor: { eventType: type, hostId, hostName, accountId },
        },
      };
    }

    case "reset_eligible": {
      const accountId =
        asStr(event["account_id"]) ??
        asStr(event["accountId"]) ??
        asStr(event["account"]) ??
        "account";
      return {
        dedupeKey: `reset_eligible:${hostId}:${accountId}`,
        notification: {
          title: "Account reset ready",
          subtitle: hostName,
          body: `${accountId} is eligible for reset on ${hostName}.`,
          threadId: `vapor-host-${hostId}`,
          category: "VAPOR_RESET",
          vapor: { eventType: type, hostId, hostName, accountId },
        },
      };
    }

    case "handoff_committed": {
      const fromAccount =
        asStr(event["from_account_id"]) ??
        asStr(event["from_account"]) ??
        asStr(event["from"]) ??
        "previous account";
      const toAccount =
        asStr(event["to_account_id"]) ??
        asStr(event["to_account"]) ??
        asStr(event["to"]) ??
        "next account";
      return {
        dedupeKey: `handoff_committed:${hostId}:${fromAccount}:${toAccount}`,
        notification: {
          title: "Handoff committed",
          subtitle: hostName,
          body: `Rotated from ${fromAccount} to ${toAccount} on ${hostName}.`,
          threadId: `vapor-host-${hostId}`,
          category: "VAPOR_HANDOFF",
          vapor: { eventType: type, hostId, hostName, fromAccount, toAccount },
        },
      };
    }

    case "task_updated": {
      const task = asObj(event["task"]) ?? event;
      const rawStatus = (
        asStr(task["status"]) ??
        asStr(task["state"]) ??
        ""
      ).toLowerCase();
      if (
        rawStatus !== "waiting" &&
        rawStatus !== "exited" &&
        rawStatus !== "failed"
      ) {
        return null;
      }

      const taskId = asStr(task["id"]) ?? asStr(task["task_id"]) ?? "task";
      const taskTitle =
        asStr(task["title"]) ??
        asStr(task["name"]) ??
        asStr(task["prompt"]) ??
        taskId;

      const title =
        rawStatus === "waiting"
          ? "Task waiting for input"
          : rawStatus === "failed"
            ? "Task failed"
            : "Task exited";

      return {
        dedupeKey: `task_updated:${hostId}:${taskId}:${rawStatus}`,
        notification: {
          title,
          subtitle: hostName,
          body: `${taskTitle} is ${rawStatus} on ${hostName}.`,
          threadId: `vapor-task-${taskId}`,
          category: "VAPOR_TASK",
          vapor: { eventType: type, hostId, hostName, taskId, status: rawStatus },
        },
      };
    }

    default:
      return null;
  }
}
