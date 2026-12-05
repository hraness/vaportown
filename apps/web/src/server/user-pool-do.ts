import { getOrCreateCheckout, handleStripeWebhookEvent, type StripeWebhookEvent } from "./stripe";
import type { D1DatabaseLike } from "@vaportown/db";
import {
  buildPushForPoolEvent,
  sendApnsPush,
  type ApnsConfig,
  type ApnsJwtCacheEntry,
} from "./apns";
import { createD1BillingStore, isSubscriptionActive, type BillingDeviceStore } from "./billing-store";

export interface WebSocketLike {
  accept?(): void;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
  addEventListener(type: "close" | "error", listener: () => void): void;
}

export interface WebSocketPairLike {
  readonly 0: WebSocketLike;
  readonly 1: WebSocketLike;
}

export interface DurableObjectStateLike {
  readonly id?: { toString(): string };
  waitUntil?(promise: Promise<unknown>): void;
}

export interface DurableObjectStubLike {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}

export interface DurableObjectNamespaceLike {
  idFromName(name: string): unknown;
  get(id: unknown): DurableObjectStubLike;
}

export interface UserPoolEnv {
  readonly DB?: D1DatabaseLike;
  readonly STRIPE_SECRET_KEY?: string;
  readonly STRIPE_PRICE_ID?: string;
  readonly APP_ORIGIN?: string;
  readonly APNS_KEY_P8?: string;
  readonly APNS_KEY_ID?: string;
  readonly APNS_TEAM_ID?: string;
  readonly APNS_BUNDLE_ID?: string;
  /** Test-only overrides (not set in Cloudflare runtime). */
  readonly __billingStore?: BillingDeviceStore;
  readonly __fetchImpl?: typeof fetch;
  readonly __createWebSocketPair?: () => WebSocketPairLike;
  readonly __createUpgradeResponse?: (client: WebSocketLike) => Response;
  readonly __rpcTimeoutMs?: number;
  readonly __pushCooldownMs?: number;
  readonly __nowMs?: () => number;
}

interface HostConnection {
  readonly deviceId: string;
  pendingMessages: Promise<void>;
  readonly hostId: string;
  hostName: string;
  ws: WebSocketLike;
  accounts: Record<string, unknown>[];
  leases: Record<string, unknown>[];
  tasks: Record<string, unknown>[];
  projects: Record<string, unknown>[];
  version: string;
  lastSeenSecs: number;
  connectedAtSecs: number;
}

interface PendingRpc {
  readonly hostId: string;
  readonly resolve: (value: { status: number; body: unknown }) => void;
  readonly reject: (err: Error) => void;
  readonly timer: ReturnType<typeof setTimeout>;
}

const DEFAULT_RPC_TIMEOUT_MS = 15_000;
const DEFAULT_PUSH_COOLDOWN_MS = 60_000;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response([204, 205, 304].includes(status) ? null : JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function asObj(val: unknown): Record<string, unknown> | null {
  return typeof val === "object" && val !== null && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asObjArray(val: unknown): Record<string, unknown>[] {
  if (!Array.isArray(val)) return [];
  const out: Record<string, unknown>[] = [];
  for (const item of val) {
    const obj = asObj(item);
    if (obj) out.push(obj);
  }
  return out;
}

function asStr(val: unknown): string | null {
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
}

/** Credentials and machine-local auth paths never cross the cloud relay boundary. */
export function redactRelayValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactRelayValue);
  const obj = asObj(value);
  if (!obj) return value;
  return Object.fromEntries(Object.entries(obj)
    .filter(([key]) => !["config_dir", "access_token", "refresh_token", "token_hash", "authorization"].includes(key.toLowerCase()))
    .map(([key, item]) => [key, redactRelayValue(item)]));
}

function defaultCreateWebSocketPair(): WebSocketPairLike {
  const Ctor = (globalThis as unknown as { WebSocketPair?: new () => WebSocketPairLike })
    .WebSocketPair;
  if (!Ctor) {
    throw new Error("WebSocketPair is not available in this runtime.");
  }
  return new Ctor();
}

