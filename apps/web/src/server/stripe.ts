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
  idempotencyKey?: string,
): Promise<{ readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: StripeApiError }> {
  const headers: Record<string, string> = {
    authorization: `Bearer ${secretKey}`,
  };

  if (idempotencyKey) headers["idempotency-key"] = idempotencyKey;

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
    `vapor-customer-${opts.accountId}`,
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
  readonly previousSubscriptionId?: string | null;
  readonly attemptGeneration?: number;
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
    `vapor-checkout-${opts.accountId}-${opts.priceId}-${opts.attemptGeneration ?? opts.previousSubscriptionId ?? "first"}`,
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

export async function getStripeEventAccountId(event: StripeWebhookEvent, store: BillingDeviceStore): Promise<string | null> {
  const obj = asRecord(event.data?.object);
  if (!obj) return null;
  const customerId = extractStripeId(obj["customer"]);
  const subscriptionId = event.type.startsWith("customer.subscription.") ? asString(obj["id"]) : extractStripeId(obj["subscription"]);
  return resolveAccountIdForStripeObject(store, obj, customerId, subscriptionId);
}

export interface StripeWebhookEvent {
  readonly id: string;
  readonly created: number;
  readonly type: string;
  readonly data?: { readonly object?: Record<string, unknown> };
}

/** Reconcile from Stripe's current subscription, never from an out-of-order invoice snapshot. */
export async function handleStripeWebhookEvent(
  event: StripeWebhookEvent,
  store: BillingDeviceStore,
  nowMs: number,
  opts: { readonly secretKey: string; readonly priceId: string; readonly fetchImpl?: typeof fetch; readonly expectedAccountId?: string },
): Promise<{ readonly handled: boolean; readonly subscription: SubscriptionRecord | null }> {
  const obj = asRecord(event.data?.object);
  const supported = new Set([
    "checkout.session.completed", "customer.subscription.created", "customer.subscription.updated",
    "customer.subscription.deleted", "invoice.paid", "invoice.payment_failed",
  ]);
  if (!obj || !supported.has(event.type)) return { handled: false, subscription: null };
  const parent = asRecord(obj["parent"]);
  const details = asRecord(parent?.["subscription_details"]);
  const subscriptionId = event.type.startsWith("customer.subscription.")
    ? asString(obj["id"])
    : extractStripeId(obj["subscription"]) ?? extractStripeId(details?.["subscription"]);
  if (!subscriptionId) return { handled: false, subscription: null };

  const current = await stripeRequest<Record<string, unknown>>(
    opts.secretKey, "GET", `/subscriptions/${encodeURIComponent(subscriptionId)}`,
    undefined, opts.fetchImpl,
  );
  if (!current.ok) throw new Error(`Stripe subscription reconciliation failed (${current.error.status}).`);
  let subscription = current.data;
  if (asString(subscription["id"]) !== subscriptionId) throw new Error("Stripe returned a mismatched subscription.");
  const customerId = extractStripeId(subscription["customer"]);
  const accountId = await resolveAccountIdForStripeObject(store, subscription, customerId, subscriptionId);
  if (!accountId || !customerId) return { handled: false, subscription: null };
  if (opts.expectedAccountId && accountId !== opts.expectedAccountId) throw new Error("Stripe account routing mismatch.");
  const existing = await store.getSubscriptionByAccountId(accountId);
  if (existing?.stripeCustomerId && existing.stripeCustomerId !== customerId) {
    throw new Error("Stripe customer does not match the linked account.");
  }
  if (existing?.stripeSubscriptionId && existing.stripeSubscriptionId !== subscriptionId) {
    const previous = await stripeRequest<Record<string, unknown>>(opts.secretKey, "GET", `/subscriptions/${encodeURIComponent(existing.stripeSubscriptionId)}`, undefined, opts.fetchImpl);
    if (!previous.ok) throw new Error("Current linked subscription could not be reconciled.");
    if (extractStripeId(previous.data["customer"]) !== customerId || asString(previous.data["id"]) !== existing.stripeSubscriptionId) throw new Error("Linked subscription customer mismatch.");
    const eligible = (record: Record<string, unknown>) => {
      const items = asRecord(record["items"]);
      return isSubscriptionActive(asString(record["status"])) && Array.isArray(items?.["data"]) &&
        items["data"].some((item) => extractStripeId(asRecord(item)?.["price"]) === opts.priceId);
    };
    if (eligible(previous.data) || !eligible(subscription)) subscription = previous.data;
  }
  const selectedSubscriptionId = asString(subscription["id"])!;
  const items = asRecord(subscription["items"]);
  const itemRows = Array.isArray(items?.["data"]) ? items["data"] : [];
  const matchingItem = itemRows.map(asRecord).find((item) => extractStripeId(item?.["price"]) === opts.priceId);
  // Other products sold from the same Stripe account cannot unlock Vapor Pro.
  if (!matchingItem && existing?.stripeSubscriptionId !== selectedSubscriptionId) {
    return { handled: false, subscription: null };
  }
  const status = asString(subscription["status"]) ?? "inactive";
  const periodEnd = subscription["current_period_end"] ?? matchingItem?.["current_period_end"];
  const record = await store.upsertSubscription({
    accountId, stripeCustomerId: customerId, stripeSubscriptionId: selectedSubscriptionId,
    plan: matchingItem && isSubscriptionActive(status) ? "pro" : "free", status,
    currentPeriodEndMs: typeof periodEnd === "number" && Number.isFinite(periodEnd) ? periodEnd * 1000 : null,
    cancelAtPeriodEnd: subscription["cancel_at_period_end"] === true,
    updatedAtMs: nowMs,
  });
  return { handled: true, subscription: record };
}

/** Called only inside the account DO's serialized operation queue. */
export async function getOrCreateCheckout(opts: {
  readonly secretKey: string; readonly priceId: string; readonly accountId: string; readonly email: string;
  readonly appOrigin: string; readonly store: BillingDeviceStore; readonly nowMs: number; readonly fetchImpl?: typeof fetch;
}): Promise<Response> {
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  const subscription = await opts.store.getSubscriptionByAccountId(opts.accountId);
  if (subscription?.plan === "pro" && isSubscriptionActive(subscription.status)) return json({ ok: true, url: `${opts.appOrigin}/account` });
  const customer = await ensureStripeCustomer(opts);
  if (!customer.ok) return json({ ok: false, error: { code: "STRIPE_ERROR", message: customer.error.message } }, 502);
  let attempt = await opts.store.getCheckoutAttempt(opts.accountId);
  if (attempt?.sessionId) {
    const current = await stripeRequest<Record<string, unknown>>(opts.secretKey, "GET", `/checkout/sessions/${encodeURIComponent(attempt.sessionId)}`, undefined, opts.fetchImpl);
    if (!current.ok) return json({ ok: false, error: { code: "STRIPE_ERROR", message: current.error.message } }, 502);
    if (current.data["customer"] !== customer.customerId) throw new Error("Checkout customer mismatch.");
    if (current.data["status"] === "open" && typeof current.data["url"] === "string") return json({ ok: true, url: current.data["url"] });
    if (current.data["status"] === "complete") {
      const subscriptionId = extractStripeId(current.data["subscription"]);
      if (!subscriptionId) return json({ ok: false, error: { code: "PAYMENT_PROCESSING", message: "Your payment is processing. Return to your account in a moment." } }, 409);
      const result = await handleStripeWebhookEvent({ id: "checkout-reconcile", created: Math.floor(opts.nowMs / 1000), type: "checkout.session.completed", data: { object: { subscription: subscriptionId, customer: customer.customerId } } }, opts.store, opts.nowMs, {
        secretKey: opts.secretKey, priceId: opts.priceId, expectedAccountId: opts.accountId,
        ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}),
      });
      if (result.subscription?.plan === "pro" && isSubscriptionActive(result.subscription.status)) return json({ ok: true, url: `${opts.appOrigin}/account` });
      if (!["canceled", "incomplete_expired"].includes(result.subscription?.status ?? "")) return json({ ok: false, error: { code: "PAYMENT_PROCESSING", message: "Manage your existing payment in your account before starting another subscription." } }, 409);
    } else if (current.data["status"] !== "expired") {
      return json({ ok: false, error: { code: "CHECKOUT_UNAVAILABLE", message: "Checkout is temporarily unavailable. Please try again." } }, 503);
    }
    attempt = { accountId: opts.accountId, generation: attempt.generation + 1, sessionId: null, url: null };
  }
  attempt ??= { accountId: opts.accountId, generation: 0, sessionId: null, url: null };
  // Commit the intent before contacting Stripe. An uncertain create retries this key.
  await opts.store.saveCheckoutAttempt(attempt);
  const created = await createStripeCheckoutSession({ secretKey: opts.secretKey, priceId: opts.priceId, customerId: customer.customerId, accountId: opts.accountId, appOrigin: opts.appOrigin, attemptGeneration: attempt.generation,
    ...(opts.fetchImpl ? { fetchImpl: opts.fetchImpl } : {}),
  });
  if (!created.ok) return json({ ok: false, error: { code: "STRIPE_ERROR", message: created.error.message } }, 502);
  await opts.store.saveCheckoutAttempt({ ...attempt, sessionId: created.sessionId, url: created.url });
  return json({ ok: true, url: created.url });
}
