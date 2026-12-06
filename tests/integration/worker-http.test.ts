import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { before, describe, it } from "node:test";
import type {
  D1DatabaseLike,
  D1PreparedStatementLike,
  D1ResultLike,
} from "@vaportown/db";
import { prepareBlog } from "../../apps/web/blog/build.mjs";
import worker, { type AssetsBinding, type WorkerEnv } from "../../apps/web/src/worker.ts";

function createPublicAssetsShim(): AssetsBinding {
  const publicRoot = resolve(process.cwd(), "apps/web/public");
  return {
    async fetch(input: RequestInfo | URL): Promise<Response> {
      const reqUrl = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
      const rel = reqUrl.pathname.replace(/^\/+/, "");
      const filePath = resolve(publicRoot, rel);
      if (!filePath.startsWith(publicRoot) || !existsSync(filePath)) {
        return new Response("Not Found", { status: 404 });
      }
      return new Response(readFileSync(filePath), { status: 200 });
    },
  };
}

function createSqliteD1Shim(): { db: DatabaseSync; d1: D1DatabaseLike } {
  const db = new DatabaseSync(":memory:");
  const migrationSql = readFileSync(
    resolve(process.cwd(), "packages/db/migrations/0001_init_auth.sql"),
    "utf8",
  );
  db.exec(migrationSql);

  const makeStmt = (sql: string, bound: unknown[] = []): D1PreparedStatementLike => ({
    bind(...values: unknown[]) {
      return makeStmt(sql, values);
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const row = db.prepare(sql).get(...(bound as never[])) as Record<string, unknown> | undefined;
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
        meta: { changes: Number(res.changes), last_row_id: Number(res.lastInsertRowid) },
      };
    },
    async raw<T = unknown[]>(): Promise<T[]> {
      const stmt = db.prepare(sql);
      const rows = stmt.all(...(bound as never[])) as Record<string, unknown>[];
      return rows.map((r) => Object.values(r)) as T[];
    },
  });

  const d1: D1DatabaseLike = {
    prepare(query: string) {
      return makeStmt(query);
    },
    async batch<T = unknown>(statements: readonly D1PreparedStatementLike[]) {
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
    },
    async exec(query: string) {
      db.exec(query);
      return { count: 1, duration: 0 };
    },
  };

  return { db, d1 };
}

