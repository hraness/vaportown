import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { it } from "node:test";
const require = createRequire(import.meta.url);
// Use the runtime/bundler belonging to the repository's exact Wrangler pin.
const wrangler = createRequire(require.resolve("wrangler/package.json"));
const { Miniflare, convertV4MiniflareOptions } = wrangler("miniflare");
const { build } = wrangler("esbuild") as typeof import("esbuild");

function messageWhere(socket: WebSocket, predicate: (value: Record<string, unknown>) => boolean): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.removeEventListener("message", receive); reject(new Error("Expected relay event did not arrive.")); }, 5000);
    const receive = (event: MessageEvent) => { const value = JSON.parse(String(event.data)); if (predicate(value)) { clearTimeout(timer); socket.removeEventListener("message", receive); resolve(value); } };
    socket.addEventListener("message", receive);
  });
}

it("runs authenticated relay WebSockets, targeted RPC and live revocation in workerd with real D1", async () => {
  const script = process.env.VAPOR_TEST_BUILT_WORKER === "1"
    ? readFileSync("apps/web/dist/vaportown/worker.js", "utf8")
    : (await build({ entryPoints: ["apps/web/src/worker.ts"], bundle: true, format: "esm", platform: "browser", write: false, logLevel: "silent" })).outputFiles[0]!.text;
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script,
    compatibilityDate: "2026-04-01", compatibilityFlags: ["nodejs_compat"],
    bindings: { APP_ORIGIN: "https://vapor.town", AUTH_MODE: "live", RELAY_REQUIRE_SUBSCRIPTION: "true" },
    d1Databases: ["DB"], durableObjects: { USER_POOL_DO: { className: "UserPoolDO", useSQLite: true } },
  }));
  let agent: WebSocket | undefined, secondary: WebSocket | undefined, phone: WebSocket | undefined;
  try {
    const db = await mf.getD1Database("DB");
    for (const file of ["0001_init_auth.sql", "0002_billing_relay_push.sql", "0003_checkout_attempts.sql", "0004_user_d1_and_sync_quotas.sql"]) {
      const statements = readFileSync(`packages/db/migrations/${file}`, "utf8").replace(/^\s*--.*$/gm, "").split(";").map((sql) => sql.trim()).filter(Boolean);
      await db.batch(statements.map((sql) => db.prepare(sql)));
    }
    await db.prepare("INSERT INTO users VALUES ('user', 'runtime@example.test', 1, 1)").run();
    await db.prepare("INSERT INTO subscriptions (account_id, plan, status, updated_at_ms) VALUES ('user', 'pro', 'active', 1)").run();
    for (const [id, kind, hostId] of [["host-token", "mac", "mac1"], ["second-token", "linux", "linux2"], ["phone-token", "ios", null]]) {
      const hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id!))).toString("hex");
      await db.prepare("INSERT INTO devices (id, account_id, name, kind, host_id, token_hash, last_seen_at_ms, created_at_ms) VALUES (?, 'user', ?, ?, ?, ?, 1, 1)").bind(id!, id!, kind!, hostId, hash).run();
    }
    const request = (path: string, token = "phone-token", init?: RequestInit) => mf.dispatchFetch(`https://vapor.town${path}`, { ...init, headers: { authorization: `Bearer ${token}`, ...(init?.headers ?? {}) } });
    const forbidden = await request("/api/relay/agent/ws?hostId=mac1", "phone-token", { headers: { upgrade: "websocket" } });
    assert.equal(forbidden.status, 403);
    const hostResponse = await request("/api/relay/agent/ws?hostId=mac1", "host-token", { headers: { upgrade: "websocket" } });
    assert.equal(hostResponse.status, 101); agent = hostResponse.webSocket as unknown as WebSocket;
    (agent as WebSocket & { accept(): void }).accept();
    const phoneResponse = await request("/api/relay/v1/events", "phone-token", { headers: { upgrade: "websocket" } });
    assert.equal(phoneResponse.status, 101); phone = phoneResponse.webSocket as unknown as WebSocket;
    (phone as WebSocket & { accept(): void }).accept();
    const snapshot = messageWhere(phone, (event) => event.type === "snapshot" && Array.isArray(event.accounts) && event.accounts.length === 1);
    agent.send(JSON.stringify({ type: "host_hello", accounts: [{ id: "account", config_dir: "/private/auth" }], tasks: [{ id: "task" }], projects: [] }));
    const state = await snapshot;
    assert.equal(JSON.stringify(state).includes("/private/auth"), false);
    assert.equal((state.accounts as Array<Record<string, unknown>>)[0]!.host_id, "mac1");
    const rpc = messageWhere(agent, (event) => event.type === "rpc_request");
    const focused = request("/api/relay/v1/tasks/task/focus?host_id=mac1", "phone-token", { method: "POST" });
    const command = await rpc; assert.equal(command.path, "/v1/tasks/task/focus");
    agent.send(JSON.stringify({ type: "rpc_response", request_id: command.request_id, status: 200, body: { focused: true } }));
    assert.deepEqual(await (await focused).json(), { focused: true });
    assert.equal((await request("/api/relay/v1/forum/snapshot?host_id=another")).status, 503);
    const incomingForum = messageWhere(agent, event => event.type === "rpc_request");
    const loadingForum = request("/api/relay/v1/forum/snapshot?host_id=mac1&project=Project%20A");
    const forum = await incomingForum;
    assert.equal(forum.path, "/v1/forum/snapshot?project=Project+A");
    agent.send(JSON.stringify({ type:"rpc_response", request_id:forum.request_id, status:200, body:{ threads:[] } }));
    assert.deepEqual(await (await loadingForum).json(), { threads:[] });
    const bytes = new Uint8Array([137,80,78,71,13,10,26,10]);
    const digest = Buffer.from(await crypto.subtle.digest("SHA-256",bytes)).toString("hex");
    const incomingIcon = messageWhere(agent, event => event.type === "rpc_request");
    const loadingIcon = request(`/api/relay/v1/blobs/${digest}?host_id=mac1`);
    const icon = await incomingIcon;
    assert.equal(icon.path,`/v1/blobs/${digest}`);
    agent.send(JSON.stringify({ type:"rpc_response", request_id:icon.request_id, status:200, body:{ png_base64:Buffer.from(bytes).toString("base64") } }));
    const image = await loadingIcon;
    assert.equal(image.headers.get("content-type"),"image/png");
    assert.deepEqual(new Uint8Array(await image.arrayBuffer()), bytes);
    const pages = "/api/relay/v1/ui/pages";
    assert.equal((await request(pages)).status, 400);
    assert.equal((await request(pages + "?host_id=offline")).status, 503);
    assert.equal((await request(pages + "/example?page=other&host_id=mac1","phone-token",{ method: "POST" })).status, 405);
    assert.equal((await request(pages + "/a%2Fb?host_id=mac1")).status, 404);
    for (const suffix of ["", "/review-changes"]) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const owner = suffix ? "&plugin_id=example%2Freview" : "";
      const loading = request(pages + suffix + "?host_id=mac1" + owner);
      const rpc = await incoming;
      assert.equal(rpc.method,"GET"); assert.equal(rpc.path,"/v1/ui/pages"+suffix+(suffix ? "?plugin_id=example%2Freview" : ""));
      const body = suffix ? {kind:"badge_pill",label:"Reviewed",accent_hex:"#22aa88"} : [{id:"review-changes",title:"Review changes",plugin_id:"example/review"}];
      agent.send(JSON.stringify({type:"rpc_response",request_id:rpc.request_id,status:200,body}));
      assert.deepEqual(await (await loading).json(),body);
    }
    const history = "/api/relay/v1/history/tasks";
    assert.equal((await request(history)).status, 400);
    assert.equal((await request(history + "?host_id=mac1&limit=2&limit=4")).status, 400);
    assert.equal((await request(history + "?host_id=mac1&before_id=lonely")).status, 400);
    assert.equal((await request(history + "?host_id=offline")).status, 503);
    assert.equal((await request(history + "?host_id=mac1", "phone-token", { method: "POST" })).status, 405);
    const cursor = { updated_at_secs: "9223372036854775807", id: "task&one" };
    const historical = { tasks: [{ id: "task&one", state: "completed", title: "Local history" }], next_cursor: cursor };
    for (const [body, status] of [[historical, 200], [{ tasks: [], next_cursor: cursor }, 200],
      [{ ...historical, preview_ids: ["task&one"] }, 200], [{ tasks: [{}], next_cursor: null }, 502],
      [{ tasks: [{ id: "too-big", title: "é".repeat(262144) }], next_cursor: null }, 502]] as const) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const loading = request(history + "?host_id=mac1&limit=1&q=Gem%26ma&before_updated_at=9223372036854775807&before_id=task%26one");
      const rpc = await incoming;
      assert.equal(rpc.method, "GET");
      assert.equal(rpc.path, "/v1/history/tasks?q=Gem%26ma&limit=1&before_updated_at=9223372036854775807&before_id=task%26one");
      agent.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body }));
      const result = await loading;
      assert.equal(result.status, status);
      if (status === 200) assert.deepEqual(await result.json(), body);
    }
    const registry = "/api/relay/v1/registry";
    assert.equal((await request(registry)).status, 400);
    assert.equal((await request(registry + "?host_id=offline")).status, 503);
    const rpcBody = (value: unknown) => ({ method: "POST", body: JSON.stringify(value) });
    const missions = "/api/relay/v1/missions";
    const wake = { mission_id: "docs", host: "mac1", request_id: "wake-once", expected_revision: 2, action: { kind: "wake" } };
    assert.equal((await request(missions)).status, 400);
    assert.equal((await request(missions + "?host_id=mac1&host_id=other")).status, 400);
    assert.equal((await request(missions + "/commands?host_id=mac1", "phone-token", rpcBody({...wake, host: "other"}))).status, 400);
    assert.equal((await request(missions + "/checkpoint?host_id=mac1", "phone-token", rpcBody(wake))).status, 404);
    assert.equal((await request(missions + "?host_id=offline")).status, 503);
    for (const [suffix, body] of [["", null], ["/docs", null], ["/commands", wake]] as const) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const loading = request(missions + suffix + "?host_id=mac1", "phone-token", body ? rpcBody(body) : {});
      const msg = await incoming;
      assert.equal(msg.path, "/v1/missions" + suffix);
      if (body) assert.deepEqual(msg.body, body);
      agent.send(JSON.stringify({ type: "rpc_response", request_id: msg.request_id, status: 200, body: {host: "mac1"} }));
      assert.deepEqual(await (await loading).json(), {host: "mac1"});
    }
    for (const number of ["9007199254740993", "1.00000000000000001", "1e309"]) {
      const raw = JSON.stringify({...wake,action:{kind:"grant",microfuel:1}}).replace('"microfuel":1','"microfuel":'+number);
      assert.equal((await request(missions + "/commands?host_id=mac1", "phone-token", {method:"POST",body:raw})).status,400);
    }
    for (const [target, payload, value] of [[missions + "/docs", null, "9007199254740993"], [missions + "/commands", wake, "-9007199254740993"],
      ["/api/relay/v1/fuel-pools/docs", null, "9007199254740993"]] as const) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const pending = request(target + "?host_id=mac1", "phone-token", payload ? rpcBody(payload) : {});
      const rpc = await incoming;
      agent.send(JSON.stringify({type:"rpc_response",request_id:rpc.request_id,status:200,body:{balance_microfuel:1}}).replace('"balance_microfuel":1','"balance_microfuel":'+value));
      const response = await pending;
      assert.equal(response.status,502);
      assert.equal((await response.json() as {error:{code:string}}).error.code,"INEXACT_MISSION_NUMBER");
    }
    const incomingPasses = messageWhere(agent, event => event.type === "rpc_request");
    const passes = request(missions + "/docs/passes?host_id=mac1&limit=8&after=first");
    const passMessage = await incomingPasses;
    assert.equal(passMessage.path, "/v1/missions/docs/passes?after=first&limit=8");
    agent.send(JSON.stringify({type:"rpc_response", request_id:passMessage.request_id, status:200, body:{passes:[]}}));
    assert.deepEqual(await (await passes).json(), {passes:[]});
    assert.equal((await request(missions + "?host_id=mac1&limit=999")).status, 400);
    const route = { project: "docs", cwd: "/work/docs", work_class: "taste" };
    for (const [path, query, forwarded, payload] of [
      ["/v1/routing/preferences", "", "", null],
      ["/v1/fuel-pools/docs", "", "", null],
      ["/v1/fuel-pools/commands", "", "", {host:"mac1",pool_id:"docs",request_id:"once",expected_revision:0,daily_microfuel:40,weights:{guides:3,install:1}}],
      ["/v1/routing/preview", "", "", route],
      ["/v1/forum/questions/first", "&project=Docs%26Support", "?project=Docs%26Support", null],
    ] as const) {
      assert.equal((await request("/api/relay" + path, "phone-token", payload ? rpcBody(payload) : {})).status, 400);
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const pending = request("/api/relay" + path + "?host_id=mac1" + query, "phone-token", payload ? rpcBody(payload) : {});
      const rpc = await incoming;
      assert.equal(rpc.path, path + forwarded);
      if (payload) assert.deepEqual(rpc.body, payload);
      const responseBody = path.startsWith("/v1/fuel-pools/") ? {host:"mac1",weights:{authorization:2,config_dir:1},access_token:"removed"} : {host:"mac1"};
      agent.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: responseBody }));
      const reply = await pending;
      assert.equal(reply.status,200);
      if (path.startsWith("/v1/fuel-pools/")) assert.deepEqual(await reply.json(),{host:"mac1",weights:{authorization:2,config_dir:1}});
    }
    assert.equal((await request("/api/relay/v1/routing/preview?host_id=mac1", "phone-token", rpcBody({ ...route, work_class: "cheap" }))).status, 400);
    assert.equal((await request("/api/relay/v1/forum/questions/first?host_id=mac1")).status, 400);
    const selection = { id: "@vapor/forum", version: "0.6.0", sha256: digest };
    assert.equal((await request(registry + "/preview?host_id=mac1", "phone-token", rpcBody({ ...selection, host_id: "mac2" }))).status, 400);
    assert.equal((await request(registry + "/install?host_id=mac1", "phone-token", rpcBody(selection))).status, 400);
    const approved = { ...selection, approve_permissions: true, approval_token: "reviewed-preview" };
    const stages = [["", null], ["/preview", selection], ["/preview", { ...selection, id: "example/page", version: "1.0.0-beta.1" }], ["/install", { ...approved, id: "example/page" }], ["/install", approved]] as const;
    for (const [stage, payload] of stages) {
      const incoming = messageWhere(agent, event => event.type === "rpc_request");
      const loading = request(registry + stage + "?host_id=mac1", "phone-token", payload ? rpcBody(payload) : {});
      const rpc = await incoming;
      assert.equal(rpc.path, "/v1/registry" + stage);
      if (payload) assert.deepEqual(rpc.body, payload);
      agent.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: { ok: true } }));
      assert.equal((await loading).status, 200);
    }
    const blobRoute = registry + "/blobs/" + digest + ".vpkg";
    assert.equal((await request(blobRoute)).status, 400);
    assert.equal((await request(blobRoute + "?host_id=unknown")).status, 503);
    const bundle = { sha256: digest, bytes: bytes.length, publisher: "a".repeat(64), encoding: "base64", data: Buffer.from(bytes).toString("base64") };
    for (const [candidate, expected] of [[bundle, 200], [{ ...bundle, data: "a".repeat(bundle.data.length) }, 502], [{ ...bundle, bytes: 524289 }, 502]] as const) {
      const arriving = messageWhere(agent, evt => evt.type === "rpc_request");
      const loading = request(blobRoute + "?host_id=mac1");
      const msg = await arriving;
      assert.equal(msg.path, "/v1/registry/blobs/" + digest + ".vpkg");
      agent.send(JSON.stringify({ type: "rpc_response", request_id: msg.request_id, status: 200, body: candidate }));
      const response = await loading;
      assert.equal(response.status, expected);
      if (expected === 200) assert.deepEqual(await response.json(), bundle);
    }
    for (const [route, body] of [["session-visuals", ["id"]], ["session-slots", { ids: ["id"], slots: ["session.row.title"] }]] as const) {
      const path = "/api/relay/v1/ui/" + route;
      assert.equal((await request(path, "phone-token", rpcBody(body))).status, 400);
      assert.equal((await request(path + "?host_id=offline", "phone-token", rpcBody(body))).status, 503);
      const message = messageWhere(agent, event => event.type === "rpc_request");
      const loading = request(path + "?host_id=mac1", "phone-token", rpcBody(body));
      const cmd = await message;
      assert.equal(cmd.path, "/v1/ui/" + route);
      assert.deepEqual(cmd.body, body);
      const projection = { id: { "session.row.title": { kind: "badge_pill", label: "Work", accent_hex: "#e85d2a" } } };
      agent.send(JSON.stringify({ type: "rpc_response", request_id: cmd.request_id, status: 200, body: projection }));
      assert.deepEqual(await (await loading).json(), projection);
    }
    const slotsPath = "/api/relay/v1/ui/session-slots?host_id=mac1";
    assert.equal((await request(slotsPath, "phone-token", rpcBody({ ids: [], slots: ["*"] }))).status, 400);
    assert.equal((await request(slotsPath, "phone-token", rpcBody({ ids: Array(129).fill("id"), slots: ["session.row.meta"] }))).status, 400);
    const rename = "/api/relay/v1/tasks/task/rename";
    const renameBody = rpcBody({ title: "New name" });
    assert.equal((await request(rename)).status, 405);
    assert.equal((await request(rename, "bad-token", renameBody)).status, 401);
    assert.equal((await request(rename + "?host_id=mac1&hostId=linux2", "phone-token", renameBody)).status, 400);
    assert.equal((await request(rename, "phone-token", rpcBody({ title: 123 }))).status, 400);
    assert.equal((await request(rename, "phone-token", rpcBody({ title: "x", host_id: "mac1" }))).status, 400);
    assert.equal((await request(rename, "phone-token", rpcBody({ title: "x".repeat(8192) }))).status, 413);
    assert.equal((await request(rename + "?host_id=offline", "phone-token", renameBody)).status, 503);
    const second = await request("/api/relay/agent/ws?hostId=linux2", "second-token", { headers: { upgrade: "websocket" } });
    assert.equal(second.status, 101);
    secondary = second.webSocket as unknown as WebSocket;
    (secondary as WebSocket & { accept(): void }).accept();
    const advertised = messageWhere(phone, event => event.type === "snapshot" && Array.isArray(event.accounts) && event.accounts.length === 2);
    secondary.send(JSON.stringify({ type: "host_hello", accounts: [{ id: "other" }], tasks: [{ id: "task" }, { id: "a/b" }, { id: "replica", host_id: "mac1" }] }));
    await advertised;
    assert.equal((await request(rename, "phone-token", renameBody)).status, 409);
    const special = "/api/relay/v1/tasks/a%2Fb/rename";
    assert.equal((await request(special + "?host_id=mac1", "phone-token", renameBody)).status, 404);
    assert.equal((await request("/api/relay/v1/tasks/replica/rename?host_id=linux2", "phone-token", renameBody)).status, 404);
    for (const [path, id, requestBody, title] of [[rename + "?host_id=linux2", "task", { title: "New name" }, "New name"],
        [special, "a/b", {}, null]] as const) {
      const message = messageWhere(secondary, event => event.type === "rpc_request");
      const response = request(path, "phone-token", rpcBody(requestBody));
      const rpc = await message;
      assert.equal(rpc.path, "/v1/tasks/" + encodeURIComponent(id) + "/rename");
      assert.deepEqual(rpc.body, { title });
      secondary.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body: { id, title: title ?? "Automatic" } }));
      const result = await response;
      assert.equal(result.status, 200);
      assert.equal((await result.json()).host_id, "linux2");
    }
    for (const body of [null, { id: "another" }, { id: "task", host_id: "mac1" }]) {
      const arriving = messageWhere(secondary, event => event.type === "rpc_request");
      const response = request(rename + "?host_id=linux2", "phone-token", renameBody);
      const rpc = await arriving;
      secondary.send(JSON.stringify({ type: "rpc_response", request_id: rpc.request_id, status: 200, body }));
      assert.equal((await response).status, 502);
    }
    let forwardedAfterDowngrade = false;
    agent.addEventListener("message", (event: MessageEvent) => {
      if (JSON.parse(String(event.data)).type === "rpc_request") forwardedAfterDowngrade = true;
    });
    await db.prepare("UPDATE subscriptions SET status='canceled' WHERE account_id='user'").run();
    const downgraded = await request(`/api/relay/v1/blobs/${digest}?host_id=mac1`);
    assert.equal(downgraded.status, 402);
    assert.equal((await downgraded.json()).error.code, "SUBSCRIPTION_REQUIRED");
    assert.equal((await request(registry + "?host_id=mac1")).status, 402);
    assert.equal((await request(history + "?host_id=mac1")).status, 402);
    assert.equal((await request(rename + "?host_id=mac1", "phone-token", renameBody)).status, 402);
    assert.equal(forwardedAfterDowngrade, false);
    await db.prepare("UPDATE subscriptions SET status='active' WHERE account_id='user'").run();
    // The socket is still open when the database changes. Neither a moved nor a revoked
    // host device may receive a permission approval that targets its former host identity.
    await db.prepare("UPDATE devices SET host_id='other' WHERE id='host-token'").run();
    assert.equal((await request(history + "?host_id=mac1")).status, 503);
    assert.equal((await request(rename + "?host_id=mac1", "phone-token", renameBody)).status, 503);
    assert.equal((await request(registry + "/install?host_id=mac1", "phone-token", rpcBody(approved))).status, 503);
    await db.prepare("UPDATE devices SET host_id='mac1', revoked_at_ms=2 WHERE id='host-token'").run();
    assert.equal((await request(registry + "/install?host_id=mac1", "phone-token", rpcBody(approved))).status, 503);
    assert.equal(forwardedAfterDowngrade, false);
    const closed = new Promise<void>((resolve) => phone!.addEventListener("close", () => resolve(), { once: true }));
    assert.equal((await request("/api/device/current", "phone-token", { method: "DELETE" })).status, 200);
    await closed;
    assert.equal((await request("/api/relay/v1/health")).status, 401);
  } finally {
    try { agent?.close(); secondary?.close(); phone?.close(); } finally { await mf.dispose(); }
  }
});