function defaultCreateUpgradeResponse(client: WebSocketLike): Response {
  return new Response(null, {
    status: 101,
    webSocket: client,
  } as unknown as ResponseInit);
}

/**
 * Per-user Cloudflare Durable Object that relays live Vapor state between
 * connected Mac/Linux host agents (`vapord`) and remote clients (Vapor iOS / CLI / web),
 * and dispatches APNs push alerts on critical PoolEvents.
 */
export class UserPoolDO {
  private readonly ctx: DurableObjectStateLike;
  private readonly env: UserPoolEnv;
  private readonly hosts = new Map<string, HostConnection>();
  private readonly clients = new Set<WebSocketLike>();
  private readonly clientDeviceIds = new Map<WebSocketLike, string>();
  private readonly pendingRpcs = new Map<string, PendingRpc>();
  private readonly pushCooldowns = new Map<string, number>();
  private readonly apnsJwtCache: { current: ApnsJwtCacheEntry | null } = { current: null };
  private accountId: string | null = null;
  private reconciliationQueue: Promise<unknown> = Promise.resolve();

  constructor(ctx: DurableObjectStateLike, env: UserPoolEnv) {
    this.ctx = ctx;
    this.env = env;
  }

  private nowMs(): number {
    return this.env.__nowMs ? this.env.__nowMs() : Date.now();
  }

  private nowSecs(): number {
    return Math.floor(this.nowMs() / 1000);
  }

  private resolveApnsConfig(): ApnsConfig | null {
    const keyP8 = this.env.APNS_KEY_P8?.trim();
    const keyId = this.env.APNS_KEY_ID?.trim();
    const teamId = this.env.APNS_TEAM_ID?.trim();
    const bundleId = this.env.APNS_BUNDLE_ID?.trim();
    if (!keyP8 || !keyId || !teamId || !bundleId) {
      return null;
    }
    return { keyP8, keyId, teamId, bundleId };
  }

  private resolveStore(): BillingDeviceStore | null {
    if (this.env.__billingStore) return this.env.__billingStore;
    if (this.env.DB) return createD1BillingStore(this.env.DB);
    return null;
  }

  private buildMergedSnapshot() {
    const accounts: Record<string, unknown>[] = [];
    const leases: Record<string, unknown>[] = [];
    for (const host of this.hosts.values()) {
      for (const acc of host.accounts) {
        accounts.push({ ...acc, host_id: host.hostId });
      }
      for (const lease of host.leases) {
        leases.push({ ...lease, host_id: host.hostId });
      }
    }
    return {
      accounts,
      leases,
      generated_at_secs: this.nowSecs(),
      metadata: {},
    };
  }

  private buildMergedTasks(): Record<string, unknown>[] {
    const tasks: Record<string, unknown>[] = [];
    for (const host of this.hosts.values()) {
      for (const task of host.tasks) {
        tasks.push({
          ...task,
          host_id: host.hostId,
          host_name: host.hostName,
        });
      }
    }
    return tasks;
  }

  private buildMergedProjects(): Record<string, unknown>[] {
    const projects: Record<string, unknown>[] = [];
    for (const host of this.hosts.values()) {
      for (const project of host.projects) {
        projects.push({
          ...project,
          host_id: host.hostId,
          host_name: host.hostName,
        });
      }
    }
    return projects;
  }

  private broadcastToClients(event: Record<string, unknown>): void {
    const encoded = JSON.stringify(event);
    for (const client of Array.from(this.clients)) {
      try {
        client.send(encoded);
      } catch {
        this.clients.delete(client);
      }
    }
  }

  private broadcastMergedSnapshot(): void {
    this.broadcastToClients({
      type: "snapshot",
      ...this.buildMergedSnapshot(),
    });
  }

