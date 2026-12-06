/** Frozen parent-token ledger. This command never refreshes prompt capture. */
import { createHash } from "node:crypto";
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, resolve } from "node:path";
import { inspectBuildlogProviderTranscript } from "../packages/domain/src/buildlog-providers.ts";
import { buildlogAntigravitySpawns, isBuildlogWorkerUsageLedger, projectBuildlogAntigravityWorker, projectBuildlogClaudeWorker, buildlogCodexReceiptTurns, projectBuildlogCodexReceipts, isBuildlogTokenUsageLedger, projectBuildlogTokenUsage, summarizeBuildlogTokenUsage } from "../packages/domain/src/buildlog-tokens.ts";

export const buildlogEventsDigest = events => createHash("sha256").update(JSON.stringify(events)).digest("hex");

export function loadBuildlogTokenUsage(root, events) {
  const path = resolve(root, "buildlog/tokens.cache.json");
  if (!existsSync(path)) return [[], []];
  const cache = JSON.parse(readFileSync(path, "utf8"));
  const keys = Object.keys(cache).sort().join(",");
  // The historical census stays bound to its exact original event set. Later
  // reviewed turns can be added to the Trail ledger without rereading old logs.
  let frozen = events;
  if (cache.schemaVersion === 3) {
    const ids = new Set(cache.eventIds);
    if (!Array.isArray(cache.eventIds) || ids.size !== cache.eventIds.length) throw new Error("Invalid frozen event manifest.");
    frozen = events.filter(event => ids.has(event.id));
    if (frozen.length !== ids.size) throw new Error("A historical turn is missing from the frozen ledger scope.");
  }
  const validLegacy = cache.schemaVersion === 1 && keys === "eventsSha256,schemaVersion,scope,tokenUsage";
  const validWorkerKeys = cache.schemaVersion === 2 && keys === "eventsSha256,schemaVersion,scope,tokenUsage,workerTokenUsage" ||
    cache.schemaVersion === 3 && keys === "eventIds,eventsSha256,schemaVersion,scope,tokenUsage,workerTokenUsage";
  if (!validLegacy && !(validWorkerKeys && isBuildlogWorkerUsageLedger(cache.workerTokenUsage, frozen)) ||
      cache.scope !== "captured-parent-turns" || !isBuildlogTokenUsageLedger(cache.tokenUsage, frozen)) throw new Error("Invalid frozen token ledger.");
  if (cache.eventsSha256 !== buildlogEventsDigest(frozen)) {
    throw new Error("Stale frozen token ledger: run buildlog sync-tokens for the exact captured events.");
  }
  return [cache.tokenUsage, cache.workerTokenUsage ?? []];
}

function option(args, name) { const index = args.indexOf(name); return index < 0 ? undefined : args[index + 1]; }
function profiles(family, child) {
  const root = resolve(homedir(), ".local/state/diocles", family);
  return existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter(entry => entry.isDirectory() && /^[a-f0-9]{64}$/.test(entry.name))
    .map(entry => resolve(root, entry.name, child)).filter(path => existsSync(path)) : [];
}
function files(root) {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? files(resolve(root, entry.name))
    : entry.isFile() && entry.name.endsWith(".jsonl") && !entry.name.startsWith("agent-") ? [resolve(root, entry.name)] : []);
}
function agentFiles(root) {
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? agentFiles(resolve(root, entry.name))
    : entry.isFile() && entry.name.endsWith(".jsonl") && entry.name.startsWith("agent-") ? [resolve(root, entry.name)] : []);
}
function sourceText(path) {
  try { return readFileSync(path, "utf8"); } catch { throw new Error("A captured parent transcript is unavailable; token ledger was not changed."); }
}
function sidechainMeta(path) {
  const fd = openSync(path, "r");
  try {
    const bytes = Buffer.alloc(64 * 1024), size = readSync(fd, bytes, 0, bytes.length, 0);
    for (const line of bytes.subarray(0, size).toString("utf8").split("\n", 16)) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        if (row?.isSidechain === true && typeof row.sessionId === "string" && typeof row.agentId === "string") {
          return { sessionId: row.sessionId, agentId: row.agentId };
        }
      } catch {}
    }
    return null;
  } finally { closeSync(fd); }
}
function firstRow(path) {
  const fd = openSync(path, "r");
  try {
    const bytes = Buffer.alloc(512 * 1024), size = readSync(fd, bytes, 0, bytes.length, 0);
    try { return JSON.parse(bytes.subarray(0, size).toString("utf8").split("\n", 1)[0]); } catch { return {}; }
  } finally { closeSync(fd); }
}
function nativeKey(provider, id) {
  return `${provider}:${createHash("sha256").update(`${provider}:${id}`).digest("hex").slice(0, 24)}`;
}