describe("Worker HTTP integration (D1 + docs + blog + auth)", () => {
  before(async () => {
    await prepareBlog();
  });

  it("serves /api/health, /llms.txt, /sitemap.xml, /docs/:slug.md, and /blog/*", async () => {
    const { db, d1 } = createSqliteD1Shim();
    try {
      const env: WorkerEnv = {
        ASSETS: createPublicAssetsShim(),
        DB: d1,
        APP_ORIGIN: "https://vapor.town",
        EMAIL_FROM: "auth@vapor.town",
        AUTH_MODE: "dev",
        COMMIT_SHA: "test-sha",
      };

      const healthRes = await worker.fetch(new Request("https://vapor.town/api/health"), env);
      assert.equal(healthRes.status, 200);
      const health = (await healthRes.json()) as { status: string; commitSha: string };
      assert.equal(health.status, "ok");
      assert.equal(health.commitSha, "test-sha");

      const llmsRes = await worker.fetch(new Request("https://vapor.town/llms.txt"), env);
      assert.equal(llmsRes.status, 200);
      const llmsText = await llmsRes.text();
      assert.ok(llmsText.includes("# VAPOR.TOWN"));
      assert.ok(llmsText.includes("## Engineering Blog"));
      assert.ok(llmsText.includes("https://vapor.town/blog/measuring-ai-subscription-subsidies.md"));
      assert.ok(llmsText.includes("https://vapor.town/blog/formal-verification-and-testing.md"));
      assert.ok(llmsText.includes("https://vapor.town/blog/rex-and-the-layer-above-the-harness.md"));
      assert.ok(llmsText.includes("https://vapor.town/blog/agent-browsers-and-vapor-browser.md"));

      assert.ok(llmsText.includes("https://vapor.town/docs/missions.md"));

      const sitemapRes = await worker.fetch(new Request("https://vapor.town/sitemap.xml"), env);
      assert.equal(sitemapRes.status, 200);
      const sitemapXml = await sitemapRes.text();
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/harness</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/app</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/studio</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/forum</loc>"));
      assert.ok(!sitemapXml.includes("<loc>https://vapor.town/router</loc>"));
      assert.ok(!sitemapXml.includes("<loc>https://vapor.town/dispatch</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/compare</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/docs/vapor-browser</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/docs/rex-task-dispatch</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog/measuring-ai-subscription-subsidies</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog/formal-verification-and-testing</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog/rex-and-the-layer-above-the-harness</loc>"));
      assert.ok(sitemapXml.includes("<loc>https://vapor.town/blog/agent-browsers-and-vapor-browser</loc>"));

      assert.ok(sitemapXml.includes("<loc>https://vapor.town/docs/missions</loc>"));
      const missionMd = await worker.fetch(new Request("https://vapor.town/docs/missions.md"), env);
      assert.equal(missionMd.status, 200);
      assert.match(missionMd.headers.get("content-type") ?? "", /text\/markdown/);
      const missionGuide = await missionMd.text();
      assert.ok(missionGuide.includes("Set the pace with fuel") && missionGuide.includes("36 hours"));

      const docMdRes = await worker.fetch(new Request("https://vapor.town/docs/rex-task-dispatch.md"), env);
      assert.equal(docMdRes.status, 200);
      assert.ok((await docMdRes.text()).includes("Sending tasks into Rex"));

      const missingMdRes = await worker.fetch(new Request("https://vapor.town/docs/nope.md"), env);
      assert.equal(missingMdRes.status, 404);

      const blogMdRes = await worker.fetch(
        new Request("https://vapor.town/blog/formal-verification-and-testing.md"),
        env,
      );
      assert.equal(blogMdRes.status, 200);
      assert.match(blogMdRes.headers.get("content-type") ?? "", /text\/markdown/);
      assert.ok((await blogMdRes.text()).includes("# How we verify seven agent commits an hour in 40 seconds of CI"));

      const trailMdRes = await worker.fetch(
        new Request("https://vapor.town/blog/measuring-ai-subscription-subsidies.md"),
        env,
      );
      assert.equal(trailMdRes.status, 200);
      assert.ok((await trailMdRes.text()).includes("# How to measure your own AI coding subscription subsidy"));

      const blogRssRes = await worker.fetch(new Request("https://vapor.town/blog/rss.xml"), env);
      assert.equal(blogRssRes.status, 200);
      assert.match(blogRssRes.headers.get("content-type") ?? "", /application\/rss\+xml/);
      assert.ok((await blogRssRes.text()).includes("<rss version=\"2.0\""));

      const missingBlogMdRes = await worker.fetch(new Request("https://vapor.town/blog/nope.md"), env);
      assert.equal(missingBlogMdRes.status, 404);

      // Analytics config must stay disabled when POSTHOG_TOKEN is absent
      const analyticsOff = await worker.fetch(
        new Request("https://vapor.town/api/analytics/config"),
        env,
      );
      assert.equal(analyticsOff.status, 200);
      assert.deepEqual(await analyticsOff.json(), {
        enabled: false,
        token: null,
        host: "https://us.i.posthog.com",
      });

      // Enabled only on production vapor.town host with a valid phc_ token
      const analyticsOn = await worker.fetch(
        new Request("https://vapor.town/api/analytics/config"),
        { ...env, POSTHOG_TOKEN: "phc_TestPublicToken123" },
      );
      assert.deepEqual(await analyticsOn.json(), {
        enabled: true,
        token: "phc_TestPublicToken123",
        host: "https://us.i.posthog.com",
      });

      // Disabled on non-production hostnames even if token is present
      const analyticsPreview = await worker.fetch(
        new Request("https://preview.workers.dev/api/analytics/config"),
        { ...env, POSTHOG_TOKEN: "phc_TestPublicToken123" },
      );
      assert.deepEqual(await analyticsPreview.json(), {
        enabled: false,
        token: null,
        host: "https://us.i.posthog.com",
      });
    } finally {
      db.close();
    }
  });

  it("runs full magic-link -> session -> passkey -> replay-rejection -> logout lifecycle over HTTP", async () => {
    const { db, d1 } = createSqliteD1Shim();
    try {
      const env: WorkerEnv = {
        DB: d1,
        APP_ORIGIN: "https://vapor.town",
        EMAIL_FROM: "auth@vapor.town",
        AUTH_MODE: "dev",
      };

      // 1. Request magic link
      const reqRes = await worker.fetch(
        new Request("https://vapor.town/api/auth/magic-link", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: "alice@vapor.town" }),
        }),
        env,
      );
      assert.equal(reqRes.status, 200);
      const reqBody = (await reqRes.json()) as {
        ok: boolean;
        devPreview?: { token: string; verifyUrl: string };
      };
      assert.equal(reqBody.ok, true);
      assert.ok(reqBody.devPreview?.token, "dev mode should return devPreview.token");
      const token = reqBody.devPreview.token;

      // 2. Verify magic link -> sets HttpOnly session cookie
      const verifyRes = await worker.fetch(
        new Request("https://vapor.town/api/auth/verify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token }),
        }),
        env,
      );
      assert.equal(verifyRes.status, 200);
      const setCookie = verifyRes.headers.get("set-cookie");
      assert.ok(setCookie && setCookie.includes("vt_session="));
      const cookieHeader = setCookie.split(";")[0] ?? "";

      // 3. Replaying the same magic link must fail with 401
      const replayRes = await worker.fetch(
        new Request("https://vapor.town/api/auth/verify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token }),
        }),
        env,
      );
      assert.equal(replayRes.status, 401);

      // 4. Session check succeeds
      const sessRes = await worker.fetch(
        new Request("https://vapor.town/api/auth/session", {
          headers: { cookie: cookieHeader },
        }),
        env,
      );
      assert.equal(sessRes.status, 200);
      const sessBody = (await sessRes.json()) as {
        authenticated: boolean;
        user?: { email: string };
      };
      assert.equal(sessBody.authenticated, true);
      assert.equal(sessBody.user?.email, "alice@vapor.town");

      // 5. Register passkey + verify counter advance + reject counter replay
      const regRes = await worker.fetch(
        new Request("https://vapor.town/api/auth/passkey/register", {
          method: "POST",
          headers: { "content-type": "application/json", cookie: cookieHeader },
          body: JSON.stringify({
            credentialId: "cred-http-1",
            publicKeyBase64Url: "pub-key-1",
            label: "MacBook Touch ID",
          }),
        }),
        env,
      );
      assert.equal(regRes.status, 201);

      const pkOk = await worker.fetch(
        new Request("https://vapor.town/api/auth/passkey/verify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ credentialId: "cred-http-1", nextCounter: 1 }),
        }),
        env,
      );
      assert.equal(pkOk.status, 200);

      const pkReplay = await worker.fetch(
        new Request("https://vapor.town/api/auth/passkey/verify", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ credentialId: "cred-http-1", nextCounter: 1 }),
        }),
        env,
      );
      assert.equal(pkReplay.status, 409);

      // 6. Logout revokes session
      const logoutRes = await worker.fetch(
        new Request("https://vapor.town/api/auth/logout", {
          method: "POST",
          headers: { cookie: cookieHeader },
        }),
        env,
      );
      assert.equal(logoutRes.status, 200);

      const afterLogout = await worker.fetch(
        new Request("https://vapor.town/api/auth/session", {
          headers: { cookie: cookieHeader },
        }),
        env,
      );
      const afterBody = (await afterLogout.json()) as { authenticated: boolean };
      assert.equal(afterBody.authenticated, false);
    } finally {
      db.close();
    }
  });
});
