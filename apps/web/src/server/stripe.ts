import {
  isSubscriptionActive,
  type BillingDeviceStore,
  type SubscriptionRecord,
} from "./billing-store";

const STRIPE_API_BASE = "https://api.stripe.com/v1";
const DEFAULT_WEBHOOK_TOLERANCE_SECS = 300; // 5 minutes

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  const normA = a.toLowerCase();
  const normB = b.toLowerCase();
  if (normA.length !== normB.length || normA.length === 0) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < normA.length; i++) {
    diff |= normA.charCodeAt(i) ^ normB.charCodeAt(i);
  }
  return diff === 0;
}

export async function computeStripeSignatureHmac(
  payload: string,
  secret: string,
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return bytesToHex(new Uint8Array(sig));
}

export async function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  nowSecs = Math.floor(Date.now() / 1000),
  toleranceSecs = DEFAULT_WEBHOOK_TOLERANCE_SECS,
): Promise<boolean> {
  if (!signatureHeader || !webhookSecret) {
    return false;
  }

  let timestamp: number | null = null;
  const v1Signatures: string[] = [];

  for (const part of signatureHeader.split(",")) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (key === "t") {
      const parsed = Number(val);
      if (Number.isInteger(parsed) && parsed > 0) {
        timestamp = parsed;
      }
    } else if (key === "v1" && val.length > 0) {
      v1Signatures.push(val);
    }
  }

  if (timestamp === null || v1Signatures.length === 0) {
    return false;
  }

  if (Math.abs(nowSecs - timestamp) > toleranceSecs) {
    return false;
  }

  const signedPayload = `${timestamp}.${rawBody}`;
  const expected = await computeStripeSignatureHmac(signedPayload, webhookSecret);

  for (const candidate of v1Signatures) {
    if (constantTimeEqualHex(expected, candidate)) {
      return true;
    }
  }
  return false;
}

export interface StripeApiError {
  readonly status: number;
  readonly message: string;
  readonly type?: string | undefined;
  readonly code?: string | undefined;
}

async function stripeRequest<T>(
  secretKey: string,
  method: "GET" | "POST",
  path: string,
  params?: Record<string, string>,
  fetchImpl: typeof fetch = fetch,
): Promise<{ readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: StripeApiError }> {
  const headers: Record<string, string> = {
    authorization: `Bearer ${secretKey}`,
  };

  let body: string | undefined;
  if (method === "POST" && params) {
    const form = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      form.append(k, v);
    }
    body = form.toString();
    headers["content-type"] = "application/x-www-form-urlencoded";
  }

  const init: RequestInit = { method, headers };
  if (body !== undefined) {
    init.body = body;
  }
  const res = await fetchImpl(`${STRIPE_API_BASE}${path}`, init);

  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(text) as Record<string, unknown>;
  } catch {
    // non-JSON error body
  }

  if (!res.ok) {
    const errObj =
      typeof parsed["error"] === "object" && parsed["error"] !== null
        ? (parsed["error"] as Record<string, unknown>)
        : null;
    return {
      ok: false,
      error: {
        status: res.status,
        message:
          typeof errObj?.["message"] === "string"
            ? errObj["message"]
            : `Stripe API request failed (${res.status})`,
        type: typeof errObj?.["type"] === "string" ? errObj["type"] : undefined,
        code: typeof errObj?.["code"] === "string" ? errObj["code"] : undefined,
      },
    };
  }

  return { ok: true, data: parsed as T };
}

export async function ensureStripeCustomer(opts: {
  readonly secretKey: string;
  readonly store: BillingDeviceStore;
  readonly accountId: string;
  readonly email: string;
  readonly nowMs: number;
  readonly fetchImpl?: typeof fetch | undefined;
}): Promise<
  | { readonly ok: true; readonly customerId: string }
  | { readonly ok: false; readonly error: StripeApiError }
> {
  const existing = await opts.store.getSubscriptionByAccountId(opts.accountId);
  if (existing?.stripeCustomerId) {
    return { ok: true, customerId: existing.stripeCustomerId };
  }

  const created = await stripeRequest<{ id: string }>(
    opts.secretKey,
    "POST",
    "/customers",
    {
      email: opts.email,
      "metadata[account_id]": opts.accountId,
    },
    opts.fetchImpl,
  );

  if (!created.ok) {
    return created;
  }

  await opts.store.upsertSubscription({
    accountId: opts.accountId,
    stripeCustomerId: created.data.id,
    updatedAtMs: opts.nowMs,
  });

  return { ok: true, customerId: created.data.id };
}