export function syncBuildlogTokens(root, args) {
  const promptPath = resolve(root, "buildlog/prompts.cache.json"), outputPath = resolve(root, "buildlog/tokens.cache.json");
  const events = JSON.parse(readFileSync(promptPath, "utf8")).events;
  const groups = new Map();
  const through = events.reduce((latest, event) => Math.max(latest, event.observedEndMs ?? event.timestampMs), 0);
  for (const event of events) {
    const group = groups.get(event.sessionKey) ?? [];
    group.push(event); groups.set(event.sessionKey, group);
  }
  const brain = option(args, "--brain-dir") ?? process.env.AGY_BRAIN_DIR;
  const explicit = Boolean(brain || option(args, "--codex-dir") || option(args, "--claude-dir"));
  const brainRoot = resolve(brain ?? resolve(homedir(), ".gemini/antigravity-cli/brain"));
  const codexRoots = option(args, "--codex-dir") ? [resolve(option(args, "--codex-dir"))] : explicit ? [] :
    [resolve(homedir(), ".codex/sessions"), ...profiles("codex-profiles", "home/sessions"), ...profiles("codex-personal", "home/sessions")];
  const claudeRoots = option(args, "--claude-dir") ? [resolve(option(args, "--claude-dir"))] : explicit ? [] :
    [resolve(homedir(), ".claude/projects"), ...profiles("claude-profiles", "config/projects"), ...profiles("claude-personal", "config/projects")];
  const sources = new Map(), codexWorkers = new Map(), claudeWorkersByParent = new Map();
  for (const path of new Set(claudeRoots.flatMap(agentFiles))) {
    const meta = sidechainMeta(path);
    if (meta) {
      const list = claudeWorkersByParent.get(meta.sessionId) ?? new Map();
      const prior = list.get(meta.agentId);
      if (!prior || statSync(path).mtimeMs > statSync(prior).mtimeMs) list.set(meta.agentId, path);
      claudeWorkersByParent.set(meta.sessionId, list);
    }
  }
  if ((!explicit || brain) && existsSync(brainRoot)) for (const entry of readdirSync(brainRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const key = entry.name.slice(0, 6), path = resolve(brainRoot, entry.name, ".system_generated/logs/transcript.jsonl");
    if (!groups.has(key) || !existsSync(path)) continue;
    if (sources.has(key)) throw new Error("Captured parent source identity is ambiguous; token ledger was not changed.");
    sources.set(key, { provider: "antigravity", path });
  }
  for (const [provider, roots] of [["codex", codexRoots], ["claude", claudeRoots]]) {
    for (const path of new Set(roots.flatMap(files))) {
      const first = firstRow(path);
      const id = provider === "codex" && first.type === "session_meta" && typeof first.payload?.id === "string"
        ? first.payload.id : typeof first.sessionId === "string" ? first.sessionId : basename(path, ".jsonl");
      const key = nativeKey(provider, id);
      if (provider === "codex" && first.type === "session_meta" && first.payload?.thread_source === "subagent" && typeof first.payload.parent_thread_id === "string") {
        const parent = groups.get(nativeKey(provider, first.payload.parent_thread_id));
        const spawnMs = Date.parse(first.payload.timestamp);
        const event = parent?.findLast(turn => turn.timestampMs <= spawnMs && spawnMs <= (turn.observedEndMs ?? turn.timestampMs));
        if (parent && spawnMs >= parent[0].timestampMs && spawnMs <= through) {
          const prior = codexWorkers.get(id);
          if (!prior || statSync(path).mtimeMs > statSync(prior.path).mtimeMs) codexWorkers.set(id, { path, spawnMs, event, parentKey: nativeKey(provider, first.payload.parent_thread_id) });
        }
      }
      if (!groups.has(key)) continue;
      const raw = sourceText(path);
      if (inspectBuildlogProviderTranscript(raw, provider).excludedHistory) continue;
      const prior = sources.get(key);
      if (!prior || statSync(path).mtimeMs > statSync(prior.path).mtimeMs) sources.set(key, { provider, path, id });
    }
  }
  const observations = [], workers = new Map(), codexTurns = new Map();
  for (const [key, sourceEvents] of groups) {
    const source = sources.get(key);
    if (!source) throw new Error("A captured parent transcript is unavailable; token ledger was not changed.");
    const raw = sourceText(source.path);
    if (source.provider === "codex") {
      const turns = buildlogCodexReceiptTurns(raw, source.id, sourceEvents);
      codexTurns.set(key, turns);
      const receipts = projectBuildlogCodexReceipts(raw, source.id, turns, through);
      const measured = new Set(receipts.map(item => item.promptId));
      // Older native formats have cumulative counters only. Choose one source
      // per turn so a receipt and its later snapshot can never count twice.
      const fallback = projectBuildlogTokenUsage(raw, source.provider, sourceEvents).filter(item => !measured.has(item.promptId));
      observations.push(...receipts, ...fallback);
    } else {
      observations.push(...projectBuildlogTokenUsage(raw, source.provider, sourceEvents));
    }
    if (source.provider === "antigravity") for (const spawn of buildlogAntigravitySpawns(raw, sourceEvents)) {
      if (workers.has(spawn.id)) continue;
      const path = resolve(brainRoot, spawn.id, ".system_generated/logs/transcript.jsonl");
      if (!existsSync(path)) throw new Error("A linked worker transcript is unavailable; token ledger was not changed.");
      const usage = projectBuildlogAntigravityWorker(sourceText(path), spawn.timestampMs, spawn.event, through);
      workers.set(spawn.id, { provider: "antigravity", usage: usage ? [usage] : [] });
    }
    if (source.provider === "claude") {
      const childPaths = claudeWorkersByParent.get(source.id) ?? new Map();
      for (const [agentId, childPath] of childPaths) {
        const childRaw = sourceText(childPath);
        const usage = projectBuildlogClaudeWorker(childRaw, source.id, sourceEvents, through);
        if (usage) workers.set(`claude:${source.id}:${agentId}`, { provider: "claude", usage: [usage] });
      }
    }
  }
  for (const [id, source] of codexWorkers) {
    const usage = projectBuildlogCodexReceipts(sourceText(source.path), id, codexTurns.get(source.parentKey) ?? new Map(), through, source.spawnMs);
    if (source.event || usage.length) workers.set("codex:" + id, { provider: "codex", usage });
  }
  const tokenUsage = summarizeBuildlogTokenUsage(observations, events);
  const workerTokenUsage = tokenUsage.map(({ provider }) => {
    const found = [...workers.values()].filter(worker => worker.provider === provider);
    const covered = found.filter(worker => worker.usage.length);
    const records = covered.flatMap(worker => worker.usage);
    const sum = field => records.reduce((total, worker) => total + worker[field], 0);
    return { provider, inputTokens: covered.length ? sum("inputTokens") : null,
      cachedInputTokens: covered.length ? sum("cachedInputTokens") : null, outputTokens: covered.length ? sum("outputTokens") : null,
      coveredSessions: covered.length, discoveredSessions: found.length, usageRecords: sum("usageRecords") };
  });
  if (!isBuildlogWorkerUsageLedger(workerTokenUsage, events)) throw new Error("Invalid worker measurements; token ledger was not changed.");
  const payload = `${JSON.stringify({ schemaVersion: 2, scope: "captured-parent-turns", eventsSha256: buildlogEventsDigest(events), tokenUsage, workerTokenUsage }, null, 2)}\n`;
  if (!existsSync(outputPath) || readFileSync(outputPath, "utf8") !== payload) {
    mkdirSync(dirname(outputPath), { recursive: true }); writeFileSync(outputPath, payload, "utf8");
  }
  console.log(`Token ledger ready: ${tokenUsage.reduce((sum, source) => sum + source.coveredPrompts, 0)}/${events.length} frozen parent turns measured; prompt capture unchanged.`);
}
