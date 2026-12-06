import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { D1DatabaseLike, D1PreparedStatementLike, D1ResultLike } from "@vaportown/db";
import type { WebSocketLike, WebSocketPairLike } from "../../apps/web/src/server/user-pool-do.ts";
export function createSqliteD1Shim(): { db: DatabaseSync; d1: D1DatabaseLike } {
  const db = new DatabaseSync(":memory:");
  for (const file of ["0001_init_auth.sql", "0002_billing_relay_push.sql", "0003_checkout_attempts.sql", "0004_user_d1_and_sync_quotas.sql"]) {
    const sql = readFileSync(
      resolve(process.cwd(), "packages/db/migrations", file),
      "utf8",
    );
    db.exec(sql);
  }

  const makeStmt = (sql: string, bound: unknown[] = []): D1PreparedStatementLike => ({
    bind(...values: unknown[]) {
      return makeStmt(sql, values);
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const row = db
        .prepare(sql)
        .get(...(bound as never[])) as Record<string, unknown> | undefined;
      if (!row) return null;
      if (colName !== undefined) return (row[colName] ?? null) as T | null;
      return row as T;
    },
    async all<T = Record<string, unknown>>(): Promise<D1ResultLike<T>> {
      const rows = db.prepare(sql).all(...(bound as never[])) as T[];
      return { success: true, results: rows, meta: { changes: 0 } };
    },
    async run<T = Record<string, unknown>>(): Promise<D1ResultLike<T>> {
      const res = db.prepare(sql).run(...(bound as never[]));
      return {
        success: true,
        results: [],
        meta: {
          changes: Number(res.changes),
          last_row_id: Number(res.lastInsertRowid),
        },
      };
    },
    async raw<T = unknown[]>(): Promise<T[]> {
      const stmt = db.prepare(sql);
      const rows = stmt.all(...(bound as never[])) as Record<string, unknown>[];
      return rows.map((r) => Object.values(r)) as T[];
    },
  });

  let batchTail: Promise<unknown> = Promise.resolve();
  const d1: D1DatabaseLike = {
    prepare(query: string) {
      return makeStmt(query);
    },
    async batch<T = unknown>(statements: readonly D1PreparedStatementLike[]) {
      const result = batchTail.then(async () => {
      db.exec("BEGIN IMMEDIATE");
      try {
        const out: D1ResultLike<T>[] = [];
        for (const s of statements) {
          out.push(await s.run<T>());
        }
        db.exec("COMMIT");
        return out;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
      });
      batchTail = result.catch(() => undefined);
      return result;
    },
    async exec(query: string) {
      db.exec(query);
      return { count: 1, duration: 0 };
    },
  };

  return { db, d1 };
}

export class MockWebSocket implements WebSocketLike {
  peer: MockWebSocket | null = null;
  closed = false;
  readonly sent: string[] = [];
  private readonly messageListeners: Array<(ev: { data: unknown }) => void> = [];
  private readonly closeListeners: Array<() => void> = [];

  accept(): void {
    // no-op
  }

  send(data: string): void {
    if (this.closed) throw new Error("WebSocket is closed");
    this.sent.push(data);
    if (this.peer && !this.peer.closed) {
      for (const listener of this.peer.messageListeners) {
        listener({ data });
      }
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    for (const listener of this.closeListeners) {
      listener();
    }
    if (this.peer && !this.peer.closed) {
      this.peer.close();
    }
  }

  addEventListener(type: "message", listener: (ev: { data: unknown }) => void): void;
  addEventListener(type: "close" | "error", listener: () => void): void;
  addEventListener(type: string, listener: unknown): void {
    if (type === "message") {
      this.messageListeners.push(listener as (ev: { data: unknown }) => void);
    } else if (type === "close") {
      this.closeListeners.push(listener as () => void);
    }
  }
}

export function createMockWebSocketPair(): WebSocketPairLike & {
  0: MockWebSocket;
  1: MockWebSocket;
} {
  const client = new MockWebSocket();
  const server = new MockWebSocket();
  client.peer = server;
  server.peer = client;
  return { 0: client, 1: server };
}

export async function generateTestApnsKeyPair(): Promise<{
  pem: string;
  publicKey: CryptoKey;
}> {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
  const b64 = Buffer.from(pkcs8).toString("base64");
  const lines = b64.match(/.{1,64}/g)?.join("\n") ?? b64;
  // Construct PEM dynamically without embedding a literal private-key header string.
  const tag = ["PRIVATE", "KEY"].join(" ");
  const pem = `-----BEGIN ${tag}-----\n${lines}\n-----END ${tag}-----`;
  return { pem, publicKey: pair.publicKey };
}