export async function createStripeCheckoutSession(opts: {
  readonly secretKey: string;
  readonly priceId: string;
  readonly customerId: string;
  readonly accountId: string;
  readonly appOrigin: string;
  readonly fetchImpl?: typeof fetch | undefined;
}): Promise<
  | { readonly ok: true; readonly url: string; readonly sessionId: string }
  | { readonly ok: false; readonly error: StripeApiError }
> {
  const origin = opts.appOrigin.replace(/\/+$/, "");
  const res = await stripeRequest<{ id: string; url: string | null }>(
    opts.secretKey,
    "POST",
    "/checkout/sessions",
    {
      mode: "subscription",
      customer: opts.customerId,
      "line_items[0][price]": opts.priceId,
      "line_items[0][quantity]": "1",
      success_url: `${origin}/account?checkout=success`,
      cancel_url: `${origin}/pricing?checkout=canceled`,
      client_reference_id: opts.accountId,
      "metadata[account_id]": opts.accountId,
      "subscription_data[metadata][account_id]": opts.accountId,
      allow_promotion_codes: "true",
    },
    opts.fetchImpl,
  );

  if (!res.ok) {
    return res;
  }

  if (!res.data.url) {
    return {
      ok: false,
      error: { status: 502, message: "Stripe Checkout Session did not return a URL." },
    };
  }

  return { ok: true, url: res.data.url, sessionId: res.data.id };
}

export async function createStripePortalSession(opts: {
  readonly secretKey: string;
  readonly customerId: string;
  readonly appOrigin: string;
  readonly portalConfigId?: string | undefined;
  readonly fetchImpl?: typeof fetch | undefined;
}): Promise<
  | { readonly ok: true; readonly url: string }
  | { readonly ok: false; readonly error: StripeApiError }
> {
  const origin = opts.appOrigin.replace(/\/+$/, "");
  const params: Record<string, string> = {
    customer: opts.customerId,
    return_url: `${origin}/account`,
  };
  if (opts.portalConfigId?.trim()) {
    params["configuration"] = opts.portalConfigId.trim();
  }

  const res = await stripeRequest<{ url: string | null }>(
    opts.secretKey,
    "POST",
    "/billing_portal/sessions",
    params,
    opts.fetchImpl,
  );

  if (!res.ok) {
    return res;
  }

  if (!res.data.url) {
    return {
      ok: false,
      error: { status: 502, message: "Stripe Billing Portal did not return a URL." },
    };
  }

  return { ok: true, url: res.data.url };
}

