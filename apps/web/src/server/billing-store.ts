import type { D1DatabaseLike } from "@vaportown/db";

export interface SubscriptionRecord {
  readonly accountId: string;
  readonly stripeCustomerId: string | null;
  readonly stripeSubscriptionId: string | null;
  readonly plan: string;
  readonly status: string;
  readonly currentPeriodEndMs: number | null;
  readonly cancelAtPeriodEnd: boolean;
  readonly updatedAtMs: number;
}

export interface SubscriptionUpsertInput {
  readonly accountId: string;
  readonly stripeCustomerId?: string | null | undefined;
  readonly stripeSubscriptionId?: string | null | undefined;
  readonly plan?: string | undefined;
  readonly status?: string | undefined;
  readonly currentPeriodEndMs?: number | null | undefined;
  readonly cancelAtPeriodEnd?: boolean | undefined;
  readonly updatedAtMs: number;
}

export type DeviceAuthCodeStatus = "pending" | "approved" | "consumed";

export interface DeviceAuthCodeRecord {
  readonly deviceCodeHash: string;
  readonly userCode: string;
  readonly deviceName: string;
  readonly deviceKind: string;
  readonly hostId: string | null;
  readonly accountId: string | null;
  readonly status: DeviceAuthCodeStatus;
  readonly createdAtMs: number;
  readonly expiresAtMs: number;
}

export interface DeviceRecord {
  readonly id: string;
  readonly accountId: string;
  readonly name: string;
  readonly kind: string;
  readonly hostId: string | null;
  readonly tokenHash: string;
  readonly apnsToken: string | null;
  readonly apnsEnvironment: string | null;
  readonly lastSeenAtMs: number;
  readonly createdAtMs: number;
  readonly revokedAtMs: number | null;
}

export interface PublicDeviceView {
  readonly id: string;
  readonly name: string;
  readonly kind: string;
  readonly hostId: string | null;
  readonly hasPushToken: boolean;
  readonly apnsEnvironment: string | null;
  readonly lastSeenAtMs: number;
  readonly createdAtMs: number;
}

export function toPublicDeviceView(device: DeviceRecord): PublicDeviceView {
  return {
    id: device.id,
    name: device.name,
    kind: device.kind,
    hostId: device.hostId,
    hasPushToken: Boolean(device.apnsToken),
    apnsEnvironment: device.apnsEnvironment,
    lastSeenAtMs: device.lastSeenAtMs,
    createdAtMs: device.createdAtMs,
  };
}

export function isSubscriptionActive(status: string | null | undefined): boolean {
  return status === "active" || status === "trialing";
}

export interface CheckoutAttemptRecord {
  readonly accountId: string;
  readonly generation: number;
  readonly sessionId: string | null;
  readonly url: string | null;
}

export interface BillingDeviceStore {
  getCheckoutAttempt(accountId: string): Promise<CheckoutAttemptRecord | null>;
  saveCheckoutAttempt(attempt: CheckoutAttemptRecord): Promise<void>;
  // Subscriptions
  getSubscriptionByAccountId(accountId: string): Promise<SubscriptionRecord | null>;
  getSubscriptionByStripeCustomerId(customerId: string): Promise<SubscriptionRecord | null>;
  getSubscriptionByStripeSubscriptionId(subscriptionId: string): Promise<SubscriptionRecord | null>;
  upsertSubscription(input: SubscriptionUpsertInput): Promise<SubscriptionRecord>;

  // Device Auth Codes
  insertDeviceAuthCode(record: DeviceAuthCodeRecord): Promise<void>;
  getDeviceAuthCodeByHash(deviceCodeHash: string): Promise<DeviceAuthCodeRecord | null>;
  getDeviceAuthCodeByUserCode(userCode: string): Promise<DeviceAuthCodeRecord | null>;
  approveDeviceAuthCode(
    userCode: string,
    accountId: string,
    nowMs: number,
  ): Promise<
    | { readonly ok: true; readonly record: DeviceAuthCodeRecord }
    | { readonly ok: false; readonly reason: "NOT_FOUND" | "EXPIRED" | "ALREADY_PROCESSED" }
  >;
  consumeApprovedDeviceAuthCode(
    deviceCodeHash: string,
    nowMs: number,
  ): Promise<
    | { readonly ok: true; readonly record: DeviceAuthCodeRecord }
    | {
        readonly ok: false;
        readonly reason: "NOT_FOUND" | "EXPIRED" | "PENDING" | "ALREADY_CONSUMED";
      }
  >;