  private applyPoolEventToHost(host: HostConnection, event: Record<string, unknown>): void {
    const type = asStr(event["type"]);
    host.lastSeenSecs = this.nowSecs();

    if (type === "snapshot") {
      const snap = asObj(event["snapshot"]) ?? event;
      if (snap) {
        if (Array.isArray(snap["accounts"])) {
          host.accounts = asObjArray(snap["accounts"]);
        }
        if (Array.isArray(snap["leases"])) {
          host.leases = asObjArray(snap["leases"]);
        }
      }
      return;
    }

    if (type === "task_updated") {
      const task = asObj(event["task"]) ?? event;
      if (task) {
        const taskId = asStr(task["id"]) ?? asStr(task["task_id"]);
        if (taskId) {
          const idx = host.tasks.findIndex(
            (t) => (asStr(t["id"]) ?? asStr(t["task_id"])) === taskId,
          );
          if (idx >= 0) {
            host.tasks[idx] = { ...host.tasks[idx], ...task };
          } else {
            host.tasks.push(task);
          }
        }
      }
      return;
    }

    if (type === "account_updated") {
      const account = asObj(event["account"]) ?? event;
      const accountId = asStr(account["id"]);
      if (accountId) {
        const index = host.accounts.findIndex((item) => item["id"] === accountId);
        if (index < 0) host.accounts.push(account); else host.accounts[index] = account;
      }
      return;
    }
    if (type === "usage_observed") {
      const accountId = asStr(event["account_id"]);
      const account = host.accounts.find((item) => item["id"] === accountId);
      if (account) account["usage"] = event["usage"];
      return;
    }
    if (type === "lease_acquired") {
      const lease = asObj(event["lease"]) ?? event;
      host.leases = host.leases.filter((item) => item["token"] !== lease["token"]);
      host.leases.push(lease);
      return;
    }
    if (type === "lease_released") {
      host.leases = host.leases.filter((item) => item["token"] !== event["token"]);
      return;
    }

    if (type === "task_removed") {
      const taskId = asStr(event["task_id"]) ?? asStr(event["id"]);
      if (taskId) {
        host.tasks = host.tasks.filter(
          (t) => (asStr(t["id"]) ?? asStr(t["task_id"])) !== taskId,
        );
      }
    }
  }

  private async maybeDispatchApnsPush(
    host: HostConnection,
    event: Record<string, unknown>,
  ): Promise<void> {
    const apnsConfig = this.resolveApnsConfig();
    const store = this.resolveStore();
    if (!apnsConfig || !store || !this.accountId) {
      return;
    }

    const built = buildPushForPoolEvent(event, host.hostId, host.hostName);
    if (!built) {
      return;
    }

    const nowMs = this.nowMs();
    const cooldownMs = this.env.__pushCooldownMs ?? DEFAULT_PUSH_COOLDOWN_MS;
    const lastSentMs = this.pushCooldowns.get(built.dedupeKey);
    if (lastSentMs !== undefined && nowMs - lastSentMs < cooldownMs) {
      return;
    }
    this.pushCooldowns.set(built.dedupeKey, nowMs);

    const devices = await store.listPushDevicesByAccount(this.accountId);
    if (devices.length === 0) {
      return;
    }

    const nowSecs = Math.floor(nowMs / 1000);
    await Promise.allSettled(
      devices.map(async (device) => {
        if (!device.apnsToken) return;
        const result = await sendApnsPush(
          apnsConfig,
          {
            apnsToken: device.apnsToken,
            environment: device.apnsEnvironment,
          },
          built.notification,
          {
            fetchImpl: this.env.__fetchImpl,
            nowSecs,
            cacheHolder: this.apnsJwtCache,
          },
        );
        if (result.invalidToken && this.accountId) {
          await store.clearDevicePushTokenIfMatch(device.id, device.apnsToken, device.apnsEnvironment);
        }
      }),
    );
  }

  private async handleAgentMessage(host: HostConnection, rawData: unknown): Promise<void> {
    if (typeof rawData !== "string" || rawData.length > 1_048_576) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      return;
    }
    const msg = asObj(redactRelayValue(parsed));
    if (!msg) return;