function asRecord(val: unknown): Record<string, unknown> | null {
  return typeof val === "object" && val !== null && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function asString(val: unknown): string | null {
  return typeof val === "string" && val.length > 0 ? val : null;
}

function extractStripeId(val: unknown): string | null {
  if (typeof val === "string" && val.length > 0) return val;
  const obj = asRecord(val);
  return obj ? asString(obj["id"]) : null;
}

function extractAccountIdFromMetadata(obj: Record<string, unknown> | null): string | null {
  if (!obj) return null;
  const meta = asRecord(obj["metadata"]);
  return meta ? asString(meta["account_id"]) : null;
}

async function resolveAccountIdForStripeObject(
  store: BillingDeviceStore,
  obj: Record<string, unknown>,
  customerId: string | null,
  subscriptionId: string | null,
): Promise<string | null> {
  const fromMeta = extractAccountIdFromMetadata(obj);
  if (fromMeta) return fromMeta;

  const clientRef = asString(obj["client_reference_id"]);
  if (clientRef) return clientRef;

  if (subscriptionId) {
    const bySub = await store.getSubscriptionByStripeSubscriptionId(subscriptionId);
    if (bySub) return bySub.accountId;
  }

  if (customerId) {
    const byCust = await store.getSubscriptionByStripeCustomerId(customerId);
    if (byCust) return byCust.accountId;
  }

  return null;
}

export interface StripeWebhookEvent {
  readonly id?: string;
  readonly type: string;
  readonly data?: {
    readonly object?: Record<string, unknown>;
  };
}

export async function handleStripeWebhookEvent(
  event: StripeWebhookEvent,
  store: BillingDeviceStore,
  nowMs: number,
): Promise<{ readonly handled: boolean; readonly subscription: SubscriptionRecord | null }> {
  const obj = asRecord(event.data?.object);
  if (!obj) {
    return { handled: false, subscription: null };
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const customerId = extractStripeId(obj["customer"]);
      const subscriptionId = extractStripeId(obj["subscription"]);
      const accountId = await resolveAccountIdForStripeObject(
        store,
        obj,
        customerId,
        subscriptionId,
      );
      if (!accountId) {
        return { handled: false, subscription: null };
      }

      const paymentStatus = asString(obj["payment_status"]);
      const status =
        paymentStatus === "paid" || paymentStatus === "no_payment_required"
          ? "active"
          : "incomplete";

      const sub = await store.upsertSubscription({
        accountId,
        stripeCustomerId: customerId ?? undefined,
        stripeSubscriptionId: subscriptionId ?? undefined,
        plan: isSubscriptionActive(status) ? "pro" : "free",
        status,
        updatedAtMs: nowMs,
      });
      return { handled: true, subscription: sub };
    }

    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const subscriptionId = asString(obj["id"]);
      const customerId = extractStripeId(obj["customer"]);
      const accountId = await resolveAccountIdForStripeObject(
        store,
        obj,
        customerId,
        subscriptionId,
      );
      if (!accountId) {
        return { handled: false, subscription: null };
      }

      const rawStatus =
        event.type === "customer.subscription.deleted"
          ? "canceled"
          : (asString(obj["status"]) ?? "inactive");
      const periodEndSecs =
        typeof obj["current_period_end"] === "number"
          ? obj["current_period_end"]
          : null;
      const cancelAtPeriodEnd = Boolean(obj["cancel_at_period_end"]);

      const sub = await store.upsertSubscription({
        accountId,
        stripeCustomerId: customerId ?? undefined,
        stripeSubscriptionId: subscriptionId ?? undefined,
        plan: isSubscriptionActive(rawStatus) ? "pro" : "free",
        status: rawStatus,
        currentPeriodEndMs: periodEndSecs !== null ? periodEndSecs * 1000 : undefined,
        cancelAtPeriodEnd,
        updatedAtMs: nowMs,
      });
      return { handled: true, subscription: sub };
    }

    case "invoice.paid": {
      const customerId = extractStripeId(obj["customer"]);
      const subscriptionId = extractStripeId(obj["subscription"]);
      const accountId = await resolveAccountIdForStripeObject(
        store,
        obj,
        customerId,
        subscriptionId,
      );
      if (!accountId) {
        return { handled: false, subscription: null };
      }

      let periodEndMs: number | undefined;
      const lines = asRecord(obj["lines"]);
      const dataArr = Array.isArray(lines?.["data"]) ? lines["data"] : null;
      const firstLine = dataArr && dataArr.length > 0 ? asRecord(dataArr[0]) : null;
      const period = firstLine ? asRecord(firstLine["period"]) : null;
      if (period && typeof period["end"] === "number") {
        periodEndMs = period["end"] * 1000;
      }

      const sub = await store.upsertSubscription({
        accountId,
        stripeCustomerId: customerId ?? undefined,
        stripeSubscriptionId: subscriptionId ?? undefined,
        plan: "pro",
        status: "active",
        currentPeriodEndMs: periodEndMs,
        updatedAtMs: nowMs,
      });
      return { handled: true, subscription: sub };
    }

    case "invoice.payment_failed": {
      const customerId = extractStripeId(obj["customer"]);
      const subscriptionId = extractStripeId(obj["subscription"]);
      const accountId = await resolveAccountIdForStripeObject(
        store,
        obj,
        customerId,
        subscriptionId,
      );
      if (!accountId) {
        return { handled: false, subscription: null };
      }

      const sub = await store.upsertSubscription({
        accountId,
        stripeCustomerId: customerId ?? undefined,
        stripeSubscriptionId: subscriptionId ?? undefined,
        plan: "free",
        status: "past_due",
        updatedAtMs: nowMs,
      });
      return { handled: true, subscription: sub };
    }

    default:
      return { handled: false, subscription: null };
  }
}