  /** Code consumption and credential insertion share one D1 transaction. */
  redeemDeviceAuthCode(deviceCodeHash: string, deviceId: string, tokenHash: string, nowMs: number): Promise<
    | { readonly ok: true; readonly device: DeviceRecord }
    | { readonly ok: false; readonly reason: "NOT_FOUND" | "EXPIRED" | "PENDING" | "ALREADY_CONSUMED" }
  >;

  // Devices
  getDeviceById(deviceId: string): Promise<DeviceRecord | null>;
  insertDevice(device: DeviceRecord): Promise<void>;
  getDeviceByTokenHash(tokenHash: string): Promise<DeviceRecord | null>;
  listActiveDevicesByAccount(accountId: string): Promise<readonly DeviceRecord[]>;
  listPushDevicesByAccount(accountId: string): Promise<readonly DeviceRecord[]>;
  touchDeviceLastSeen(deviceId: string, nowMs: number): Promise<void>;
  updateDevicePushToken(
    deviceId: string,
    accountId: string,
    apnsToken: string | null,
    apnsEnvironment: string | null,
    nowMs: number,
  ): Promise<boolean>;
  clearDevicePushTokenIfMatch(deviceId: string, token: string, environment: string | null): Promise<void>;
  revokeDevice(deviceId: string, accountId: string, nowMs: number): Promise<boolean>;
}

interface RawSubscriptionRow {
  account_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  plan: string;
  status: string;
  current_period_end_ms: number | null;
  cancel_at_period_end: number;
  updated_at_ms: number;
}

interface RawDeviceAuthCodeRow {
  device_code_hash: string;
  user_code: string;
  device_name: string;
  device_kind: string;
  host_id: string | null;
  account_id: string | null;
  status: string;
  created_at_ms: number;
  expires_at_ms: number;
}

interface RawDeviceRow {
  id: string;
  account_id: string;
  name: string;
  kind: string;
  host_id: string | null;
  token_hash: string;
  apns_token: string | null;
  apns_environment: string | null;
  last_seen_at_ms: number;
  created_at_ms: number;
  revoked_at_ms: number | null;
}

function mapSubscriptionRow(row: RawSubscriptionRow): SubscriptionRecord {
  return {
    accountId: row.account_id,
    stripeCustomerId: row.stripe_customer_id ?? null,
    stripeSubscriptionId: row.stripe_subscription_id ?? null,
    plan: row.plan,
    status: row.status,
    currentPeriodEndMs: row.current_period_end_ms ?? null,
    cancelAtPeriodEnd: Boolean(row.cancel_at_period_end),
    updatedAtMs: Number(row.updated_at_ms),
  };
}

function mapDeviceAuthCodeRow(row: RawDeviceAuthCodeRow): DeviceAuthCodeRecord {
  return {
    deviceCodeHash: row.device_code_hash,
    userCode: row.user_code,
    deviceName: row.device_name,
    deviceKind: row.device_kind,
    hostId: row.host_id ?? null,
    accountId: row.account_id ?? null,
    status: row.status as DeviceAuthCodeStatus,
    createdAtMs: Number(row.created_at_ms),
    expiresAtMs: Number(row.expires_at_ms),
  };
}

