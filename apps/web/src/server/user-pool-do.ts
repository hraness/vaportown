import { SyncAdmission, type SyncBudgetSql } from "./sync-admission";
import { getOrCreateCheckout, handleStripeWebhookEvent, type StripeWebhookEvent } from "./stripe";
import {
  createCloudflareD1ProvisionerAdapter,
  createTenantDirectory,
  createR2UserBlobAdapter,
  createUserD1Store,
  entityKey,
  type R2BucketLike,
  type StoredEntityRow,
  type UserSyncQuotaRow,
} from "@vaportown/adapters";
import {
  wireFieldClocks,
  parseTaskHistoryTarget,
  validTaskHistoryPage,
  SYNC_D1_MAX_BYTES,
  isValidSha256Hex,
  normalizeTaskWireRecord,
  type D1ProvisionerPort,
  type PluginTableSpec,
  type SyncChange,
  type SyncNamespace,
  type SyncOp,
  type SyncPushResponse,
  type UserBlobStorePort,
} from "@vaportown/contracts";
import type { D1DatabaseLike } from "@vaportown/db";
import {
  computeWatermarkSeq,
  containsBlobSecret,
  evaluateBlobPutQuota,
  evaluateSyncPushQuota,
  formatQuotaPeriodYm,
  mergeEntityEnvelope,
  referencedBlobHashes,
  rollQuotaPeriod,
  stepNamespaceTokenBucket,
  toUserSyncQuota,
  validatePluginTableSpec,
  validateSyncOpSafety,
  type EntitySyncState,
} from "@vaportown/domain";
import {
  buildPushForPoolEvent,
  sendApnsPush,
  type ApnsConfig,
  type ApnsJwtCacheEntry,
} from "./apns";
import { createD1BillingStore, isSubscriptionActive, type BillingDeviceStore } from "./billing-store";

export interface WebSocketLike {
  serializeAttachment?(value: unknown): void;
  deserializeAttachment?(): unknown;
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
  readonly storage?: { readonly sql?: SyncBudgetSql };
  readonly id?: { toString(): string };
  acceptWebSocket?(socket: WebSocketLike, tags: string[]): void;
  getWebSockets?(tag: string): WebSocketLike[];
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
  readonly USER_BLOBS?: R2BucketLike;
  readonly CF_ACCOUNT_ID?: string;
  readonly CF_D1_API_TOKEN?: string;
  readonly STRIPE_SECRET_KEY?: string;
  readonly STRIPE_PRICE_ID?: string;
  readonly APP_ORIGIN?: string;
  readonly APNS_KEY_P8?: string;
  readonly APNS_KEY_ID?: string;
  readonly APNS_TEAM_ID?: string;
  readonly APNS_BUNDLE_ID?: string;
  /** Test-only overrides (not set in Cloudflare runtime). */
  readonly __billingStore?: BillingDeviceStore;
  readonly __d1Provisioner?: D1ProvisionerPort;
  readonly __blobStore?: UserBlobStorePort;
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
  readonly exactNumbers: boolean;
  readonly fuelPool: boolean;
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

async function readLimitedBody(req: Pick<Request, "headers" | "body">, limit: number): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(req.headers.get("content-length")) > limit) return null;
  const reader = req.body?.getReader();
  if (!reader) return new Uint8Array(0);
  let length = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > limit) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const buffer = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.byteLength; }
  return buffer;
}

// The WebSocket carries parsed JSON. A paired host must receive the exact
// integer the owner sent, including nested amounts, revisions, and Unix times.
function exactWireIntegers(raw: string): boolean {
  const tokens = raw.matchAll(/"(?:\\.|[^"\\])*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g);
  for (const [token] of tokens) {
    if (!token.startsWith('"') && (!/^-?\d+$/.test(token) || !Number.isSafeInteger(Number(token)))) return false;
  }
  return true;
}

