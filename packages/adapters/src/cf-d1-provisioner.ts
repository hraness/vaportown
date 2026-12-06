import type {
  D1ProvisionerPort,
  ProvisionedUserD1,
  UserD1DatabasePort,
  UserD1PreparedStatementPort,
  UserD1ResultPort,
} from "@vaportown/contracts";

interface D1Query {
  sql: string;
  params: string[];
}

function createCloudflareHttpD1Database(opts: {
  readonly cfAccountId: string;
  readonly cfApiToken: string;
  readonly databaseId: string;
  readonly fetchImpl: typeof fetch;
}): UserD1DatabasePort {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${opts.cfAccountId}/d1/database/${opts.databaseId}/query`;
  const statements = new WeakMap<UserD1PreparedStatementPort, D1Query>();

  async function execute<T>(queries: D1Query[]): Promise<UserD1ResultPort<T>[]> {
    if (!queries.length) return [];
    const res = await opts.fetchImpl(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${opts.cfApiToken}`, "content-type": "application/json" },
      body: JSON.stringify({ batch: queries }),
    });
    const body = await res.json() as {
      success?: boolean;
      result?: UserD1ResultPort<T>[];
      errors?: Array<{ message?: string }>;
    };
    if (!res.ok || !body.success || !Array.isArray(body.result) ||
        body.result.length !== queries.length || body.result.some(r => !r.success)) {
      if (body.errors?.some(error => /UNIQUE constraint failed|NOT NULL constraint failed/i.test(error.message ?? ""))) {
        throw new Error("Tenant schema constraint violation.");
      }
      throw new Error(`Cloudflare D1 batch failed (${res.status}).`);
    }
    return body.result;
  }

  function prepare(sql: string, params: string[] = []): UserD1PreparedStatementPort {
    const query = { sql, params };
    const stmt: UserD1PreparedStatementPort = {
      bind(...values) {
        return prepare(sql, values.map(value => {
          if (typeof value !== "number" && typeof value !== "string") throw new TypeError("Unsupported D1 parameter");
          return String(value);
        }));
      },
      async first<T>(column?: string) {
        const result = await execute<Record<string, unknown>>([query]);
        const row = result[0]!.results[0];
        return (column === undefined ? row ?? null : row?.[column] ?? null) as T | null;
      },
      async run<T>() { return (await execute<T>([query]))[0]!; },
      async all<T>() { return (await execute<T>([query]))[0]!; },
    };
    statements.set(stmt, query);
    return stmt;
  }
  return {
    prepare,
    batch<T>(batch: readonly UserD1PreparedStatementPort[]) {
      return execute<T>(batch.map(stmt => {
        const query = statements.get(stmt);
        if (!query) throw new Error("Statement belongs to a different database.");
        return query;
      }));
    },
  };
}

export interface CloudflareD1ProvisionerOptions {
  readonly cfAccountId?: string | null | undefined;
  readonly cfApiToken?: string | null | undefined;
  readonly fetchImpl?: typeof fetch | undefined;
  readonly localDatabaseFactory?:
    | ((databaseId: string, accountId: string) => UserD1DatabasePort)
    | undefined;
}

export function formatUserD1DatabaseName(accountId: string): string {
  if (!/^[a-z0-9_-]{1,54}$/.test(accountId)) throw new Error("Invalid account ID for D1 provisioning.");
  return `vapor-u-${accountId}`;
}

export class CloudflareD1ProvisionerAdapter implements D1ProvisionerPort {
  private readonly cfAccountId: string | null;
  private readonly cfApiToken: string | null;
  private readonly fetchImpl: typeof fetch;
  private readonly localFactory:
    | ((databaseId: string, accountId: string) => UserD1DatabasePort)
    | null;
  private readonly dbCache = new Map<string, UserD1DatabasePort>();

  constructor(options: CloudflareD1ProvisionerOptions = {}) {
    this.cfAccountId = options.cfAccountId?.trim() || null;
    this.cfApiToken = options.cfApiToken?.trim() || null;
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.localFactory = options.localDatabaseFactory ?? null;
  }

  async provision(
    accountId: string,
    existingDatabaseId?: string | null,
  ): Promise<ProvisionedUserD1> {
    const dbName = formatUserD1DatabaseName(accountId);
    let databaseId = existingDatabaseId?.trim() || null;

    if (this.cfAccountId && this.cfApiToken) {
      if (!databaseId) {
        const baseUrl = `https://api.cloudflare.com/client/v4/accounts/${this.cfAccountId}/d1/database`;
        const headers = {
          authorization: `Bearer ${this.cfApiToken}`,
          "content-type": "application/json",
        };
        const res = await this.fetchImpl(baseUrl, {
          method: "POST",
          headers,
          body: JSON.stringify({ name: dbName }),
        });
        const body = (await res.json()) as {
          success?: boolean;
          result?: { uuid?: string; name?: string };
          errors?: Array<{ code?: number; message?: string }>;
        };
        if (res.ok && body.success && body.result?.uuid && body.result.name === dbName) {
          databaseId = body.result.uuid;
        } else {
          const listRes = await this.fetchImpl(
            `${baseUrl}?name=${encodeURIComponent(dbName)}`,
            { method: "GET", headers },
          );
          const listBody = (await listRes.json()) as {
            success?: boolean;
            result?: Array<{ uuid?: string; name?: string }>;
          };
          const match = listBody.result?.find((d) => d.name === dbName && d.uuid);
          if (!listRes.ok || !listBody.success || !match?.uuid) {
            throw new Error(
              body.errors?.[0]?.message ?? `Failed to provision user D1 database ${dbName}.`,
            );
          }
          databaseId = match.uuid;
        }
      }

      let db = this.dbCache.get(databaseId);
      if (!db) {
        db = this.localFactory
          ? this.localFactory(databaseId, accountId)
          : createCloudflareHttpD1Database({
              cfAccountId: this.cfAccountId,
              cfApiToken: this.cfApiToken,
              databaseId,
              fetchImpl: this.fetchImpl,
            });
        this.dbCache.set(databaseId, db);
      }
      return { databaseId, db };
    }

    const localId = databaseId ?? dbName;
    let db = this.dbCache.get(localId);
    if (!db) {
      if (!this.localFactory) {
        throw new Error("No Cloudflare D1 credentials or local per-user D1 factory configured.");
      }
      db = this.localFactory(localId, accountId);
      this.dbCache.set(localId, db);
    }
    return { databaseId: localId, db };
  }
}

export function createCloudflareD1ProvisionerAdapter(
  options: CloudflareD1ProvisionerOptions = {},
): D1ProvisionerPort {
  return new CloudflareD1ProvisionerAdapter(options);
}
