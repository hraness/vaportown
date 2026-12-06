export type HlcStamp = string;
export const SYNC_UNTRACKED_PREFIX = "~u:";

export function wireFieldClocks(clocks: Record<string, HlcStamp>): Record<string, HlcStamp> {
  return Object.fromEntries(Object.entries(clocks).map(([key, value]) =>
    [key.startsWith(SYNC_UNTRACKED_PREFIX) ? key.slice(SYNC_UNTRACKED_PREFIX.length) : key, value]));
}

export type SyncNamespace = "core" | `plugin:${string}`;

export type SyncOpKind = "upsert" | "delete";

export const SYNC_D1_MAX_BYTES = 500 * 1024 * 1024;
export const SYNC_R2_MAX_BYTES = 10 * 1024 * 1024 * 1024;
export const SYNC_MAX_MONTHLY_WRITE_OPS = 500_000;
export const SYNC_MAX_MONTHLY_BLOB_PUTS = 15_000;

const HLC_STAMP_RE = /^[0-9]{13}[0-9]{4}-[0-9a-f]{16}$/;
const PLUGIN_NAMESPACE_RE = /^plugin:[a-z0-9][a-z0-9_-]{0,62}$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;

export function isValidHlcStamp(value: unknown): value is HlcStamp {
  return typeof value === "string" && HLC_STAMP_RE.test(value);
}

export function isValidSyncNamespace(value: unknown): value is SyncNamespace {
  return (
    value === "core" ||
    (typeof value === "string" && PLUGIN_NAMESPACE_RE.test(value))
  );
}

export function isValidSha256Hex(value: unknown): value is string {
  return typeof value === "string" && SHA256_HEX_RE.test(value);
}

export interface PluginColumnSpec {
  readonly name: string;
  readonly type: "TEXT" | "INTEGER" | "REAL" | "BLOB";
  readonly nullable?: boolean;
}

export interface PluginIndexSpec {
  readonly name: string;
  readonly columns: readonly string[];
  readonly unique?: boolean;
}

export interface PluginTableSpec {
  readonly namespace: `plugin:${string}`;
  readonly table: string;
  readonly columns: readonly PluginColumnSpec[];
  readonly indexes?: readonly PluginIndexSpec[];
  readonly ddl?: string;
}

export interface SyncOp {
  readonly localSeq: number;
  readonly namespace: SyncNamespace;
  readonly table: string;
  readonly pk: string;
  readonly op: SyncOpKind;
  readonly hlc: HlcStamp;
  readonly fence?: number;
  readonly changedCols: Record<string, unknown>;
  readonly envelope: Record<string, unknown>;
}

export interface UserSyncQuota {
  readonly d1Bytes: number;
  readonly d1MaxBytes: number;
  readonly r2Bytes: number;
  readonly r2MaxBytes: number;
  readonly monthlyWriteOps: number;
  readonly maxMonthlyWriteOps: number;
  readonly monthlyBlobPuts: number;
  readonly maxMonthlyBlobPuts: number;
  readonly rateLimited: boolean;
}

export interface SyncPushRequest {
  readonly deviceId: string;
  readonly ops: SyncOp[];
  readonly schemaMigrations?: PluginTableSpec[];
}

export interface SyncPushResponse {
  readonly serverSeq: number;
  readonly accepted: number;
  readonly rejectedQuota: boolean;
  readonly quota: UserSyncQuota;
}

export interface SyncChange {
  readonly serverSeq: number;
  readonly namespace: SyncNamespace;
  readonly table: string;
  readonly pk: string;
  readonly op: SyncOpKind;
  readonly hlc: HlcStamp;
  readonly fence: number;
  readonly colHlcs: Record<string, HlcStamp>;
  readonly envelope: Record<string, unknown>;
}

export interface SyncPullResponse {
  readonly changes: SyncChange[];
  readonly watermarkSeq: number;
  readonly headSeq: number;
}

export interface TaskRecord {
  readonly id: string;
  readonly prompt?: string;
  readonly title?: string;
  readonly provider?: string;
  readonly cwd?: string;
  readonly project?: string;
  readonly rex_session?: string;
  readonly rex_window?: string;
  readonly rex_block?: string;
  readonly account_id?: string;
  readonly session_id?: string;
  readonly pid?: number;
  readonly state: string;
  readonly headline?: string;
  readonly created_at_secs?: number;
  readonly updated_at_secs?: number;
  readonly host_id?: string;
  readonly host_name?: string;
  readonly facets?: Record<string, unknown>;
}

export function normalizeTaskWireRecord(
  raw: Record<string, unknown>,
  host?: { readonly hostId: string; readonly hostName: string },
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...raw };
  if ("facets" in out) {
    const f = out["facets"];
    if (typeof f !== "object" || f === null || Array.isArray(f)) {
      delete out["facets"];
    }
  }
  if (host) {
    out["host_id"] = host.hostId;
    out["host_name"] = host.hostName;
  }
  return out;
}

export interface UserD1MetaPort {
  readonly changes?: number;
  readonly last_row_id?: number;
  readonly rows_read?: number;
  readonly rows_written?: number;
  readonly size_after?: number;
}

export interface UserD1ResultPort<T = Record<string, unknown>> {
  readonly results: T[];
  readonly success: boolean;
  readonly meta: UserD1MetaPort;
}

export interface UserD1PreparedStatementPort {
  bind(...values: unknown[]): UserD1PreparedStatementPort;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<UserD1ResultPort<T>>;
  all<T = Record<string, unknown>>(): Promise<UserD1ResultPort<T>>;
}

export interface UserD1DatabasePort {
  prepare(query: string): UserD1PreparedStatementPort;
  batch<T = unknown>(
    statements: readonly UserD1PreparedStatementPort[],
  ): Promise<UserD1ResultPort<T>[]>;
}

export interface ProvisionedUserD1 {
  readonly databaseId: string;
  readonly db: UserD1DatabasePort;
}

export interface D1ProvisionerPort {
  provision(
    accountId: string,
    existingDatabaseId?: string | null,
  ): Promise<ProvisionedUserD1>;
}

export interface StoredBlobObject {
  readonly bytes: Uint8Array;
  readonly contentType: string;
  readonly size: number;
}

export interface UserBlobStorePort {
  head(
    accountId: string,
    sha256: string,
  ): Promise<{ readonly size: number; readonly contentType: string } | null>;
  get(accountId: string, sha256: string): Promise<StoredBlobObject | null>;
  put(
    accountId: string,
    sha256: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<void>;
  delete?(accountId: string, sha256: string): Promise<void>;
}