    if (this.hosts.get(host.hostId) !== host) return;
    const type = asStr(msg["type"]);
    host.lastSeenSecs = this.nowSecs();

    if (type === "ping") {
      try {
        host.ws.send(JSON.stringify({ type: "pong", ts: this.nowSecs() }));
      } catch {
        // ignore send errors
      }
      return;
    }

    if (type === "host_hello") {
      const name = asStr(msg["host_name"]) ?? asStr(msg["hostName"]);
      if (name) host.hostName = name;
      const version = asStr(msg["version"]);
      if (version) host.version = version;

      const snapshot = asObj(msg["snapshot"]);
      if (Array.isArray(msg["accounts"])) {
        host.accounts = asObjArray(msg["accounts"]);
      } else if (snapshot && Array.isArray(snapshot["accounts"])) {
        host.accounts = asObjArray(snapshot["accounts"]);
      }

      if (Array.isArray(msg["leases"])) {
        host.leases = asObjArray(msg["leases"]);
      } else if (snapshot && Array.isArray(snapshot["leases"])) {
        host.leases = asObjArray(snapshot["leases"]);
      }

      if (Array.isArray(msg["tasks"])) {
        host.tasks = asObjArray(msg["tasks"]);
      }
      if (Array.isArray(msg["projects"])) {
        host.projects = asObjArray(msg["projects"]);
      }

      this.broadcastMergedSnapshot();
      return;
    }

    if (type === "pool_event") {
      const event = asObj(msg["event"]) ?? msg;
      this.applyPoolEventToHost(host, event);

      if (asStr(event["type"]) === "snapshot") {
        this.broadcastMergedSnapshot();
      } else {
        this.broadcastToClients({
          ...event,
          host_id: host.hostId,
          host_name: host.hostName,
        });
      }

      if (["task_updated", "task_removed", "account_updated", "usage_observed", "lease_acquired", "lease_released"].includes(asStr(event["type"]) ?? "")) {
        this.broadcastMergedSnapshot();
      }
      // A slow APNs connection must never hold up a daemon's RPC responses.
      const push = this.maybeDispatchApnsPush(host, event).catch(() => undefined);
      this.ctx.waitUntil?.(push);
      return;
    }