function missionPayload(bytes: Uint8Array): Record<string, unknown> | null {
  const raw = new TextDecoder("utf-8", {fatal:true}).decode(bytes);
  const payload: unknown = JSON.parse(raw);
  return exactWireIntegers(raw) ? asObj(payload) : null;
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
  private readonly admission: SyncAdmission | null;
  private reconciliationQueue: Promise<unknown> = Promise.resolve();
  private syncQueue: Promise<unknown> = Promise.resolve();
  private tenantStore: { id: string; store: ReturnType<typeof createUserD1Store> } | null = null;
  private defaultProvisioner: D1ProvisionerPort | null = null;


  constructor(ctx: DurableObjectStateLike, env: UserPoolEnv) {
    this.admission = ctx.storage?.sql ? new SyncAdmission(ctx.storage.sql) : null;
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

  private directory() {
    if (this.env.DB) return createTenantDirectory(this.env.DB);
    throw new Error("Sync directory unavailable.");
  }

  private resolveBlobStore(): UserBlobStorePort {
    if (this.env.__blobStore) return this.env.__blobStore;
    if (this.env.USER_BLOBS) return createR2UserBlobAdapter(this.env.USER_BLOBS);
    throw new Error("Blob store unavailable.");
  }

  private resolveProvisioner(): D1ProvisionerPort {
    if (this.env.__d1Provisioner) return this.env.__d1Provisioner;
    if (!this.defaultProvisioner) {
      this.defaultProvisioner = createCloudflareD1ProvisionerAdapter({
        cfAccountId: this.env.CF_ACCOUNT_ID,
        cfApiToken: this.env.CF_D1_API_TOKEN,
        fetchImpl: this.env.__fetchImpl,
      });
    }
    return this.defaultProvisioner;
  }

  private enqueueSync<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.syncQueue.then(fn);
    this.syncQueue = next.catch(() => undefined);
    return next;
  }

  private take(resource: "requests" | "readRows" | "writeRows" | "blobRequests", units: number): boolean {
    // Injected test doubles can run without a Durable Object runtime.
    return this.admission?.take(formatQuotaPeriodYm(this.nowMs()), resource, units) ?? Boolean(this.env.__d1Provisioner);
  }

  private syncAvailable(): boolean {
    return Boolean(this.env.__d1Provisioner || (this.env.CF_ACCOUNT_ID && this.env.CF_D1_API_TOKEN && this.env.USER_BLOBS));
  }

  private async syncAuthorized(accountId: string): Promise<boolean> {
    const sub = await this.resolveStore()?.getSubscriptionByAccountId(accountId);
    return sub?.plan === "pro" && isSubscriptionActive(sub.status);
  }

  private async openTenant(accountId: string, row: UserSyncQuotaRow) {
    if (!this.tenantStore || this.tenantStore.id !== row.d1DatabaseId) {
      const { databaseId, db } = await this.resolveProvisioner().provision(accountId, row.d1DatabaseId);
      if (!row.d1DatabaseId) await this.directory().register(accountId, databaseId);
      this.tenantStore = { id: databaseId, store: createUserD1Store(db) };
    }
    return this.tenantStore;
  }

  private async loadQuotaRow(accountId: string, nowMs: number): Promise<UserSyncQuotaRow> {
    const databaseId = this.tenantStore?.id ?? await this.directory().lookup(accountId);
    const initial = {
      accountId,
      d1DatabaseId: databaseId,
      d1Bytes: 0,
      r2Bytes: 0,
      monthlyWriteOps: 0,
      monthlyBlobPuts: 0,
      quotaPeriodYm: formatQuotaPeriodYm(nowMs),
      headSeq: 0,
      watermarkSeq: 0,
      updatedAtMs: nowMs,
    };
    if (!databaseId) return initial;
    const tenant = await this.openTenant(accountId, initial);
    return await tenant.store.loadLedger() ?? initial;
  }

  private broadcastSyncDelta(
    serverSeq: number,
    changes: readonly SyncChange[],
    excludeWs?: WebSocketLike | null,
    excludeDeviceId?: string | null,
  ): void {
    if (changes.length === 0) return;
    const encoded = JSON.stringify({ type: "sync_delta", serverSeq, changes });
    for (const ws of this.ctx.getWebSockets?.("sync") ?? []) {
      const device = asObj(ws.deserializeAttachment?.());
      if (ws === excludeWs || device?.["deviceId"] === excludeDeviceId) continue;
      try { ws.send(encoded); } catch { ws.close(1011, "Send failed"); }
    }
    for (const client of Array.from(this.clients)) {
      if (client === excludeWs) continue;
      if (excludeDeviceId && this.clientDeviceIds.get(client) === excludeDeviceId) continue;
      try {
        client.send(encoded);
      } catch {
        this.clients.delete(client);
      }
    }
    for (const host of Array.from(this.hosts.values())) {
      if (host.ws === excludeWs) continue;
      if (excludeDeviceId && host.deviceId === excludeDeviceId) continue;
      try {
        host.ws.send(encoded);
      } catch {
        // ignore closed host socket
      }
    }
  }

  private async processSyncPush(
    accountId: string,
    rawPayload: Record<string, unknown>,
    fallbackDeviceId: string,
    senderWs?: WebSocketLike | null,
  ): Promise<{ readonly status: number; readonly body: SyncPushResponse | Record<string, unknown> }> {
    if (!this.syncAvailable()) return { status: 503, body: { ok: false, error: { code: "SYNC_UNAVAILABLE" } } };
    if (!await this.syncAuthorized(accountId)) return { status: 402, body: { ok: false, error: { code: "SUBSCRIPTION_REQUIRED" } } };
    const deviceId = fallbackDeviceId;
    if (rawPayload["deviceId"] !== undefined && rawPayload["deviceId"] !== deviceId) {
      return { status: 403, body: { ok: false, error: { code: "DEVICE_MISMATCH" } } };
    }
    if (!deviceId) {
      return { status: 400, body: { ok: false, error: { code: "INVALID_DEVICE_ID", message: "deviceId is required." } } };
    }
    const rawOps = rawPayload["ops"];
    if (!Array.isArray(rawOps) || rawOps.length > 100) {
      return { status: 400, body: { ok: false, error: { code: "INVALID_OPS", message: "ops must be an array of at most 100 items." } } };
    }
    const ops = rawOps as SyncOp[];
    for (const op of ops) {
      if (!asObj(op)) {
        return { status: 400, body: { ok: false, error: { code: "INVALID_OP", message: "Each op must be an object." } } };
      }
      const safety = validateSyncOpSafety(op);
      if (!safety.ok) {
        return { status: 400, body: { ok: false, error: { code: safety.code, message: safety.message } } };
      }
    }

    const rawMigrations = rawPayload["schemaMigrations"];
    let schemaMigrations: PluginTableSpec[] = [];
    if (rawMigrations !== undefined) {
      if (!Array.isArray(rawMigrations) || rawMigrations.length > 32) {
        return { status: 400, body: { ok: false, error: { code: "INVALID_PLUGIN_SCHEMA", message: "schemaMigrations must be an array (<=32)." } } };
      }
      schemaMigrations = rawMigrations as PluginTableSpec[];
      for (const spec of schemaMigrations) {
        const v = validatePluginTableSpec(spec);
        if (!v.ok) {
          return { status: 400, body: { ok: false, error: { code: v.code, message: v.message } } };
        }
      }
    }

    return this.enqueueSync(async () => {
      const nowMs = this.nowMs();
      if (!this.take("readRows", 32 + ops.length * 8 + schemaMigrations.length * 500_001)) {
        return { status: 429, body: { ok: false, error: { code: "QUOTA_EXCEEDED" } } };
      }
      const quotaRow = await this.loadQuotaRow(accountId, nowMs);
      const { id: databaseId, store: userStore } = await this.openTenant(accountId, quotaRow);

      const touchedTables = new Map<string, Pick<PluginTableSpec, "namespace" | "table">>();
      for (const spec of schemaMigrations) {
        const key = `${spec.namespace}\0${spec.table}`;
        if (touchedTables.has(key)) return { status: 400, body: { ok: false, error: { code: "DUPLICATE_SCHEMA" } } };
        touchedTables.set(key, spec);
      }
      for (const op of ops) {
        if (op.namespace !== "core") touchedTables.set(`${op.namespace}\0${op.table}`, { namespace: op.namespace, table: op.table });
      }
      const existingSchemas = await userStore.loadPluginSchemas([...touchedTables.values()]);
      if (schemaMigrations.length) {
        for (const spec of schemaMigrations) {
          const prev = existingSchemas.get(`${spec.namespace}\0${spec.table}`) ?? null;
          const v = validatePluginTableSpec(spec, prev);
          if (!v.ok) {
            return { status: 400, body: { ok: false, error: { code: v.code, message: v.message } } };
          }
        }
      }

      const uniqueKeysMap = new Map<string, { namespace: string; table: string; pk: string }>();
      const opsByNamespace: Record<SyncNamespace, number> = {} as Record<SyncNamespace, number>;
      for (const spec of schemaMigrations) {
        opsByNamespace[spec.namespace] = (opsByNamespace[spec.namespace] ?? 0) + 1;
      }
      for (const op of ops) {
        uniqueKeysMap.set(entityKey(op.namespace, op.table, op.pk), {
          namespace: op.namespace,
          table: op.table,
          pk: op.pk,
        });
        opsByNamespace[op.namespace] = (opsByNamespace[op.namespace] ?? 0) + 1;
      }

      const loaded = await userStore.loadEntities(Array.from(uniqueKeysMap.values()));
      const working = new Map<string, StoredEntityRow>(loaded);
      const stagedChanges: Array<{
        readonly op: SyncOp;
        readonly state: EntitySyncState;
        readonly bytes: number;
      }> = [];

      let deltaEntityBytes = 0;
      let changelogBytes = 0;
      for (const op of ops) {
        const key = entityKey(op.namespace, op.table, op.pk);
        const current = working.get(key) ?? null;
        const merged = mergeEntityEnvelope(current, op);
        if (!merged.applied) {
          if (merged.reason === "append_only") {
            return {
              status: 409,
              body: { ok: false, error: { code: "APPEND_ONLY_VIOLATION", message: `${op.table} lineage is immutable.` } },
            };
          }
          continue;
        }
        const envLen = new TextEncoder().encode(JSON.stringify(merged.state.envelope)).length;
        if (envLen > 8192) return { status: 413, body: { ok: false, error: { code: "USE_BLOB_STORAGE" } } };
        const hlcsLen = JSON.stringify(merged.state.colHlcs).length;
        const nextBytes = envLen + hlcsLen + op.pk.length + 64;
        deltaEntityBytes += nextBytes - (current?.bytes ?? 0);
        changelogBytes += envLen + 64;
        working.set(key, {
          namespace: op.namespace,
          table: op.table,
          pk: op.pk,
          hlc: merged.state.hlc,
          fence: merged.state.fence,
          deleted: merged.state.deleted,
          colHlcs: merged.state.colHlcs,
          envelope: merged.state.envelope,
          bytes: nextBytes,
          updatedSeq: quotaRow.headSeq,
        });
        stagedChanges.push({ op, state: merged.state, bytes: nextBytes });
      }

      if (!stagedChanges.length && !schemaMigrations.length) {
        return { status: 200, body: { accepted: 0, rejectedQuota: false, serverSeq: quotaRow.headSeq,
          quota: toUserSyncQuota(rollQuotaPeriod(quotaRow, nowMs), false) } };
      }
      schemaMigrations = schemaMigrations.filter(spec => JSON.stringify(existingSchemas.get(`${spec.namespace}\0${spec.table}`)) !== JSON.stringify(spec));
      let migrationWork = 0;
      for (const spec of schemaMigrations) {
        migrationWork += (await userStore.countProjectionRows(spec)) * (2 + (spec.indexes?.length ?? 0));
      }
      const blobRefChanges: Record<string, number> = {};
      for (const key of uniqueKeysMap.keys()) {
        const before = referencedBlobHashes(loaded.get(key)?.envelope ?? {});
        const after = referencedBlobHashes(working.get(key)?.envelope ?? {});
        for (const hash of before) if (!after.has(hash)) blobRefChanges[hash] = (blobRefChanges[hash] ?? 0) - 1;
        for (const hash of after) if (!before.has(hash)) blobRefChanges[hash] = (blobRefChanges[hash] ?? 0) + 1;
      }
      const referenceWrites = Object.keys(blobRefChanges).length;
      const totalWriteOps = ops.length + schemaMigrations.length + migrationWork + referenceWrites;
      const d1Bytes = await userStore.physicalSize();
      // A batch can split SQLite b-tree pages even for a small envelope. Reserve space
      // for the two rows and their indexes, and for up to four roots per schema.
      const newIndexes = schemaMigrations.reduce((count, spec) => count + Math.max(0,
        (spec.indexes?.length ?? 0) - (existingSchemas.get(`${spec.namespace}\0${spec.table}`)?.indexes?.length ?? 0)), 0);
      const reserve = (stagedChanges.length + schemaMigrations.length) * 131072 + newIndexes * d1Bytes;
      const measured = { ...quotaRow, d1Bytes: Math.max(quotaRow.d1Bytes, d1Bytes) };
      const evalQuota = evaluateSyncPushQuota({
        counters: measured,
        buckets: quotaRow.buckets ?? {},
        opsByNamespace,
        totalWriteOps,
        deltaD1Bytes: Math.max(0, deltaEntityBytes) + changelogBytes + reserve,
        nowMs,
      });


      if (!evalQuota.allowed || !this.take("writeRows", 8 + stagedChanges.length * 11 + schemaMigrations.length * 8 + migrationWork + referenceWrites * 3)) {
        return {
          status: 200,
          body: {
            serverSeq: quotaRow.headSeq,
            accepted: 0,
            rejectedQuota: true,
            quota: evalQuota.quota,
          },
        };
      }

      let headSeq = quotaRow.headSeq;
      const changes: SyncChange[] = [];
      const touchedEntities = new Map<string, StoredEntityRow>();
      for (const item of stagedChanges) {
        const seq = ++headSeq;
        changes.push({
          serverSeq: seq,
          namespace: item.op.namespace,
          table: item.op.table,
          pk: item.op.pk,
          op: item.state.deleted ? "delete" : "upsert",
          hlc: item.state.hlc,
          fence: item.state.fence,
          colHlcs: wireFieldClocks(item.state.colHlcs),
          envelope: item.state.deleted ? {} : item.state.envelope,
        });
        touchedEntities.set(entityKey(item.op.namespace, item.op.table, item.op.pk), {
          namespace: item.op.namespace,
          table: item.op.table,
          pk: item.op.pk,
          hlc: item.state.hlc,
          fence: item.state.fence,
          deleted: item.state.deleted,
          colHlcs: item.state.colHlcs,
          envelope: item.state.envelope,
          bytes: item.bytes,
          updatedSeq: seq,
        });
      }

      const ledger = { ...quotaRow, ...evalQuota.nextCounters, d1Bytes, headSeq, updatedAtMs: nowMs, d1DatabaseId: databaseId,
        buckets: Object.fromEntries(Object.entries(evalQuota.nextBuckets).filter(([, bucket]) => nowMs - bucket.lastRefillMs < 500_000)) };
      try {
        await userStore.commitSyncBatch({
        ledger, blobRefChanges,
        entities: Array.from(touchedEntities.values()),
        changes,
        schemaMigrations,
        existingSchemas,
        deviceId,
        ackedSeq: 0,
        nowMs,
        });
      } catch (error) {
        if (error instanceof Error && /UNIQUE constraint failed|NOT NULL constraint failed|constraint violation/i.test(error.message)) {
          return { status: 409, body: { ok: false, error: { code: "SCHEMA_CONSTRAINT" } } };
        }
        throw error;
      }

      const quota = toUserSyncQuota(ledger, false);
      if (!this.take("readRows", 2 + this.clients.size + this.hosts.size + (this.ctx.getWebSockets?.("sync").length ?? 0))) {
        return { status: 200, body: { accepted: changes.length, rejectedQuota: false, serverSeq: headSeq, quota } };
      }
      await this.revalidateConnections();
      this.broadcastSyncDelta(headSeq, changes, senderWs, deviceId);

      return {
        status: 200,
        body: {
          serverSeq: headSeq,
          accepted: changes.length,
          rejectedQuota: false,
          quota,
        },
      };
    });
  }

  private async handleWsSyncPush(
    ws: WebSocketLike,
    rawObj: Record<string, unknown>,
    fallbackDeviceId: string,
  ): Promise<void> {
    if (!this.accountId) return;
    if (!this.take("requests", 1) || !this.take("readRows", 16)) {
      ws.send(JSON.stringify({ type: "sync_error", status: 429, error: { code: "QUOTA_EXCEEDED" } }));
      return;
    }
    const reqId = asStr(rawObj["request_id"]) ?? asStr(rawObj["id"]);
    const res = await this.processSyncPush(this.accountId, rawObj, fallbackDeviceId, ws);
    try {
      if (res.status < 400) {
        ws.send(
          JSON.stringify({
            type: "sync_push_ack",
            ...(reqId ? { request_id: reqId } : {}),
            ...(res.body as SyncPushResponse),
          }),
        );
      } else {
        ws.send(
          JSON.stringify({
            type: "sync_error",
            ...(reqId ? { request_id: reqId } : {}),
            status: res.status,
            ...(res.body as Record<string, unknown>),
          }),
        );
      }
    } catch {
      // ignore send errors
    }
  }

  async webSocketMessage(ws: WebSocketLike, data: string | ArrayBuffer): Promise<void> {
    if (!this.take("requests", 1) || !this.take("readRows", 16)) { ws.close(1008, "Sync quota exceeded"); return; }
    const attachment = asObj(ws.deserializeAttachment?.());
    const accountId = asStr(attachment?.["accountId"]);
    const deviceId = asStr(attachment?.["deviceId"]);
    if (!accountId || !deviceId || (this.accountId && this.accountId !== accountId)) {
      ws.close(1008, "Invalid account attachment");
      return;
    }
    this.accountId = accountId;
    await this.revalidateConnections();
    if (!this.ctx.getWebSockets?.("sync").includes(ws)) return;
    const device = await this.resolveStore()?.getDeviceById(deviceId);
    if (device?.accountId !== accountId || device.revokedAtMs !== null || !await this.syncAuthorized(accountId)) {
      ws.close(1008, "Device no longer authorized");
      return;
    }
    if (typeof data !== "string" || data.length > 1_048_576) { ws.close(1009, "Oversized frame"); return; }
    let message;
    try { message = asObj(JSON.parse(data)); } catch { ws.close(1007, "Invalid JSON"); return; }
    if (message?.["type"] === "sync_push") await this.handleWsSyncPush(ws, message, deviceId);
    else if (message?.["type"] === "ping") ws.send(JSON.stringify({ type: "pong", ts: this.nowSecs() }));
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
        tasks.push(
          normalizeTaskWireRecord(task, {
            hostId: host.hostId,
            hostName: host.hostName,
          }),
        );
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
    const rawParsedObj = asObj(parsed);
    if (rawParsedObj && asStr(rawParsedObj["type"]) === "sync_push") {
      if (this.hosts.get(host.hostId) !== host) return;
      host.lastSeenSecs = this.nowSecs();
      await this.handleWsSyncPush(host.ws, rawParsedObj, host.deviceId || host.hostId);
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

      if (pending.exactNumbers && !exactWireIntegers(rawData)) {
        pending.resolve({status:502,body:{error:{code:"INEXACT_MISSION_NUMBER",message:"Read this value directly on the execution host."}}});
        return;
      }
      const rawStatus = msg["status"];
      if (rawStatus !== undefined && (typeof rawStatus !== "number" || !Number.isInteger(rawStatus) || rawStatus < 200 || rawStatus > 599)) {
        pending.resolve({ status: 502, body: { ok: false, error: { code: "INVALID_HOST_RESPONSE" } } });
        return;
      }
      const status = typeof rawStatus === "number" ? rawStatus : msg["ok"] === false ? 500 : 200;
      const body = msg["body"] !== undefined ? msg["body"] : msg["result"] ?? { ok: status < 400 };
      if (pending.fuelPool && status === 200) {
        const publicBody = asObj(body);
        const original = asObj(rawParsedObj?.["body"] ?? rawParsedObj?.["result"]);
        const weights = asObj(original?.["weights"]);
        if (!publicBody || !weights || Object.keys(weights).length > 128 ||
            Object.entries(weights).some(([id, n]) => !/^[A-Za-z0-9_-]{1,128}$/.test(id) || typeof n !== "number" || !Number.isSafeInteger(n) || n < 1 || n > 4294967295)) {
          pending.resolve({status:502,body:{error:{code:"INVALID_FUEL_POOL"}}});
          return;
        }
        // Inside this map every key is a Mission ID and every value is a weight.
        pending.resolve({status,body:{...publicBody,weights}});
        return;
      }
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

  private async dispatchToAuthorizedHost(
    accountId: string, hostId: string, method: string, path: string, body: unknown,
  ): Promise<Response> {
    const host = this.hosts.get(hostId);
    if (!host) return jsonResponse({ error: "Selected host is offline" }, 503);
    const [device, active] = await Promise.all([
      this.resolveStore()?.getDeviceById(host.deviceId), this.syncAuthorized(accountId),
    ]);
    if (!active) return jsonResponse({ error: { code: "SUBSCRIPTION_REQUIRED" } }, 402);
    if (!device || device.accountId !== accountId || device.hostId !== hostId || device.revokedAtMs !== null ||
        this.hosts.get(hostId) !== host) return jsonResponse({ error: "Selected host is offline" }, 503);
    return this.dispatchRpcToHost(host, method, path, body);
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
        fuelPool: path.startsWith("/v1/fuel-pools/"),
        exactNumbers: /^\/v1\/(?:missions|fuel-pools)(?:[/?]|$)/.test(path),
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
    const syncSockets = this.ctx.getWebSockets?.("sync") ?? [];
    if (!this.clients.size && !this.hosts.size && !syncSockets.length) return;
    const attached = new Set<string>();
    for (const client of this.clients) attached.add(this.clientDeviceIds.get(client) ?? "");
    for (const host of this.hosts.values()) attached.add(host.deviceId);
    for (const ws of syncSockets) attached.add(asStr(asObj(ws.deserializeAttachment?.())?.["deviceId"]) ?? "");
    const subscription = await store.getSubscriptionByAccountId(this.accountId);
    const active = subscription?.plan === "pro" && isSubscriptionActive(subscription.status);
    const devices = active ? await Promise.all([...attached].map(id => store.getDeviceById(id))) : [];
    const deviceIds = new Set(devices.flatMap(device => device?.accountId === this.accountId && device?.revokedAtMs === null ? [device.id] : []));
    for (const ws of this.ctx.getWebSockets?.("sync") ?? []) {
      const attachment = asObj(ws.deserializeAttachment?.());
      if (!active || attachment?.["accountId"] !== this.accountId || !deviceIds.has(String(attachment["deviceId"]))) {
        ws.close(1008, "Device or subscription no longer authorized");
      }
    }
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
    const syncRoute = pathname.startsWith("/api/relay/v1/sync/") || pathname.startsWith("/api/relay/v1/blobs/");
    if (syncRoute && (!this.take("requests", 1) || !this.take("readRows", 16)
        || (pathname.startsWith("/api/relay/v1/blobs/") && !this.take("blobRequests", 1)))) {
      return jsonResponse({ ok: false, error: { code: "QUOTA_EXCEEDED" } }, 429);
    }
    // Device lookup at the Worker authenticates each HTTP request. Revalidate attached
    // sockets immediately before a broadcast or when a device/subscription is revoked.
    if (!syncRoute) await this.revalidateConnections();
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

      let clientQueue: Promise<void> = Promise.resolve();
      server.addEventListener("message", (event) => {
        clientQueue = clientQueue
          .then(async () => {
            await this.revalidateConnections();
            if (!this.clients.has(server)) return;
            if (typeof event.data !== "string" || event.data.length > 1_048_576) return;
            let parsed: unknown;
            try {
              parsed = JSON.parse(event.data);
            } catch {
              return;
            }
            const obj = asObj(parsed);
            if (!obj) return;
            const msgType = asStr(obj["type"]);
            if (msgType === "ping") {
              server.send(JSON.stringify({ type: "pong", ts: this.nowSecs() }));
            } else if (msgType === "sync_push") {
              await this.handleWsSyncPush(server, obj, deviceId);
            }
          })
          .catch(() => {
            this.clients.delete(server);
            this.clientDeviceIds.delete(server);
            server.close(1011, "Sync message failure");
          });
        this.ctx.waitUntil?.(clientQueue);
      });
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

    // 3b. Per-User Isolated D1 Sync & R2 Content-Addressed Blob Routes
    if (
      pathname.startsWith("/api/relay/v1/sync/") ||
      pathname.startsWith("/api/relay/v1/blobs/")
    ) {
      if (!this.accountId) {
        return jsonResponse(
          { ok: false, error: { code: "UNAUTHORIZED", message: "Account context required." } },
          401,
        );
      }
      const accountId = this.accountId;
      if (!await this.syncAuthorized(accountId)) {
        return jsonResponse({ ok: false, error: { code: "SUBSCRIPTION_REQUIRED" } }, 402);
      }
      // A host-targeted icon is available while its daemon is online, including before a sync.
      const iconMatch = /^\/api\/relay\/v1\/blobs\/([0-9a-f]{64})$/.exec(pathname);
      const selectedHost = url.searchParams.get("host_id") ?? url.searchParams.get("hostId");
      if (method === "GET" && selectedHost && iconMatch) {
        const reply = await this.dispatchToAuthorizedHost(accountId, selectedHost, "GET", `/v1/blobs/${iconMatch[1]}`, null);
        if (!reply.ok) return reply;
        const payload = asObj(await reply.json());
        const encoded = payload?.["png_base64"];
        if (typeof encoded !== "string" || encoded.length > 174_764) {
          return jsonResponse({ error: "Invalid icon response" }, 502);
        }
        try {
          const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
          const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2,"0")).join("");
          if (digest !== iconMatch[1]) return jsonResponse({ error: "Icon digest mismatch" }, 502);
          return new Response(bytes, { headers: { "content-type":"image/png", "cache-control":"private, no-store", "x-content-type-options":"nosniff" } });
        } catch {
          return jsonResponse({ error: "Invalid icon encoding" }, 502);
        }
      }

      if (!this.syncAvailable()) {
        return jsonResponse({ ok: false, error: { code: "SYNC_UNAVAILABLE" } }, 503);
      }

      if (pathname === "/api/relay/v1/sync/events" && method === "GET") {
        if (request.headers.get("upgrade")?.toLowerCase() !== "websocket") return jsonResponse({ ok: false }, 426);
        if (!deviceId || !this.ctx.acceptWebSocket) return jsonResponse({ ok: false }, 503);
        const pair = createPair();
        this.ctx.acceptWebSocket(pair[1], ["sync"]);
        pair[1].serializeAttachment?.({ accountId, deviceId });
        return createUpgrade(pair[0]);
      }

      if (pathname === "/api/relay/v1/sync/push" && method === "POST") {
        let pushBody: Record<string, unknown> | null = null;
        try {
          const bytes = await readLimitedBody(request, 1_048_576);
          if (!bytes) return jsonResponse({ ok: false, error: { code: "PAYLOAD_TOO_LARGE" } }, 413);
          pushBody = asObj(JSON.parse(new TextDecoder().decode(bytes)));
        } catch {
          pushBody = null;
        }
        if (!pushBody) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_JSON", message: "Expected JSON object body." } },
            400,
          );
        }
        const result = await this.processSyncPush(accountId, pushBody, deviceId, null);
        return jsonResponse(result.body, result.status);
      }

      if (pathname === "/api/relay/v1/sync/pull" && method === "GET") {
        const rawSince = Number(url.searchParams.get("sinceSeq") ?? "0");
        const rawLimit = Number(url.searchParams.get("limit") ?? "100");
        if (!Number.isSafeInteger(rawSince) || rawSince < 0 || !Number.isSafeInteger(rawLimit) || rawLimit < 1) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_QUERY", message: "Invalid sinceSeq or limit." } },
            400,
          );
        }
        const sinceSeq = Math.trunc(rawSince);
        const limit = Math.min(500, Math.trunc(rawLimit));
        const pullDeviceId = deviceId;
        if (url.searchParams.has("deviceId") && url.searchParams.get("deviceId") !== deviceId) {
          return jsonResponse({ ok: false, error: { code: "DEVICE_MISMATCH" } }, 403);
        }

        return this.enqueueSync(async () => {
          const nowMs = this.nowMs();
          const quotaRow = await this.loadQuotaRow(accountId, nowMs);
          if (!quotaRow.d1DatabaseId) {
            return jsonResponse({ changes: [], watermarkSeq: 0, headSeq: 0 });
          }
          const { store: userStore } = await this.openTenant(accountId, quotaRow);
          if (!this.take("readRows", limit + 2)) return jsonResponse({ ok: false, error: { code: "QUOTA_EXCEEDED" } }, 429);
          const changes = sinceSeq >= quotaRow.headSeq ? [] :
            await userStore.pullChanges(sinceSeq, limit, quotaRow.watermarkSeq);
          let watermarkSeq = quotaRow.watermarkSeq;
          const cursor = pullDeviceId ? await userStore.deviceCursor(pullDeviceId) : null;
          const ack = Math.min(sinceSeq, quotaRow.headSeq);
          const needsAck = !cursor || ack > cursor.ackedSeq || nowMs - cursor.updatedAtMs > 86_400_000;
          if (pullDeviceId && needsAck && this.take("writeRows", 2)) {
            await userStore.upsertDeviceCursor(pullDeviceId, ack, nowMs);
          }
          if (needsAck && this.take("readRows", 514) && this.take("writeRows", 253)) {
            const cursors = await userStore.listActiveDeviceCursors(nowMs - 30 * 86_400_000);
            if (cursors.length <= 256) {
              watermarkSeq = Math.max(watermarkSeq, computeWatermarkSeq(cursors, quotaRow.headSeq, nowMs));
              if (watermarkSeq > quotaRow.watermarkSeq) {
                await userStore.saveLedger({ ...quotaRow, watermarkSeq }).run();
                await userStore.gcChangelog(watermarkSeq, 250);
              }
            }
          }
          if (needsAck && (this.env.USER_BLOBS || this.env.__blobStore) && this.take("readRows", 6) && this.take("writeRows", 9)) {
            const released = await userStore.nextReleasedBlob(nowMs, watermarkSeq);
            if (released && this.take("blobRequests", 1)) {
              await this.resolveBlobStore().delete(accountId, released.object_key);
              await userStore.finishBlobCleanup({ ...quotaRow, watermarkSeq }, released);
            }
          }
          return jsonResponse({
            changes,
            watermarkSeq,
            headSeq: quotaRow.headSeq,
          });
        });
      }

      if (pathname === "/api/relay/v1/sync/quota" && method === "GET") {
        return this.enqueueSync(async () => {
          const nowMs = this.nowMs();
          const quotaRow = await this.loadQuotaRow(accountId, nowMs);
          const rolled = rollQuotaPeriod(quotaRow, nowMs);
          let rateLimited = false;
          for (const b of Object.values(quotaRow.buckets ?? {})) {
            if (!stepNamespaceTokenBucket(b, 1, nowMs).allowed) {
              rateLimited = true;
              break;
            }
          }
          return jsonResponse(toUserSyncQuota(rolled, rateLimited));
        });
      }

      const blobMatch = pathname.match(/^\/api\/relay\/v1\/blobs\/([^/]+)$/);
      if (blobMatch) {
        const sha256 = blobMatch[1]!;
        if (!isValidSha256Hex(sha256)) {
          return jsonResponse(
            { ok: false, error: { code: "INVALID_SHA256", message: "sha256 must be 64 lowercase hex characters." } },
            400,
          );
        }

        if (method === "PUT") {
          const bytes = await readLimitedBody(request, 8 * 1024 * 1024);
          if (!bytes) return jsonResponse({ ok: false, error: { code: "PAYLOAD_TOO_LARGE" } }, 413);
          const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
          let actualHex = "";
          for (let i = 0; i < digest.length; i++) {
            actualHex += digest[i]!.toString(16).padStart(2, "0");
          }
          if (actualHex !== sha256) {
            return jsonResponse(
              { ok: false, error: { code: "SHA256_MISMATCH", message: "Body SHA-256 does not match URL digest." } },
              400,
            );
          }

          const mime = (request.headers.get("content-type") || "application/octet-stream")
            .split(";")[0]!
            .trim()
            .toLowerCase();
          if (containsBlobSecret(new TextDecoder().decode(bytes))) {
            return jsonResponse({ ok: false, error: { code: "SECRET_DETECTED" } }, 400);
          }

          return this.enqueueSync(async () => {
            const nowMs = this.nowMs();
            const quotaRow = await this.loadQuotaRow(accountId, nowMs);
            const { id: databaseId, store: userStore } = await this.openTenant(accountId, quotaRow);
            const blobStore = this.resolveBlobStore();

            const existingMeta = await userStore.getBlobMeta(sha256);
            const generation = existingMeta?.generation ?? crypto.randomUUID();
            const objectKey = `${sha256}/${generation}`;
            const existingHead = existingMeta
              ? await blobStore.head(accountId, objectKey)
              : null;
            const deduplicated = Boolean(existingMeta && existingHead);

            const evalBlob = evaluateBlobPutQuota({
              counters: quotaRow,
              blobBytes: bytes.byteLength,
              deduplicated: Boolean(existingMeta),
              nowMs,
            });
            const d1Capacity = existingMeta || (await userStore.physicalSize()) + 16_384 <= SYNC_D1_MAX_BYTES;
            if (!d1Capacity || !evalBlob.allowed || (!deduplicated && !this.take("writeRows", 8))) {
              return jsonResponse(
                {
                  ok: false,
                  rejectedQuota: true,
                  error: { code: "QUOTA_EXCEEDED", message: "R2 blob quota exceeded." },
                  quota: evalBlob.quota,
                },
                429,
              );
            }

            if (!existingMeta) {
              await userStore.reserveBlob({ ...quotaRow, ...evalBlob.nextCounters, d1DatabaseId: databaseId, updatedAtMs: nowMs },
                sha256, generation, bytes.byteLength, mime, nowMs);
            }
            if (!deduplicated) await blobStore.put(accountId, objectKey, bytes, mime);
            return jsonResponse({
              ok: true,
              sha256,
              bytes: bytes.byteLength,
              deduplicated,
              quota: evalBlob.quota,
            });
          });
        }

        if (method === "GET") {
          const blob = await this.enqueueSync(async () => {
            const row = await this.loadQuotaRow(accountId, this.nowMs());
            if (!row.d1DatabaseId) return null;
            const { store } = await this.openTenant(accountId, row);
            const meta = await store.getBlobMeta(sha256);
            return meta ? this.resolveBlobStore().get(accountId, `${sha256}/${meta.generation}`) : null;
          });
          if (!blob) {
            return jsonResponse(
              { ok: false, error: { code: "BLOB_NOT_FOUND", message: "Blob not found." } },
              404,
            );
          }
          const copy = new Uint8Array(blob.bytes.byteLength);
          copy.set(blob.bytes);
          return new Response(copy.buffer, {
            status: 200,
            headers: {
              "content-type": blob.contentType,
              "content-disposition": "attachment",
              "x-content-type-options": "nosniff",
              "content-security-policy": "sandbox; default-src 'none'",
              "content-length": String(blob.size),
              etag: `"${sha256}"`,
              "cache-control": "private, max-age=31536000, immutable",
            },
          });
        }

        return jsonResponse(
          { ok: false, error: { code: "METHOD_NOT_ALLOWED", message: "Allowed methods: PUT, GET." } },
          405,
        );
      }

      return jsonResponse(
        { ok: false, error: { code: "NOT_FOUND", message: "Unknown sync endpoint." } },
        404,
      );
    }

    // 4. Client REST Mutations (routed via rpc_request to target host agent)
    const relaySubPath = pathname.startsWith("/api/relay")
      ? pathname.slice("/api/relay".length)
      : pathname;
    const rename = /^\/v1\/tasks\/([^/]+)\/rename$/.exec(relaySubPath);
    if (rename) {
      if (method !== "POST") return jsonResponse({ error: "Task rename requires POST" }, 405);
      if (!this.accountId) return jsonResponse({ error: "Missing account" }, 403);
      let id: string;
      try { id = decodeURIComponent(rename[1]!); } catch { return jsonResponse({ error: "Invalid task ID" }, 400); }
      const hosts = [...url.searchParams.values()];
      const encoder = new TextEncoder();
      if ([...url.searchParams.keys()].some(key => key !== "host_id" && key !== "hostId") || hosts.length > 1 ||
          (hosts.length && (!hosts[0]!.trim() || encoder.encode(hosts[0]!).length > 256 || /\p{Cc}/u.test(hosts[0]!))) ||
          encoder.encode(id).length > 2048 || /\p{Cc}/u.test(id) || id === "." || id === "..") {
        return jsonResponse({ error: "Invalid task or host" }, 400);
      }
      const bytes = await readLimitedBody(request, 8192);
      if (!bytes) return jsonResponse({ error: "Rename exceeds 8 KiB" }, 413);
      let input: Record<string, unknown> | null;
      try { input = asObj(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))); } catch { input = null; }
      if (!input || Object.keys(input).some(key => key !== "title") ||
          (input["title"] != null && typeof input["title"] !== "string")) return jsonResponse({ error: "Invalid task title" }, 400);
      const selected = hosts[0];
      if (selected && !this.hosts.has(selected)) return jsonResponse({ error: "Selected host is offline" }, 503);
      const owners = [...this.hosts.values()].filter(host => (!selected || selected === host.hostId) &&
        host.tasks.some(task => (task["id"] ?? task["task_id"]) === id && (task["host_id"] == null || task["host_id"] === host.hostId)));
      if (owners.length > 1) return jsonResponse({ error: "Select the host that owns this task" }, 409);
      const host = owners[0];
      if (!host) return jsonResponse({ error: "Task is not advertised by the selected host" }, 404);
      const response = await this.dispatchToAuthorizedHost(this.accountId, host.hostId, method,
        "/v1/tasks/" + encodeURIComponent(id) + "/rename", { title: input["title"] ?? null });
      if (!response.ok) return response;
      const row = asObj(await response.json().catch(() => null));
      if (!row || row["id"] !== id || (row["host_id"] != null && row["host_id"] !== host.hostId)) {
        return jsonResponse({ error: "Host returned a different task" }, 502);
      }
      return jsonResponse(normalizeTaskWireRecord(row, { hostId: host.hostId, hostName: host.hostName }));
    }
    if (relaySubPath === "/v1/history/tasks") {
      if (method !== "GET") return jsonResponse({ error: "Task history requires GET" }, 405);
      const target = parseTaskHistoryTarget(url.searchParams);
      if (!this.accountId || !target) return jsonResponse({ error: "Invalid selected host or history query" }, 400);
      const response = await this.dispatchToAuthorizedHost(this.accountId, target.hostId, method, target.path, null);
      const bytes = await readLimitedBody(response, 512 * 1024);
      if (!bytes) return jsonResponse({ error: "Host task history exceeds 512 KiB" }, 502);
      if (response.ok && (response.status !== 200 || !validTaskHistoryPage(JSON.parse(new TextDecoder().decode(bytes)), target.limit))) {
        return jsonResponse({ error: "Invalid host task history" }, 502);
      }
      return new Response(response.status === 304 ? null : bytes, { status: response.status, headers: response.headers });
    }
    if (relaySubPath === "/v1/ui/pages" || relaySubPath.startsWith("/v1/ui/pages/")) {
      const page = relaySubPath.slice("/v1/ui/pages/".length);
      if (relaySubPath !== "/v1/ui/pages" && (!/^[A-Za-z0-9_.-]{1,128}$/.test(page) || page === "." || page === "..")) {
        return jsonResponse({ error: "Unknown workspace page" }, 404);
      }
      if (method !== "GET") return jsonResponse({ error: "Workspace pages require GET" }, 405);
      const host = url.searchParams.get("host_id") ?? url.searchParams.get("hostId");
      if (!host || !this.accountId) return jsonResponse({ error: "Select a workspace host" }, 400);
      const owners = url.searchParams.getAll("plugin_id");
      if (owners.length > 1 || (owners.length === 1 && (relaySubPath === "/v1/ui/pages" || !/^[!-~]{1,128}$/.test(owners[0]!)))) {
        return jsonResponse({ error: "Invalid page owner" }, 400);
      }
      const target = owners.length ? relaySubPath + "?" + new URLSearchParams({plugin_id: owners[0]!}) : relaySubPath;
      return this.dispatchToAuthorizedHost(this.accountId, host, method, target, null);
    }
    if (relaySubPath === "/v1/ui/session-visuals" || relaySubPath === "/v1/ui/session-slots") {
      if (method !== "POST") return jsonResponse({ error: "Session projections require POST" }, 405);
      const hostId = url.searchParams.get("host_id") ?? url.searchParams.get("hostId");
      if (!this.accountId || !hostId) return jsonResponse({ error: "Select a session host" }, 400);
      const bytes = await readLimitedBody(request, 65536);
      if (!bytes) return jsonResponse({ error: "Session projection exceeds 64 KiB" }, 413);
      let input: unknown;
      try { input = JSON.parse(new TextDecoder().decode(bytes)); } catch { return jsonResponse({ error: "Invalid JSON" }, 400); }
      const legacy = relaySubPath === "/v1/ui/session-visuals";
      const payload = asObj(input);
      const ids = legacy ? input : payload?.["ids"];
      const slots = payload?.["slots"];
      if (!Array.isArray(ids) || ids.length > 128 || !ids.every(id => typeof id === "string" && id.length > 0 && id.length <= 512) ||
          (!legacy && (!payload || Object.keys(payload).some(k => k !== "ids" && k !== "slots") || !Array.isArray(slots) ||
           slots.length === 0 || slots.length > 24 || !slots.every(slot => typeof slot === "string" && slot.length <= 96 &&
             /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(slot))))) {
        return jsonResponse({ error: "Invalid session projection" }, 400);
      }
      return this.dispatchToAuthorizedHost(this.accountId, hostId, method, relaySubPath, input);
    }
    if (relaySubPath.startsWith("/v1/fuel-pools/")) {
      const id = relaySubPath.slice("/v1/fuel-pools/".length);
      const setting = method === "POST" && id === "commands";
      if (!setting && !(method === "GET" && id !== "commands" && /^[A-Za-z0-9_-]{1,128}$/.test(id))) {
        return jsonResponse({ error: "Unknown fuel pool endpoint" }, 404);
      }
      const hosts = url.searchParams.getAll("host_id");
      const host = hosts[0];
      if (!this.accountId || hosts.length !== 1 || !host || host.length > 256 || [...url.searchParams.keys()].some(key => key !== "host_id")) {
        return jsonResponse({ error: "Select one fuel pool host" }, 400);
      }
      let payload: Record<string,unknown> | null = null;
      if (setting) {
        const bytes = await readLimitedBody(request, 65536);
        if (!bytes) return jsonResponse({ error: "Fuel pool request exceeds 64 KiB" }, 413);
        try { payload = missionPayload(bytes); }
        catch { return jsonResponse({error:"Invalid fuel pool command"},400); }
        const weights = asObj(payload?.["weights"]);
        if (!payload || payload["host"] !== host || !weights || Object.keys(weights).length > 128 ||
            !Number.isSafeInteger(payload["daily_microfuel"]) || !Number.isSafeInteger(payload["expected_revision"]) ||
            typeof payload["request_id"] !== "string" || typeof payload["pool_id"] !== "string" ||
            Object.keys(payload).some(key => !["request_id","pool_id","host","expected_revision","daily_microfuel","weights"].includes(key)) ||
            Object.entries(weights).some(([name,value])=> !/^[A-Za-z0-9_-]{1,128}$/.test(name) || !Number.isSafeInteger(value) || Number(value) <= 0)) {
          return jsonResponse({error:"Invalid fuel pool or selected host"},400);
        }
      }
      return this.dispatchToAuthorizedHost(this.accountId,host,method,relaySubPath,payload);
    }
    if (relaySubPath.startsWith("/v1/routing/") || /^\/v1\/forum\/questions\/[A-Za-z0-9_-]{1,128}$/.test(relaySubPath)) {
      const question = relaySubPath.startsWith("/v1/forum/");
      const preview = relaySubPath === "/v1/routing/preview";
      if (!(method === "GET" && (question || relaySubPath === "/v1/routing/preferences")) && !(method === "POST" && preview)) {
        return jsonResponse({ error: "Unknown workspace endpoint" }, 404);
      }
      const hosts = url.searchParams.getAll("host_id");
      const selected = hosts[0];
      if (!this.accountId || hosts.length !== 1 || !selected || selected.length > 256 ||
          [...url.searchParams.keys()].some(key => key !== "host_id" && !(question && key === "project"))) {
        return jsonResponse({ error: "Select one workspace host" }, 400);
      }
      let target = relaySubPath;
      let payload: Record<string, unknown> | null = null;
      if (question) {
        const projects = url.searchParams.getAll("project");
        if (projects.length !== 1 || !projects[0] || projects[0].length > 256) {
          return jsonResponse({ error: "Select the project that owns this question" }, 400);
        }
        target += "?" + new URLSearchParams({ project: projects[0] });
      }
      if (preview) {
        const bytes = await readLimitedBody(request, 8192);
        if (!bytes) return jsonResponse({ error: "Route preview exceeds 8 KiB" }, 413);
        try { payload = asObj(JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))); }
        catch { return jsonResponse({ error: "Invalid route preview" }, 400); }
        if (!payload || Object.keys(payload).some(key => !["project", "cwd", "work_class"].includes(key)) ||
            typeof payload["project"] !== "string" || !payload["project"] || typeof payload["cwd"] !== "string" ||
            !payload["cwd"].startsWith("/") || !["taste", "complex", "routine"].includes(String(payload["work_class"]))) {
          return jsonResponse({ error: "Choose a project, directory, and work class" }, 400);
        }
      }
      return this.dispatchToAuthorizedHost(this.accountId, selected, method, target, payload);
    }
    if (relaySubPath === "/v1/missions" || relaySubPath.startsWith("/v1/missions/")) {
      const list = relaySubPath === "/v1/missions";
      const command = relaySubPath === "/v1/missions/commands";
      const detail = /^\/v1\/missions\/[A-Za-z0-9_-]{1,128}$/.test(relaySubPath) && !command;
      const history = /^\/v1\/missions\/[A-Za-z0-9_-]{1,128}\/passes$/.test(relaySubPath);
      if (!(method === "GET" && (list || detail || history)) && !(method === "POST" && command)) {
        return jsonResponse({ error: "Unknown Mission endpoint" }, 404);
      }
      const hosts = url.searchParams.getAll("host_id");
      const selected = hosts[0];
      if (!this.accountId || hosts.length !== 1 || !selected || selected.length > 256 ||
          [...url.searchParams.keys()].some(key => key !== "host_id" && !((list || history) && ["limit", "after"].includes(key)))) {
        return jsonResponse({ error: "Select one Mission host and a supported query" }, 400);
      }
      let payload: Record<string, unknown> | null = null;
      if (command) {
        const encoded = await readLimitedBody(request, 65536);
        if (!encoded) return jsonResponse({ error: "Mission request exceeds 64 KiB" }, 413);
        try { payload = missionPayload(encoded); }
        catch { return jsonResponse({ error: "Invalid Mission command" }, 400); }
        if (!payload || payload["host"] !== selected || typeof payload["mission_id"] !== "string" ||
            typeof payload["request_id"] !== "string" || !Number.isSafeInteger(payload["expected_revision"]) ||
            !asObj(payload["action"]) || Object.keys(payload).some(key =>
              !["request_id", "mission_id", "host", "expected_revision", "action"].includes(key))) {
          return jsonResponse({ error: "Invalid Mission command or selected host" }, 400);
        }
      }
      const page = new URLSearchParams();
      for (const key of ["after", "limit"]) {
        const values = url.searchParams.getAll(key);
        if (!values.length) continue;
        const value = values[0]!;
        if (values.length !== 1 || (key === "after" ? !/^[A-Za-z0-9_-]{1,128}$/.test(value) :
            !/^[1-9][0-9]{0,2}$/.test(value) || Number(value) > 256)) {
          return jsonResponse({ error: "Invalid Mission page" }, 400);
        }
        page.set(key, value);
      }
      return this.dispatchToAuthorizedHost(this.accountId, selected, method, page.size ? relaySubPath + "?" + page : relaySubPath, payload);
    }
    if (relaySubPath === "/v1/registry" || relaySubPath.startsWith("/v1/registry/")) {
      const list = method === "GET" && relaySubPath === "/v1/registry";
      const preview = method === "POST" && relaySubPath === "/v1/registry/preview";
      const install = method === "POST" && relaySubPath === "/v1/registry/install";
      const artifact = method === "GET" && /^\/v1\/registry\/blobs\/([0-9a-f]{64})\.vpkg$/.exec(relaySubPath);
      if (!list && !preview && !install && !artifact) return jsonResponse({ error: "Unknown registry endpoint" }, 404);
      if (!this.accountId || !await this.syncAuthorized(this.accountId)) {
        return jsonResponse({ error: { code: "SUBSCRIPTION_REQUIRED" } }, 402);
      }
      const hostId = url.searchParams.get("host_id") ?? url.searchParams.get("hostId");
      if (!hostId) return jsonResponse({ error: "Select a registry host" }, 400);
      if (artifact) {
        const reply = await this.dispatchToAuthorizedHost(this.accountId, hostId, method, relaySubPath, null);
        if (!reply.ok) return reply;
        const pkg = asObj(await reply.json());
        const data = pkg?.["data"];
        const size = pkg?.["bytes"];
        const publisher = pkg?.["publisher"];
        if (!pkg || pkg["encoding"] !== "base64" || pkg["sha256"] !== artifact[1] || typeof publisher !== "string" ||
            !isValidSha256Hex(publisher) || typeof size !== "number" || !Number.isSafeInteger(size) || size < 1 || size > 524288 ||
            typeof data !== "string" || data.length !== 4 * Math.ceil(size / 3)) return jsonResponse({ error: "Invalid package response" }, 502);
        try {
          const bytes = Uint8Array.from(atob(data), ch => ch.charCodeAt(0));
          const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), b => b.toString(16).padStart(2, "0")).join("");
          if (bytes.length === size && digest === artifact[1]) {
            return jsonResponse({ sha256: digest, bytes: size, publisher, encoding: "base64", data });
          }
        } catch { /* An invalid encoding fails closed below. */ }
        return jsonResponse({ error: "Invalid package bytes" }, 502);
      }
      if (list) return this.dispatchToAuthorizedHost(this.accountId, hostId, method, relaySubPath, null);
      const encoded = await readLimitedBody(request, 4096);
      if (!encoded) return jsonResponse({ error: "Registry request exceeds 4 KiB" }, 413);
      let input: Record<string, unknown> | null;
      try { input = asObj(JSON.parse(new TextDecoder().decode(encoded))); }
      catch { input = null; }
      const allowed = install ? ["id", "version", "sha256", "approval_token", "approve_permissions"] : ["id", "version", "sha256"];
      if (!input || Object.keys(input).some(key => !allowed.includes(key)) ||
          typeof input["id"] !== "string" || !/^[!-~]{1,128}$/.test(input["id"]) ||
          typeof input["version"] !== "string" || !/^[!-~]{1,64}$/.test(input["version"]) ||
          typeof input["sha256"] !== "string" || !/^[0-9a-f]{64}$/.test(input["sha256"]) ||
          (install && (input["approve_permissions"] !== true || typeof input["approval_token"] !== "string" ||
                       !input["approval_token"].length || input["approval_token"].length > 512))) {
        return jsonResponse({ error: "Invalid registry request" }, 400);
      }
      return this.dispatchToAuthorizedHost(this.accountId, hostId, method, relaySubPath, input);
    }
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

    const forumRead = method === "GET" && ["/v1/forum", "/v1/forum/snapshot", "/v1/forum/threads"].includes(relaySubPath);
    const forumWrite = method === "POST" && (relaySubPath === "/v1/forum/posts" || /^\/v1\/forum\/questions\/[A-Za-z0-9_-]+\/answer$/.test(relaySubPath));
    if (forumRead || forumWrite) {
      if (!explicitHostId && this.hosts.size > 1) return jsonResponse({ error: "Select a Forum host" }, 409);
      const host = this.selectTargetHost({ explicitHostId });
      if (!host) return jsonResponse({ error: "Forum host is offline" }, 503);
      const query = new URLSearchParams();
      for (const key of ["project", "thread"]) {
        const value = url.searchParams.get(key);
        if (value) query.set(key, value);
      }
      return this.dispatchRpcToHost(host, method, query.size ? `${relaySubPath}?${query}` : relaySubPath, body);
    }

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