function mapDeviceRow(row: RawDeviceRow): DeviceRecord {
  return {
    id: row.id,
    accountId: row.account_id,
    name: row.name,
    kind: row.kind,
    hostId: row.host_id ?? null,
    tokenHash: row.token_hash,
    apnsToken: row.apns_token ?? null,
    apnsEnvironment: row.apns_environment ?? null,
    lastSeenAtMs: Number(row.last_seen_at_ms),
    createdAtMs: Number(row.created_at_ms),
    revokedAtMs: row.revoked_at_ms === null || row.revoked_at_ms === undefined ? null : Number(row.revoked_at_ms),
  };
}

export function createD1BillingStore(db: D1DatabaseLike): BillingDeviceStore {
  return {
    async getCheckoutAttempt(accountId: string): Promise<CheckoutAttemptRecord | null> {
      const row = await db.prepare("SELECT * FROM checkout_attempts WHERE account_id = ?").bind(accountId).first<{account_id: string; generation: number; session_id: string | null; url: string | null}>();
      return row ? { accountId: row.account_id, generation: row.generation, sessionId: row.session_id, url: row.url } : null;
    },
    async saveCheckoutAttempt(attempt: CheckoutAttemptRecord): Promise<void> {
      await db.prepare(`INSERT INTO checkout_attempts (account_id, generation, session_id, url) VALUES (?, ?, ?, ?)
        ON CONFLICT(account_id) DO UPDATE SET generation = excluded.generation, session_id = excluded.session_id, url = excluded.url`)
        .bind(attempt.accountId, attempt.generation, attempt.sessionId, attempt.url).run();
    },
    async getSubscriptionByAccountId(accountId: string): Promise<SubscriptionRecord | null> {
      const row = await db
        .prepare("SELECT * FROM subscriptions WHERE account_id = ? LIMIT 1")
        .bind(accountId)
        .first<RawSubscriptionRow>();
      return row ? mapSubscriptionRow(row) : null;
    },

    async getSubscriptionByStripeCustomerId(
      customerId: string,
    ): Promise<SubscriptionRecord | null> {
      const row = await db
        .prepare("SELECT * FROM subscriptions WHERE stripe_customer_id = ? LIMIT 1")
        .bind(customerId)
        .first<RawSubscriptionRow>();
      return row ? mapSubscriptionRow(row) : null;
    },

    async getSubscriptionByStripeSubscriptionId(
      subscriptionId: string,
    ): Promise<SubscriptionRecord | null> {
      const row = await db
        .prepare("SELECT * FROM subscriptions WHERE stripe_subscription_id = ? LIMIT 1")
        .bind(subscriptionId)
        .first<RawSubscriptionRow>();
      return row ? mapSubscriptionRow(row) : null;
    },

    async upsertSubscription(input: SubscriptionUpsertInput): Promise<SubscriptionRecord> {
      const existing = await this.getSubscriptionByAccountId(input.accountId);
      const merged: SubscriptionRecord = {
        accountId: input.accountId,
        stripeCustomerId:
          input.stripeCustomerId !== undefined
            ? input.stripeCustomerId
            : (existing?.stripeCustomerId ?? null),
        stripeSubscriptionId:
          input.stripeSubscriptionId !== undefined
            ? input.stripeSubscriptionId
            : (existing?.stripeSubscriptionId ?? null),
        plan: input.plan ?? existing?.plan ?? "free",
        status: input.status ?? existing?.status ?? "inactive",
        currentPeriodEndMs:
          input.currentPeriodEndMs !== undefined
            ? input.currentPeriodEndMs
            : (existing?.currentPeriodEndMs ?? null),
        cancelAtPeriodEnd:
          input.cancelAtPeriodEnd !== undefined
            ? input.cancelAtPeriodEnd
            : (existing?.cancelAtPeriodEnd ?? false),
        updatedAtMs: input.updatedAtMs,
      };

      await db
        .prepare(
          `INSERT INTO subscriptions (
            account_id,
            stripe_customer_id,
            stripe_subscription_id,
            plan,
            status,
            current_period_end_ms,
            cancel_at_period_end,
            updated_at_ms
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(account_id) DO UPDATE SET
            stripe_customer_id = CASE WHEN ? THEN excluded.stripe_customer_id ELSE subscriptions.stripe_customer_id END,
            stripe_subscription_id = CASE WHEN ? THEN excluded.stripe_subscription_id ELSE subscriptions.stripe_subscription_id END,
            plan = CASE WHEN ? THEN excluded.plan ELSE subscriptions.plan END,
            status = CASE WHEN ? THEN excluded.status ELSE subscriptions.status END,
            current_period_end_ms = CASE WHEN ? THEN excluded.current_period_end_ms ELSE subscriptions.current_period_end_ms END,
            cancel_at_period_end = CASE WHEN ? THEN excluded.cancel_at_period_end ELSE subscriptions.cancel_at_period_end END,
            updated_at_ms = MAX(subscriptions.updated_at_ms, excluded.updated_at_ms)`,
        )
        .bind(
          merged.accountId,
          merged.stripeCustomerId,
          merged.stripeSubscriptionId,
          merged.plan,
          merged.status,
          merged.currentPeriodEndMs,
          merged.cancelAtPeriodEnd ? 1 : 0,
          merged.updatedAtMs,
          Number(input.stripeCustomerId !== undefined), Number(input.stripeSubscriptionId !== undefined),
          Number(input.plan !== undefined), Number(input.status !== undefined),
          Number(input.currentPeriodEndMs !== undefined), Number(input.cancelAtPeriodEnd !== undefined),
        )
        .run();

      return (await this.getSubscriptionByAccountId(input.accountId))!;
    },

    async insertDeviceAuthCode(record: DeviceAuthCodeRecord): Promise<void> {
      await db
        .prepare(
          `INSERT INTO device_auth_codes (
            device_code_hash,
            user_code,
            device_name,
            device_kind,
            host_id,
            account_id,
            status,
            created_at_ms,
            expires_at_ms
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          record.deviceCodeHash,
          record.userCode,
          record.deviceName,
          record.deviceKind,
          record.hostId,
          record.accountId,
          record.status,
          record.createdAtMs,
          record.expiresAtMs,
        )
        .run();
    },

    async getDeviceAuthCodeByHash(
      deviceCodeHash: string,
    ): Promise<DeviceAuthCodeRecord | null> {
      const row = await db
        .prepare("SELECT * FROM device_auth_codes WHERE device_code_hash = ? LIMIT 1")
        .bind(deviceCodeHash)
        .first<RawDeviceAuthCodeRow>();
      return row ? mapDeviceAuthCodeRow(row) : null;
    },

    async getDeviceAuthCodeByUserCode(
      userCode: string,
    ): Promise<DeviceAuthCodeRecord | null> {
      const row = await db
        .prepare("SELECT * FROM device_auth_codes WHERE user_code = ? LIMIT 1")
        .bind(userCode)
        .first<RawDeviceAuthCodeRow>();
      return row ? mapDeviceAuthCodeRow(row) : null;
    },

    async approveDeviceAuthCode(userCode: string, accountId: string, nowMs: number) {
      const res = await db
        .prepare(
          `UPDATE device_auth_codes
           SET account_id = ?, status = 'approved'
           WHERE user_code = ? AND status = 'pending' AND expires_at_ms > ?`,
        )
        .bind(accountId, userCode, nowMs)
        .run();

      if ((res.meta.changes ?? 0) > 0) {
        const updated = await this.getDeviceAuthCodeByUserCode(userCode);
        if (updated) {
          return { ok: true as const, record: updated };
        }
      }

      const existing = await this.getDeviceAuthCodeByUserCode(userCode);
      if (!existing) {
        return { ok: false as const, reason: "NOT_FOUND" as const };
      }
      if (existing.expiresAtMs <= nowMs) {
        return { ok: false as const, reason: "EXPIRED" as const };
      }
      return { ok: false as const, reason: "ALREADY_PROCESSED" as const };
    },

    async consumeApprovedDeviceAuthCode(deviceCodeHash: string, nowMs: number) {
      const res = await db
        .prepare(
          `UPDATE device_auth_codes
           SET status = 'consumed'
           WHERE device_code_hash = ? AND status = 'approved' AND account_id IS NOT NULL AND expires_at_ms > ?`,
        )
        .bind(deviceCodeHash, nowMs)
        .run();

      if ((res.meta.changes ?? 0) > 0) {
        const updated = await this.getDeviceAuthCodeByHash(deviceCodeHash);
        if (updated) {
          return { ok: true as const, record: updated };
        }
      }

      const existing = await this.getDeviceAuthCodeByHash(deviceCodeHash);
      if (!existing) {
        return { ok: false as const, reason: "NOT_FOUND" as const };
      }
      if (existing.expiresAtMs <= nowMs) {
        return { ok: false as const, reason: "EXPIRED" as const };
      }
      if (existing.status === "pending") {
        return { ok: false as const, reason: "PENDING" as const };
      }
      return { ok: false as const, reason: "ALREADY_CONSUMED" as const };
    },

    async redeemDeviceAuthCode(deviceCodeHash: string, deviceId: string, tokenHash: string, nowMs: number) {
      await db.batch([
        db.prepare(`INSERT INTO devices (id, account_id, name, kind, host_id, token_hash, last_seen_at_ms, created_at_ms)
          SELECT ?, account_id, device_name, device_kind, host_id, ?, ?, ? FROM device_auth_codes
          WHERE device_code_hash = ? AND status = 'approved' AND account_id IS NOT NULL AND expires_at_ms > ?`)
          .bind(deviceId, tokenHash, nowMs, nowMs, deviceCodeHash, nowMs),
        db.prepare(`UPDATE device_auth_codes SET status = 'consumed'
          WHERE device_code_hash = ? AND EXISTS (SELECT 1 FROM devices WHERE id = ? AND token_hash = ?)`)
          .bind(deviceCodeHash, deviceId, tokenHash),
      ]);
      const device = await this.getDeviceById(deviceId);
      if (device) return { ok: true as const, device };
      const code = await this.getDeviceAuthCodeByHash(deviceCodeHash);
      const reason = !code ? "NOT_FOUND" : code.expiresAtMs <= nowMs ? "EXPIRED" : code.status === "pending" ? "PENDING" : "ALREADY_CONSUMED";
      return { ok: false as const, reason };
    },

    async getDeviceById(deviceId: string): Promise<DeviceRecord | null> {
      const row = await db.prepare("SELECT * FROM devices WHERE id = ? AND revoked_at_ms IS NULL LIMIT 1").bind(deviceId).first<RawDeviceRow>();
      return row ? mapDeviceRow(row) : null;
    },

    async insertDevice(device: DeviceRecord): Promise<void> {
      await db
        .prepare(
          `INSERT INTO devices (
            id,
            account_id,
            name,
            kind,
            host_id,
            token_hash,
            apns_token,
            apns_environment,
            last_seen_at_ms,
            created_at_ms,
            revoked_at_ms
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          device.id,
          device.accountId,
          device.name,
          device.kind,
          device.hostId,
          device.tokenHash,
          device.apnsToken,
          device.apnsEnvironment,
          device.lastSeenAtMs,
          device.createdAtMs,
          device.revokedAtMs,
        )
        .run();
    },

    async getDeviceByTokenHash(tokenHash: string): Promise<DeviceRecord | null> {
      const row = await db
        .prepare(
          "SELECT * FROM devices WHERE token_hash = ? AND revoked_at_ms IS NULL LIMIT 1",
        )
        .bind(tokenHash)
        .first<RawDeviceRow>();
      return row ? mapDeviceRow(row) : null;
    },

    async listActiveDevicesByAccount(accountId: string): Promise<readonly DeviceRecord[]> {
      const res = await db
        .prepare(
          "SELECT * FROM devices WHERE account_id = ? AND revoked_at_ms IS NULL ORDER BY created_at_ms DESC",
        )
        .bind(accountId)
        .all<RawDeviceRow>();
      return res.results.map(mapDeviceRow);
    },

    async listPushDevicesByAccount(accountId: string): Promise<readonly DeviceRecord[]> {
      const res = await db
        .prepare(
          "SELECT * FROM devices WHERE account_id = ? AND revoked_at_ms IS NULL AND apns_token IS NOT NULL AND apns_token != ''",
        )
        .bind(accountId)
        .all<RawDeviceRow>();
      return res.results.map(mapDeviceRow);
    },

    async touchDeviceLastSeen(deviceId: string, nowMs: number): Promise<void> {
      await db
        .prepare("UPDATE devices SET last_seen_at_ms = ? WHERE id = ?")
        .bind(nowMs, deviceId)
        .run();
    },

    async updateDevicePushToken(
      deviceId: string,
      accountId: string,
      apnsToken: string | null,
      apnsEnvironment: string | null,
      nowMs: number,
    ): Promise<boolean> {
      const results = await db.batch([
        db.prepare(`UPDATE devices SET apns_token = NULL, apns_environment = NULL
          WHERE apns_token = ? AND apns_environment = ? AND id != ?
            AND EXISTS (SELECT 1 FROM devices WHERE id = ? AND account_id = ? AND revoked_at_ms IS NULL)`)
          .bind(apnsToken, apnsEnvironment, deviceId, deviceId, accountId),
        db.prepare(`UPDATE devices SET apns_token = ?, apns_environment = ?, last_seen_at_ms = ?
          WHERE id = ? AND account_id = ? AND revoked_at_ms IS NULL`)
          .bind(apnsToken, apnsEnvironment, nowMs, deviceId, accountId),
      ]);
      return (results[1]?.meta.changes ?? 0) > 0;
    },

    async clearDevicePushTokenIfMatch(deviceId: string, token: string, environment: string | null): Promise<void> {
      await db.prepare("UPDATE devices SET apns_token = NULL, apns_environment = NULL WHERE id = ? AND apns_token = ? AND apns_environment IS ?")
        .bind(deviceId, token, environment).run();
    },

    async revokeDevice(
      deviceId: string,
      accountId: string,
      nowMs: number,
    ): Promise<boolean> {
      const res = await db
        .prepare(
          `UPDATE devices
           SET revoked_at_ms = ?
           WHERE id = ? AND account_id = ? AND revoked_at_ms IS NULL`,
        )
        .bind(nowMs, deviceId, accountId)
        .run();
      return (res.meta.changes ?? 0) > 0;
    },
  };
}

export function createInMemoryBillingStore(): BillingDeviceStore {
  const subsByAccount = new Map<string, SubscriptionRecord>();
  const checkoutAttempts = new Map<string, CheckoutAttemptRecord>();
  const codesByHash = new Map<string, DeviceAuthCodeRecord>();
  const codesByUserCode = new Map<string, string>();
  const devicesById = new Map<string, DeviceRecord>();
  const deviceIdByTokenHash = new Map<string, string>();

  return {
    async getCheckoutAttempt(accountId: string): Promise<CheckoutAttemptRecord | null> { return checkoutAttempts.get(accountId) ?? null; },
    async saveCheckoutAttempt(attempt: CheckoutAttemptRecord): Promise<void> { checkoutAttempts.set(attempt.accountId, attempt); },
    async getSubscriptionByAccountId(accountId: string): Promise<SubscriptionRecord | null> {
      return subsByAccount.get(accountId) ?? null;
    },

    async getSubscriptionByStripeCustomerId(
      customerId: string,
    ): Promise<SubscriptionRecord | null> {
      for (const sub of subsByAccount.values()) {
        if (sub.stripeCustomerId === customerId) return sub;
      }
      return null;
    },

    async getSubscriptionByStripeSubscriptionId(
      subscriptionId: string,
    ): Promise<SubscriptionRecord | null> {
      for (const sub of subsByAccount.values()) {
        if (sub.stripeSubscriptionId === subscriptionId) return sub;
      }
      return null;
    },

    async upsertSubscription(input: SubscriptionUpsertInput): Promise<SubscriptionRecord> {
      const existing = subsByAccount.get(input.accountId);
      const merged: SubscriptionRecord = {
        accountId: input.accountId,
        stripeCustomerId:
          input.stripeCustomerId !== undefined
            ? input.stripeCustomerId
            : (existing?.stripeCustomerId ?? null),
        stripeSubscriptionId:
          input.stripeSubscriptionId !== undefined
            ? input.stripeSubscriptionId
            : (existing?.stripeSubscriptionId ?? null),
        plan: input.plan ?? existing?.plan ?? "free",
        status: input.status ?? existing?.status ?? "inactive",
        currentPeriodEndMs:
          input.currentPeriodEndMs !== undefined
            ? input.currentPeriodEndMs
            : (existing?.currentPeriodEndMs ?? null),
        cancelAtPeriodEnd:
          input.cancelAtPeriodEnd !== undefined
            ? input.cancelAtPeriodEnd
            : (existing?.cancelAtPeriodEnd ?? false),
        updatedAtMs: input.updatedAtMs,
      };
      subsByAccount.set(input.accountId, merged);
      return merged;
    },

    async insertDeviceAuthCode(record: DeviceAuthCodeRecord): Promise<void> {
      codesByHash.set(record.deviceCodeHash, record);
      codesByUserCode.set(record.userCode, record.deviceCodeHash);
    },

    async getDeviceAuthCodeByHash(
      deviceCodeHash: string,
    ): Promise<DeviceAuthCodeRecord | null> {
      return codesByHash.get(deviceCodeHash) ?? null;
    },

    async getDeviceAuthCodeByUserCode(
      userCode: string,
    ): Promise<DeviceAuthCodeRecord | null> {
      const hash = codesByUserCode.get(userCode);
      if (!hash) return null;
      return codesByHash.get(hash) ?? null;
    },

    async approveDeviceAuthCode(userCode: string, accountId: string, nowMs: number) {
      const hash = codesByUserCode.get(userCode);
      const existing = hash ? codesByHash.get(hash) : undefined;
      if (!existing) {
        return { ok: false as const, reason: "NOT_FOUND" as const };
      }
      if (existing.expiresAtMs <= nowMs) {
        return { ok: false as const, reason: "EXPIRED" as const };
      }
      if (existing.status !== "pending") {
        return { ok: false as const, reason: "ALREADY_PROCESSED" as const };
      }
      const updated: DeviceAuthCodeRecord = {
        ...existing,
        accountId,
        status: "approved",
      };
      codesByHash.set(existing.deviceCodeHash, updated);
      return { ok: true as const, record: updated };
    },

    async consumeApprovedDeviceAuthCode(deviceCodeHash: string, nowMs: number) {
      const existing = codesByHash.get(deviceCodeHash);
      if (!existing) {
        return { ok: false as const, reason: "NOT_FOUND" as const };
      }
      if (existing.expiresAtMs <= nowMs) {
        return { ok: false as const, reason: "EXPIRED" as const };
      }
      if (existing.status === "pending") {
        return { ok: false as const, reason: "PENDING" as const };
      }
      if (existing.status !== "approved" || !existing.accountId) {
        return { ok: false as const, reason: "ALREADY_CONSUMED" as const };
      }
      const updated: DeviceAuthCodeRecord = {
        ...existing,
        status: "consumed",
      };
      codesByHash.set(deviceCodeHash, updated);
      return { ok: true as const, record: updated };
    },

    async redeemDeviceAuthCode(deviceCodeHash: string, deviceId: string, tokenHash: string, nowMs: number) {
      const code = codesByHash.get(deviceCodeHash);
      if (!code) return { ok: false as const, reason: "NOT_FOUND" as const };
      if (code.expiresAtMs <= nowMs) return { ok: false as const, reason: "EXPIRED" as const };
      if (code.status === "pending") return { ok: false as const, reason: "PENDING" as const };
      if (code.status !== "approved" || !code.accountId) return { ok: false as const, reason: "ALREADY_CONSUMED" as const };
      if (devicesById.has(deviceId) || deviceIdByTokenHash.has(tokenHash)) throw new Error("Duplicate device credential.");
      const device: DeviceRecord = { id: deviceId, accountId: code.accountId, name: code.deviceName,
        kind: code.deviceKind, hostId: code.hostId, tokenHash, apnsToken: null, apnsEnvironment: null,
        lastSeenAtMs: nowMs, createdAtMs: nowMs, revokedAtMs: null };
      codesByHash.set(deviceCodeHash, { ...code, status: "consumed" });
      devicesById.set(deviceId, device); deviceIdByTokenHash.set(tokenHash, deviceId);
      return { ok: true as const, device };
    },

    async getDeviceById(deviceId: string): Promise<DeviceRecord | null> {
      const device = devicesById.get(deviceId);
      return device && device.revokedAtMs === null ? device : null;
    },

    async insertDevice(device: DeviceRecord): Promise<void> {
      devicesById.set(device.id, device);
      deviceIdByTokenHash.set(device.tokenHash, device.id);
    },

    async getDeviceByTokenHash(tokenHash: string): Promise<DeviceRecord | null> {
      const id = deviceIdByTokenHash.get(tokenHash);
      if (!id) return null;
      const dev = devicesById.get(id);
      if (!dev || dev.revokedAtMs !== null) return null;
      return dev;
    },

    async listActiveDevicesByAccount(accountId: string): Promise<readonly DeviceRecord[]> {
      const out: DeviceRecord[] = [];
      for (const dev of devicesById.values()) {
        if (dev.accountId === accountId && dev.revokedAtMs === null) {
          out.push(dev);
        }
      }
      out.sort((a, b) => b.createdAtMs - a.createdAtMs);
      return out;
    },

    async listPushDevicesByAccount(accountId: string): Promise<readonly DeviceRecord[]> {
      const out: DeviceRecord[] = [];
      for (const dev of devicesById.values()) {
        if (
          dev.accountId === accountId &&
          dev.revokedAtMs === null &&
          dev.apnsToken &&
          dev.apnsToken.length > 0
        ) {
          out.push(dev);
        }
      }
      return out;
    },

    async touchDeviceLastSeen(deviceId: string, nowMs: number): Promise<void> {
      const dev = devicesById.get(deviceId);
      if (!dev) return;
      devicesById.set(deviceId, { ...dev, lastSeenAtMs: nowMs });
    },

    async updateDevicePushToken(
      deviceId: string,
      accountId: string,
      apnsToken: string | null,
      apnsEnvironment: string | null,
      nowMs: number,
    ): Promise<boolean> {
      const dev = devicesById.get(deviceId);
      if (!dev || dev.accountId !== accountId || dev.revokedAtMs !== null) {
        return false;
      }
      if (apnsToken) for (const other of devicesById.values()) {
        if (other.id !== deviceId && other.apnsToken === apnsToken && other.apnsEnvironment === apnsEnvironment) {
          devicesById.set(other.id, { ...other, apnsToken: null, apnsEnvironment: null });
        }
      }
      devicesById.set(deviceId, {
        ...dev,
        apnsToken,
        apnsEnvironment,
        lastSeenAtMs: nowMs,
      });
      return true;
    },

    async clearDevicePushTokenIfMatch(deviceId: string, token: string, environment: string | null): Promise<void> {
      const device = devicesById.get(deviceId);
      if (device?.apnsToken === token && device.apnsEnvironment === environment) {
        devicesById.set(deviceId, { ...device, apnsToken: null, apnsEnvironment: null });
      }
    },

    async revokeDevice(
      deviceId: string,
      accountId: string,
      nowMs: number,
    ): Promise<boolean> {
      const dev = devicesById.get(deviceId);
      if (!dev || dev.accountId !== accountId || dev.revokedAtMs !== null) {
        return false;
      }
      devicesById.set(deviceId, { ...dev, revokedAtMs: nowMs });
      return true;
    },
  };
}