    if (type === "rpc_response") {
      const reqId = asStr(msg["request_id"]) ?? asStr(msg["id"]);
      if (!reqId) return;
      const pending = this.pendingRpcs.get(reqId);
      if (!pending || pending.hostId !== host.hostId) return;
      this.pendingRpcs.delete(reqId);
      clearTimeout(pending.timer);

      const rawStatus = msg["status"];
      if (rawStatus !== undefined && (typeof rawStatus !== "number" || !Number.isInteger(rawStatus) || rawStatus < 200 || rawStatus > 599)) {
        pending.resolve({ status: 502, body: { ok: false, error: { code: "INVALID_HOST_RESPONSE" } } });
        return;
      }
      const status = typeof rawStatus === "number" ? rawStatus : msg["ok"] === false ? 500 : 200;
      const body = msg["body"] !== undefined ? msg["body"] : msg["result"] ?? { ok: status < 400 };
      pending.resolve({ status, body });
    }
  }

  private removeHost(hostId: string, ws: WebSocketLike): void {
    const existing = this.hosts.get(hostId);
    if (!existing || existing.ws !== ws) return;
    this.hosts.delete(hostId);

    for (const [reqId, pending] of Array.from(this.pendingRpcs.entries())) {
      if (pending.hostId === hostId) {
        this.pendingRpcs.delete(reqId);
        clearTimeout(pending.timer);
        pending.reject(new Error(`Host ${hostId} disconnected before completing RPC.`));
      }
    }

    this.broadcastMergedSnapshot();
  }

  private selectTargetHost(opts: {
    readonly explicitHostId?: string | null;
    readonly taskId?: string | null;
    readonly projectIdOrPath?: string | null;
    readonly accountId?: string | null;
  }): HostConnection | null {
    if (opts.explicitHostId) {
      return this.hosts.get(opts.explicitHostId) ?? null;
    }

    const matches = Array.from(this.hosts.values()).filter((host) => {
      if (opts.taskId) return host.tasks.some((task) => (asStr(task["id"]) ?? asStr(task["task_id"])) === opts.taskId);
      if (opts.projectIdOrPath) return host.projects.some((project) => [project["id"], project["path"], project["name"]].includes(opts.projectIdOrPath));
      if (opts.accountId) return host.accounts.some((account) => (asStr(account["id"]) ?? asStr(account["account_id"])) === opts.accountId);
      return false;
    });
    if (matches.length === 1) return matches[0]!;
    if (matches.length > 1) return null; // Local IDs and project names are not globally unique.

    if (opts.taskId || opts.projectIdOrPath || opts.accountId) return null;

    // Fallback only for untargeted requests.
    const first = this.hosts.values().next();
    return first.done ? null : first.value;
  }

  private async dispatchRpcToHost(
    host: HostConnection,
    method: string,
    path: string,
    body: unknown,
  ): Promise<Response> {
    const requestId = `rpc_${crypto.randomUUID().replaceAll("-", "")}`;
    const timeoutMs = this.env.__rpcTimeoutMs ?? DEFAULT_RPC_TIMEOUT_MS;

    const promise = new Promise<{ status: number; body: unknown }>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingRpcs.delete(requestId);
        reject(new Error(`RPC ${method} ${path} timed out after ${timeoutMs}ms.`));
      }, timeoutMs);

      this.pendingRpcs.set(requestId, {
        hostId: host.hostId,
        resolve,
        reject,
        timer,
      });
    });

    try {
      host.ws.send(
        JSON.stringify({
          type: "rpc_request",
          request_id: requestId,
          method,
          path,
          body,
        }),
      );
    } catch (err) {
      const pending = this.pendingRpcs.get(requestId);
      if (pending) {
        this.pendingRpcs.delete(requestId);
        clearTimeout(pending.timer);
      }
      return jsonResponse(
        {
          ok: false,
          error: {
            code: "HOST_UNREACHABLE",
            message: err instanceof Error ? err.message : "Failed to send RPC to host.",
          },
        },
        502,
      );
    }

    try {
      const result = await promise;
      return jsonResponse(result.body, result.status);
    } catch (err) {
      return jsonResponse(
        {
          ok: false,
          error: {
            code: "RPC_TIMEOUT",
            message: err instanceof Error ? err.message : "Host RPC failed.",
          },
        },
        504,
      );
    }
  }

  private async revalidateConnections(): Promise<void> {
    const store = this.resolveStore();
    if (!this.accountId || !store) return;
    const [subscription, devices] = await Promise.all([
      store.getSubscriptionByAccountId(this.accountId), store.listActiveDevicesByAccount(this.accountId),
    ]);
    const active = subscription?.plan === "pro" && isSubscriptionActive(subscription.status);
    const deviceIds = new Set(devices.map((device) => device.id));
    for (const host of this.hosts.values()) {
      if (!active || !deviceIds.has(host.deviceId)) {
        host.ws.close(1008, "Device or subscription no longer authorized");
        this.removeHost(host.hostId, host.ws);
      }
    }
    for (const client of this.clients) {
      if (!active || !deviceIds.has(this.clientDeviceIds.get(client) ?? "")) {
        this.clients.delete(client); this.clientDeviceIds.delete(client);
        client.close(1008, "Device or subscription no longer authorized");
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    const method = request.method.toUpperCase();

    const headerAccountId = request.headers.get("x-vapor-account-id")?.trim();
    if (headerAccountId && this.accountId && this.accountId !== headerAccountId) {
      return jsonResponse({ error: { code: "ACCOUNT_MISMATCH" } }, 403);
    }
    if (headerAccountId) this.accountId = headerAccountId;
    await this.revalidateConnections();
    if (pathname === "/internal/revalidate" && method === "POST") return jsonResponse({ ok: true });
    if (pathname === "/internal/checkout" && method === "POST") {
      const body = await request.json() as { email: string };
      const operation = this.reconciliationQueue.then(async () => {
        const store = this.resolveStore();
        if (!store || !this.accountId || !this.env.STRIPE_SECRET_KEY || !this.env.STRIPE_PRICE_ID || !this.env.APP_ORIGIN) throw new Error("Checkout unavailable.");
        return getOrCreateCheckout({ secretKey: this.env.STRIPE_SECRET_KEY, priceId: this.env.STRIPE_PRICE_ID, accountId: this.accountId, email: body.email,
          store, appOrigin: this.env.APP_ORIGIN.replace(/\/+$/, ""), nowMs: this.nowMs(),
          ...(this.env.__fetchImpl ? { fetchImpl: this.env.__fetchImpl } : {}),
        });
      });
      this.reconciliationQueue = operation.catch(() => undefined);
      return operation;
    }
    if (pathname === "/internal/reconcile" && method === "POST") {
      const event = await request.json() as StripeWebhookEvent;
      const operation = this.reconciliationQueue.then(async () => {
        const store = this.resolveStore();
        if (!store || !this.env.STRIPE_SECRET_KEY || !this.env.STRIPE_PRICE_ID) throw new Error("Billing reconciliation unavailable.");
        const result = await handleStripeWebhookEvent(event, store, this.nowMs(), {
          secretKey: this.env.STRIPE_SECRET_KEY, priceId: this.env.STRIPE_PRICE_ID,
          ...(this.accountId ? { expectedAccountId: this.accountId } : {}),
          ...(this.env.__fetchImpl ? { fetchImpl: this.env.__fetchImpl } : {}),
        });
        if (result.subscription && result.subscription.accountId !== this.accountId) throw new Error("Reconciliation account mismatch.");
        await this.revalidateConnections();
        return jsonResponse({ ok: true, received: true, handled: result.handled });
      });
      this.reconciliationQueue = operation.catch(() => undefined);
      return operation;
    }


    const deviceId = request.headers.get("x-vapor-device-id") ?? "";
    const createPair = this.env.__createWebSocketPair ?? defaultCreateWebSocketPair;
    const createUpgrade =
      this.env.__createUpgradeResponse ?? defaultCreateUpgradeResponse;

    // 1. Agent WebSocket: /api/relay/agent/ws?hostId=...&hostName=...
    if (pathname === "/api/relay/agent/ws" && method === "GET") {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
        return jsonResponse(
          { ok: false, error: { code: "UPGRADE_REQUIRED", message: "Expected WebSocket upgrade." } },
          426,
        );
      }

      const hostId =
        url.searchParams.get("hostId")?.trim() ||
        url.searchParams.get("host_id")?.trim() ||
        `host_${crypto.randomUUID().slice(0, 8)}`;
      const hostName =
        url.searchParams.get("hostName")?.trim() ||
        url.searchParams.get("host_name")?.trim() ||
        hostId;

      const pair = createPair();
      const client = pair[0];
      const server = pair[1];
      server.accept?.();

      const previous = this.hosts.get(hostId);
      if (previous) {
        try {
          previous.ws.close(1000, "Replaced by newer connection");
        } catch {
          // ignore
        }
      }

      const nowSecs = this.nowSecs();
      const hostConn: HostConnection = {
        deviceId, pendingMessages: Promise.resolve(),
        hostId,
        hostName,
        ws: server,
        accounts: [],
        leases: [],
        tasks: [],
        projects: [],
        version: "unknown",
        lastSeenSecs: nowSecs,
        connectedAtSecs: nowSecs,
      };
      this.hosts.set(hostId, hostConn);

      server.addEventListener("message", (event) => {
        hostConn.pendingMessages = hostConn.pendingMessages.then(async () => {
          await this.revalidateConnections();
          await this.handleAgentMessage(hostConn, event.data);
        }).catch(() => { server.close(1011, "Authorization unavailable"); this.removeHost(hostId, server); });
        this.ctx.waitUntil?.(hostConn.pendingMessages);
      });
      server.addEventListener("close", () => {
        this.removeHost(hostId, server);
      });
      server.addEventListener("error", () => {
        this.removeHost(hostId, server);
      });

      return createUpgrade(client);
    }

    // 2. Client WebSocket: /api/relay/v1/events
    if (pathname === "/api/relay/v1/events" && method === "GET") {
      if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
        return jsonResponse(
          { ok: false, error: { code: "UPGRADE_REQUIRED", message: "Expected WebSocket upgrade." } },
          426,
        );
      }

      const pair = createPair();
      const client = pair[0];
      const server = pair[1];
      server.accept?.();
      this.clients.add(server);
      this.clientDeviceIds.set(server, deviceId);

      server.addEventListener("close", () => {
        this.clients.delete(server);
        this.clientDeviceIds.delete(server);
      });
      server.addEventListener("error", () => {
        this.clients.delete(server);
        this.clientDeviceIds.delete(server);
      });

      // Immediately send merged PoolEvent snapshot matching vapor-proto wire format
      try {
        server.send(
          JSON.stringify({
            type: "snapshot",
            ...this.buildMergedSnapshot(),
          }),
        );
      } catch {
        this.clients.delete(server);
      }

      return createUpgrade(client);
    }

    // 3. Client REST Reads (merged across connected hosts)
    if (pathname === "/api/relay/v1/health" && method === "GET") {
      return jsonResponse({
        status: "ok", version: "1",
        ok: true,
        relay: true,
        connected_hosts: this.hosts.size,
        connected_clients: this.clients.size,
        generated_at_secs: this.nowSecs(),
      });
    }

    if (pathname === "/api/relay/v1/hosts" && method === "GET") {
      const hosts = Array.from(this.hosts.values()).map((h) => ({
        host_id: h.hostId,
        name: h.hostName,
        version: h.version,
        last_seen_secs: h.lastSeenSecs,
        connected_at_secs: h.connectedAtSecs,
        online: true,
        account_count: h.accounts.length,
        active_tasks: h.tasks.filter((task) => !["exited", "failed"].includes(String(task["state"] ?? task["status"]))).length,
        project_count: h.projects.length,
      }));
      return jsonResponse(hosts);
    }

    if (pathname === "/api/relay/v1/snapshot" && method === "GET") {
      return jsonResponse(this.buildMergedSnapshot());
    }

    if (pathname === "/api/relay/v1/tasks" && method === "GET") {
      return jsonResponse(this.buildMergedTasks());
    }

    if (pathname === "/api/relay/v1/projects" && method === "GET") {
      return jsonResponse(this.buildMergedProjects());
    }

    // 4. Client REST Mutations (routed via rpc_request to target host agent)
    const relaySubPath = pathname.startsWith("/api/relay")
      ? pathname.slice("/api/relay".length)
      : pathname;
    const rpcPath = url.searchParams.get("force") === "true" ? `${relaySubPath}?force=true` : relaySubPath;

    let body: unknown = null;
    if (method !== "GET" && method !== "HEAD") {
      try {
        const text = await request.text();
        if (text.trim().length > 0) {
          body = JSON.parse(text);
        }
      } catch {
        return jsonResponse(
          { ok: false, error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } },
          400,
        );
      }
    }

    const bodyObj = asObj(body);
    const explicitHostId =
      url.searchParams.get("host_id")?.trim() ||
      url.searchParams.get("hostId")?.trim() ||
      asStr(bodyObj?.["host_id"]) ||
      asStr(bodyObj?.["hostId"]);

    // POST /api/relay/v1/dispatch
    if (pathname === "/api/relay/v1/dispatch" && method === "POST") {
      const seenAccounts = new Set<string>();
      for (const connected of this.hosts.values()) for (const account of connected.accounts) {
        const id = asStr(account["id"]);
        if (id && seenAccounts.has(id)) return jsonResponse({ ok: false, error: { code: "SHARED_ACCOUNT_UNCOORDINATED", message: "This account is advertised by multiple hosts; choose separate host pools until shared capacity is coordinated." } }, 409);
        if (id) seenAccounts.add(id);
      }
      const projectKey =
        asStr(bodyObj?.["project_id"]) ??
        asStr(bodyObj?.["project"]) ??
        asStr(bodyObj?.["cwd"]);
      const host = this.selectTargetHost({
        explicitHostId,
        projectIdOrPath: projectKey,
      });
      if (!host) {
        return jsonResponse(
          { ok: false, error: { code: "NO_HOST_ONLINE", message: "No online host available for dispatch." } },
          503,
        );
      }
      return this.dispatchRpcToHost(host, method, rpcPath, body);
    }

    // POST /api/relay/v1/probe
    if (pathname === "/api/relay/v1/probe" && method === "POST") {
      const host = this.selectTargetHost({ explicitHostId });
      if (!host) {
        return jsonResponse(
          { ok: false, error: { code: "NO_HOST_ONLINE", message: "No online host available for probe." } },
          503,
        );
      }
      return this.dispatchRpcToHost(host, method, rpcPath, body);
    }

    // POST /api/relay/v1/tasks/:id/focus
    const taskFocusMatch = pathname.match(/^\/api\/relay\/v1\/tasks\/([^/]+)\/focus$/);
    if (taskFocusMatch && method === "POST") {
      const taskId = decodeURIComponent(taskFocusMatch[1]!);
      const host = this.selectTargetHost({ explicitHostId, taskId });
      if (!host) {
        return jsonResponse(
          { ok: false, error: { code: "NO_HOST_ONLINE", message: "No online host owns this task." } },
          503,
        );
      }
      return this.dispatchRpcToHost(host, method, rpcPath, body);
    }

    // DELETE /api/relay/v1/tasks/:id
    const taskDeleteMatch = pathname.match(/^\/api\/relay\/v1\/tasks\/([^/]+)$/);
    if (taskDeleteMatch && method === "DELETE") {
      const taskId = decodeURIComponent(taskDeleteMatch[1]!);
      const host = this.selectTargetHost({ explicitHostId, taskId });
      if (!host) {
        return jsonResponse(
          { ok: false, error: { code: "NO_HOST_ONLINE", message: "No online host owns this task." } },
          503,
        );
      }
      return this.dispatchRpcToHost(host, method, rpcPath, body);
    }

    // POST /api/relay/v1/accounts/:id/hold|unhold|claim-reset
    const accountActionMatch = pathname.match(
      /^\/api\/relay\/v1\/accounts\/([^/]+)\/(hold|unhold|claim-reset)$/,
    );
    if (accountActionMatch && method === "POST") {
      const targetAccountId = decodeURIComponent(accountActionMatch[1]!);
      const host = this.selectTargetHost({
        explicitHostId,
        accountId: targetAccountId,
      });
      if (!host) {
        return jsonResponse(
          { ok: false, error: { code: "NO_HOST_ONLINE", message: "No online host owns this account." } },
          503,
        );
      }
      return this.dispatchRpcToHost(host, method, rpcPath, body);
    }

    // DELETE /api/relay/v1/accounts/:id
    const accountDeleteMatch = pathname.match(/^\/api\/relay\/v1\/accounts\/([^/]+)$/);
    if (accountDeleteMatch && method === "DELETE") {
      const targetAccountId = decodeURIComponent(accountDeleteMatch[1]!);
      const host = this.selectTargetHost({
        explicitHostId,
        accountId: targetAccountId,
      });
      if (!host) {
        return jsonResponse(
          { ok: false, error: { code: "NO_HOST_ONLINE", message: "No online host owns this account." } },
          503,
        );
      }
      return this.dispatchRpcToHost(host, method, rpcPath, body);
    }

    return jsonResponse(
      { ok: false, error: { code: "NOT_FOUND", message: "Unknown relay endpoint." } },
      404,
    );
  }
}
