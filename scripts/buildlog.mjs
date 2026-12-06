#!/usr/bin/env node
/**
 * Incremental multi-repo buildlog pipeline for vapor.town/buildlog.
 *
 * Usage:
 *   node --import tsx scripts/buildlog.mjs sync [--fetch] [--src-root <dir>]
 *   node --import tsx scripts/buildlog.mjs status
 *   node --import tsx scripts/buildlog.mjs build
 *   node --import tsx scripts/buildlog.mjs check
 *
 * Design principles:
 *  - Fast & incremental: stores per-repo watermarks (lastSeenSha) in
 *    buildlog/commits.cache.json and only queries git commits in
 *    `<lastSeenSha>..origin/<branch>`, never re-querying known history.
 *  - Simple storage: plain git-tracked JSON files under buildlog/.
 *  - Editorial separation: buildlog/commits.cache.json is machine-owned;
 *    buildlog/chapters.json is editor-owned (human or agent).
 *  - Zero runtime Worker bloat: compiles static JSON & Markdown outputs.
 */

import { admitBuildlogTrail, loadBuildlogTrail, syncBuildlogTrail, withTrailAdmissions, withTrailPublicationLock } from "./buildlog-trail.mjs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  compileBuildlogDataset,
  extractPrNumber,
  findUnsummarizedCommits,
  mergeCommitCache,
  renderBuildlogMarkdown,
} from "../packages/domain/src/buildlog.ts";
import {
  BUILDLOG_TRANSCRIPT_PARSER_VERSION,
  hasVaporBuildlogFirstRequest,
  mergeBuildlogPullRequests,
  parseBuildlogTranscript,
} from "../packages/domain/src/buildlog-transcript.ts";
import {
  inspectBuildlogProviderTranscript,
  parseBuildlogClaudeTranscript,
  parseBuildlogCodexTranscript,
  summarizeBuildlogProviders,
} from "../packages/domain/src/buildlog-providers.ts";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const BUILDLOG_DIR = resolve(ROOT, "buildlog");
const REPOS_PATH = resolve(BUILDLOG_DIR, "repos.json");
const CACHE_PATH = resolve(BUILDLOG_DIR, "commits.cache.json");
const PROMPTS_CACHE_PATH = resolve(BUILDLOG_DIR, "prompts.cache.json");
const LOCAL_TRANSCRIPTS_CACHE_PATH = resolve(BUILDLOG_DIR, ".transcripts.local.json");
const PULL_REQUESTS_CACHE_PATH = resolve(BUILDLOG_DIR, "pull-requests.cache.json");
const CHAPTERS_PATH = resolve(BUILDLOG_DIR, "chapters.json");

const WEB_DATA_OUT = resolve(ROOT, "apps/web/src/data/buildlog.generated.json");
const PUBLIC_JSON_OUT = resolve(ROOT, "apps/web/public/buildlog.json");
const PUBLIC_MD_OUT = resolve(ROOT, "apps/web/public/buildlog.md");

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function git(cwd, args) {
  return execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function resolveRepoCheckout(repoId, srcRoot) {
  const candidates = [
    resolve(srcRoot, repoId),
    ...(repoId === "vaportown" ? [ROOT] : []),
  ];
  for (const dir of candidates) {
    if (existsSync(resolve(dir, ".git"))) {
      return dir;
    }
  }
  return null;
}

function resolveTargetRef(cwd, branch) {
  try {
    git(cwd, ["rev-parse", "--verify", `origin/${branch}`]);
    return `origin/${branch}`;
  } catch {
    return branch;
  }
}

function isAncestor(cwd, ancestorSha, headRef) {
  try {
    execFileSync("git", ["-C", cwd, "merge-base", "--is-ancestor", ancestorSha, headRef], {
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

function parseGitLogWithNumstat(raw, repo) {
  if (!raw.trim()) return [];
  const commits = [];
  const records = raw.split("\x1e").filter((r) => r.trim().length > 0);

  for (const record of records) {
    const lines = record.trim().split("\n");
    const header = lines[0];
    if (!header) continue;
    const [sha, timestamp, subject] = header.split("\x1f");
    if (!sha || !timestamp || subject === undefined) continue;

    let filesChanged = 0;
    let insertions = 0;
    let deletions = 0;

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i]?.trim();
      if (!line) continue;
      const parts = line.split("\t");
      if (parts.length < 3) continue;
      filesChanged += 1;
      const ins = parts[0] === "-" ? 0 : Number.parseInt(parts[0], 10);
      const del = parts[1] === "-" ? 0 : Number.parseInt(parts[1], 10);
      if (Number.isFinite(ins)) insertions += ins;
      if (Number.isFinite(del)) deletions += del;
    }

    const prNumber = extractPrNumber(subject);
    const baseUrl = `https://github.com/${repo.github}`;
    commits.push({
      repo: repo.id,
      sha,
      shortSha: sha.slice(0, 7),
      timestamp,
      timestampMs: Date.parse(timestamp),
      subject,
      ...(prNumber !== undefined ? { prNumber } : {}),
      filesChanged,
      insertions,
      deletions,
      commitUrl: `${baseUrl}/commit/${sha}`,
      ...(prNumber !== undefined ? { prUrl: `${baseUrl}/pull/${prNumber}` } : {}),
    });
  }

  return commits;
}

function loadCache() {
  if (!existsSync(CACHE_PATH)) {
    return {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      watermarks: {},
      commits: [],
    };
  }
  return readJson(CACHE_PATH);
}

function cmdSync(args) {
  const shouldFetch = args.includes("--fetch");
  const srcRootIdx = args.indexOf("--src-root");
  const srcRoot =
    srcRootIdx >= 0 && args[srcRootIdx + 1]
      ? resolve(args[srcRootIdx + 1])
      : process.env.VAPOR_SRC_ROOT
        ? resolve(process.env.VAPOR_SRC_ROOT)
        : resolve(ROOT, "..");

  const { repos } = readJson(REPOS_PATH);
  const cache = loadCache();
  const nextWatermarks = { ...cache.watermarks };
  const incoming = [];
  const nowIso = new Date().toISOString();

  let totalAdded = 0;
  let totalSkipped = 0;

  for (const repo of repos) {
    const dir = resolveRepoCheckout(repo.id, srcRoot);
    if (!dir) {
      console.log(`  [skip] ${repo.id}: no local checkout found under ${srcRoot}`);
      totalSkipped += 1;
      continue;
    }

    if (shouldFetch) {
      git(dir, ["fetch", "origin", "--quiet"]);
    }

    const ref = resolveTargetRef(dir, repo.branch);
    const headSha = git(dir, ["rev-parse", ref]);
    const existingWatermark = cache.watermarks[repo.id];

    if (existingWatermark?.lastSeenSha === headSha) {
      console.log(`  [cached] ${repo.id}: already at ${headSha.slice(0, 7)} (0 new)`);
      continue;
    }

    let range = ref;
    let mode = "full";
    if (existingWatermark?.lastSeenSha && isAncestor(dir, existingWatermark.lastSeenSha, ref)) {
      range = `${existingWatermark.lastSeenSha}..${ref}`;
      mode = "incremental";
    }

    const raw = git(dir, [
      "log",
      range,
      "--format=%x1e%H%x1f%aI%x1f%s",
      "--numstat",
    ]);
    const parsed = parseGitLogWithNumstat(raw, repo);
    incoming.push(...parsed);
    totalAdded += parsed.length;

    const existingRepoCount = cache.commits.filter((c) => c.repo === repo.id).length;
    nextWatermarks[repo.id] = {
      lastSeenSha: headSha,
      lastSyncedAt: nowIso,
      commitCount: mode === "incremental" ? existingRepoCount + parsed.length : parsed.length,
    };

    console.log(
      `  [${mode}] ${repo.id}: +${parsed.length} commit${parsed.length === 1 ? "" : "s"} -> ${headSha.slice(0, 7)}`,
    );
  }

  const repoById = new Map(repos.map((r) => [r.id, r]));
  const mergedCommits = mergeCommitCache(cache.commits, incoming).map((c) => {
    const repo = repoById.get(c.repo);
    if (!repo) return c;
    const baseUrl = `https://github.com/${repo.github}`;
    return {
      ...c,
      commitUrl: `${baseUrl}/commit/${c.sha}`,
      ...(c.prNumber !== undefined ? { prUrl: `${baseUrl}/pull/${c.prNumber}` } : {}),
    };
  });
  const commitsChanged = JSON.stringify(mergedCommits) !== JSON.stringify(cache.commits);
  const nextCache = {
    schemaVersion: 1,
    updatedAt: totalAdded > 0 || commitsChanged ? nowIso : cache.updatedAt,
    watermarks: nextWatermarks,
    commits: mergedCommits,
  };

  if (totalAdded > 0 || commitsChanged || !existsSync(CACHE_PATH)) {
    writeJson(CACHE_PATH, nextCache);
  }

  console.log(
    `\nCache ready: ${mergedCommits.length} total commits across ${repos.length} repos (${totalAdded} newly synced, ${totalSkipped} skipped).`,
  );

  printUnsummarizedReport(mergedCommits);
}

function printUnsummarizedReport(commits) {
  if (!existsSync(CHAPTERS_PATH)) {
    console.log(`\nNo ${CHAPTERS_PATH} yet — all ${commits.length} commits are unsummarized.`);
    return;
  }
  const chaptersFile = readJson(CHAPTERS_PATH);
  const unsummarized = findUnsummarizedCommits(commits, chaptersFile.chapters);
  if (unsummarized.length === 0) {
    console.log("\nEditorial coverage: 100% (0 unsummarized commits).");
    return;
  }
  console.log(`\nUnsummarized commits (${unsummarized.length}):`);
  for (const c of unsummarized) {
    console.log(`  ${c.timestamp.slice(0, 16)} | ${c.repo.padEnd(25)} | ${c.shortSha} | ${c.subject}`);
  }
}

function cmdStatus() {
  const { repos } = readJson(REPOS_PATH);
  const cache = loadCache();
  console.log(`Buildlog Cache Status (${cache.commits.length} commits across ${repos.length} repos):`);
  for (const repo of repos) {
    const wm = cache.watermarks[repo.id];
    const count = cache.commits.filter((c) => c.repo === repo.id).length;
    console.log(
      `  ${repo.id.padEnd(26)} ${String(count).padStart(3)} commits  watermark=${wm ? wm.lastSeenSha.slice(0, 7) : "none"}`,
    );
  }
  printUnsummarizedReport(cache.commits);
}

function loadPromptsCache() {
  if (!existsSync(PROMPTS_CACHE_PATH)) {
    return {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      watermarks: {},
      events: [],
    };
  }
  return readJson(PROMPTS_CACHE_PATH);
}

function optionValue(args, name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

function privateJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  chmodSync(path, 0o600);
}

function providerKey(provider, nativeId) {
  return `${provider}:${createHash("sha256").update(`${provider}:${nativeId}`).digest("hex").slice(0, 24)}`;
}

function profileDirectories(family, child) {
  const root = resolve(homedir(), ".local/state/diocles", family);
  if (!existsSync(root)) return [];
  return readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && /^[a-f0-9]{64}$/.test(entry.name))
    .map(entry => resolve(root, entry.name, child))
    .filter(path => existsSync(path));
}

function sourceFiles(root) {
  if (!existsSync(root)) return [];
  const files = [];
  const visit = path => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      if (entry.isDirectory()) visit(resolve(path, entry.name));
      else if (entry.isFile() && entry.name.endsWith(".jsonl") && !entry.name.startsWith("agent-")) files.push(resolve(path, entry.name));
    }
  };
  visit(root);
  return files;
}

function firstJsonRow(path) {
  const fd = openSync(path, "r");
  try {
    const bytes = Buffer.alloc(512 * 1024);
    const size = readSync(fd, bytes, 0, bytes.length, 0);
    const firstLine = bytes.subarray(0, size).toString("utf8").split("\n", 1)[0];
    try { return JSON.parse(firstLine); } catch { return {}; }
  } finally { closeSync(fd); }
}

function cmdSyncPrompts(args) {
  const minimumTimestampMs = Date.parse(optionValue(args, "--since") ?? "2026-12-04T11:50:00-04:00");
  const untilArg = optionValue(args, "--until");
  const maximumTimestampMs = untilArg === "now"
    ? Number.POSITIVE_INFINITY
    : untilArg !== undefined
      ? Date.parse(untilArg)
      : Number.POSITIVE_INFINITY;
  if (untilArg !== undefined && untilArg !== "now" && !Number.isFinite(maximumTimestampMs)) {
    throw new Error("Invalid transcript --until timestamp.");
  }
  const brain = optionValue(args, "--brain-dir") ?? process.env.AGY_BRAIN_DIR;
  const brainDir = resolve(brain ?? resolve(homedir(), ".gemini/antigravity-cli/brain"));
  if (brain && !existsSync(brainDir)) throw new Error("The configured transcript directory is unavailable.");
  // Explicit source roots are hermetic for replay fixtures and portable imports.
  const explicit = Boolean(brain || optionValue(args, "--codex-dir") || optionValue(args, "--claude-dir"));
  const codexRoots = optionValue(args, "--codex-dir") ? [resolve(optionValue(args, "--codex-dir"))] : explicit ? [] : [
    resolve(homedir(), ".codex/sessions"), ...profileDirectories("codex-profiles", "home/sessions"), ...profileDirectories("codex-personal", "home/sessions"),
  ];
  const claudeRoots = optionValue(args, "--claude-dir") ? [resolve(optionValue(args, "--claude-dir"))] : explicit ? [] : [
    resolve(homedir(), ".claude/projects"), ...profileDirectories("claude-profiles", "config/projects"), ...profileDirectories("claude-personal", "config/projects"),
  ];
  const cache = loadPromptsCache();
  const { repos } = readJson(REPOS_PATH);
  const commitCache = loadCache();
  if (!Number.isFinite(minimumTimestampMs)) throw new Error("Invalid transcript --since timestamp.");
  const effectiveMaxMs = untilArg === "now"
    ? Number.POSITIVE_INFINITY
    : untilArg !== undefined
      ? maximumTimestampMs
      : (typeof cache.maximumTimestampMs === "number" ? cache.maximumTimestampMs : Number.POSITIVE_INFINITY);
  const commitCacheChanged = cache.commitCacheUpdatedAt !== commitCache.updatedAt;
  const expectedMaxProp = Number.isFinite(effectiveMaxMs) ? effectiveMaxMs : undefined;
  const cutoffChanged = cache.minimumTimestampMs !== minimumTimestampMs || cache.maximumTimestampMs !== expectedMaxProp;
  const localCache = existsSync(LOCAL_TRANSCRIPTS_CACHE_PATH) ? readJson(LOCAL_TRANSCRIPTS_CACHE_PATH) : { watermarks: {} };
  const admissions = { ...localCache.admissions };
  const recoveryPath = resolve(BUILDLOG_DIR, "recovered-turns.json");
  const recovery = existsSync(recoveryPath) ? readJson(recoveryPath) : { sessions: {} };
  const recoveryOnly = args.includes("--recover");
  if (recoveryOnly && (!Object.keys(recovery.sessions).length || !Number.isFinite(Date.parse(recovery.through)))) {
    throw new Error("A reviewed, time-bounded turn manifest is required for recovery.");
  }
  const snapshotMs = Date.now();
  for (const provider of ["codex", "claude"]) {
    const nativeId = optionValue(args, `--admit-${provider}`);
    if (nativeId) {
      if (!/^[A-Za-z0-9-]{1,128}$/.test(nativeId)) throw new Error("Invalid private source admission identifier.");
      admissions[providerKey(provider, nativeId)] = { throughTimestampMs: snapshotMs };
    }
  }
  // Admission survives a narrower capture. It is authorization to inspect this
  // source, not a public claim that it has samples in the selected time range.
  const admitted = new Set([...(localCache.admittedSessions ?? []), ...cache.events.map(event => event.sessionKey)]);
  const eventsBySession = new Map();
  for (const event of cache.events) {
    if (event.timestampMs < minimumTimestampMs || event.timestampMs > effectiveMaxMs) continue;
    const events = eventsBySession.get(event.sessionKey) ?? [];
    events.push(event); eventsBySession.set(event.sessionKey, events);
  }
  const nextWatermarks = {};
  const localWatermarks = { ...localCache.watermarks };
  for (const [key, watermark] of Object.entries(cache.watermarks)) {
    const events = eventsBySession.get(key);
    if (events?.length) {
      nextWatermarks[key] = { ...watermark, promptCount: events.length, lastTimestampMs: events.at(-1).timestampMs };
      delete localWatermarks[key];
    }
    else localWatermarks[key] = { mtimeMs: watermark.mtimeMs, parserVersion: watermark.parserVersion };
  }
  const descriptors = new Map();
  const add = descriptor => {
    const prior = descriptors.get(descriptor.key);
    if (prior && prior.nativeId !== descriptor.nativeId) throw new Error("Anonymous transcript identity collision.");
    if (!prior || (descriptor.actualMtimeMs ?? descriptor.mtimeMs) > (prior.actualMtimeMs ?? prior.mtimeMs)) descriptors.set(descriptor.key, descriptor);
  };
  if ((brain || !explicit) && existsSync(brainDir)) for (const id of readdirSync(brainDir).sort()) {
    const path = resolve(brainDir, id, ".system_generated/logs/transcript.jsonl");
    if (existsSync(path)) add({ provider: "antigravity", nativeId: id, key: id.slice(0, 6), path, mtimeMs: statSync(path).mtimeMs });
  }
  for (const [provider, roots] of [["codex", codexRoots], ["claude", claudeRoots]]) {
    for (const path of new Set(roots.flatMap(sourceFiles))) {
      const mtimeMs = statSync(path).mtimeMs;
      const first = firstJsonRow(path);
      const nativeId = provider === "codex" && first.type === "session_meta" && typeof first.payload?.id === "string"
        ? first.payload.id : typeof first.sessionId === "string" ? first.sessionId : basename(path, ".jsonl");
      const key = providerKey(provider, nativeId);
      // A known or explicitly admitted source must be reprojected when the
      // cutoff changes, even if its filesystem mtime predates that cutoff.
      if (mtimeMs < minimumTimestampMs && !admitted.has(key) && !admissions[key]) continue;
      // Explicit global-chat admissions are snapshots. Later file activity must
      // neither enter the projection nor publish unrelated modification times.
      add({ provider, nativeId, key, path, actualMtimeMs: mtimeMs,
        mtimeMs: admissions[key] ? admissions[key].throughTimestampMs : mtimeMs });
    }
  }
  const workspaceCache = new Map();
  const inWorkspace = cwd => {
    if (!cwd || !existsSync(resolve(cwd, ".git"))) return false;
    if (!workspaceCache.has(cwd)) {
      let url = "";
      try { url = git(cwd, ["remote", "get-url", "origin"]).replace(/\.git$/, "").replace(/^git@github\.com:/, "https://github.com/"); } catch { /* A removed checkout is not authoritative. */ }
      workspaceCache.set(cwd, repos.some(repo =>
        url === `https://github.com/${repo.github}` ||
        (repo.github === `vaportown/${repo.id}` && url === `https://github.com/hraness/${repo.id}`)));
    }
    return workspaceCache.get(cwd);
  };
  let scanned = 0, skippedCached = 0;
  for (const source of [...descriptors.values()].sort((a, b) => a.key.localeCompare(b.key))) {
    const reviewed = recovery.sessions[source.key];
    if (recoveryOnly && !reviewed) continue;
    const previous = nextWatermarks[source.key] ?? localWatermarks[source.key];
    const admissionChanged = admissions[source.key]?.throughTimestampMs !== localCache.admissions?.[source.key]?.throughTimestampMs;
    if (!recoveryOnly && previous?.mtimeMs === source.mtimeMs && previous?.parserVersion === BUILDLOG_TRANSCRIPT_PARSER_VERSION &&
        (!admitted.has(source.key) || !commitCacheChanged) && !cutoffChanged && !admissionChanged) { skippedCached++; continue; }
    scanned++;
    const raw = readFileSync(source.path, "utf8");
    let events = [];
    if (!recoveryOnly && source.provider === "antigravity") {
      if (admitted.has(source.key) || hasVaporBuildlogFirstRequest(raw)) {
        events = parseBuildlogTranscript(raw, source.key, repos, commitCache.commits, minimumTimestampMs,
          Number.isFinite(effectiveMaxMs) ? { through: effectiveMaxMs } : {});
      }
    } else if (!recoveryOnly) {
      const info = inspectBuildlogProviderTranscript(raw, source.provider);
      const manual = admissions[source.key];
      const workspace = inWorkspace(info.cwd);
      const matchingIdentity = source.provider !== "codex" || info.nativeId === source.nativeId;
      if (matchingIdentity && !info.excludedHistory && (info.hasExplicitVaporRequest || workspace || manual)) {
        const parse = source.provider === "codex" ? parseBuildlogCodexTranscript : parseBuildlogClaudeTranscript;
        events = parse(raw, source.key, repos, commitCache.commits, minimumTimestampMs, workspace || Boolean(manual),
          Math.min(effectiveMaxMs, manual ? manual.throughTimestampMs : Number.POSITIVE_INFINITY));
      }
    }
    if (reviewed) {
      const through = Math.min(Date.parse(recovery.through), effectiveMaxMs);
      const starts = new Set(reviewed.map(stamp => Date.parse(stamp)).filter(ms => ms >= minimumTimestampMs && ms <= through));
      const recovered = source.provider === "antigravity"
        ? parseBuildlogTranscript(raw, source.key, repos, commitCache.commits, minimumTimestampMs, { reviewedStarts: starts, through })
        : source.provider === "codex"
          ? parseBuildlogCodexTranscript(raw, source.key, repos, commitCache.commits, minimumTimestampMs, false, through, starts)
          : parseBuildlogClaudeTranscript(raw, source.key, repos, commitCache.commits, minimumTimestampMs, false, through, starts);
      if (recovered.length !== starts.size || recovered.some(event => !starts.has(event.timestampMs))) {
        throw new Error("A reviewed turn could not be reproduced; capture left unchanged.");
      }
      const merged = new Map((recoveryOnly ? eventsBySession.get(source.key) ?? [] : events).map(event => [event.id, event]));
      for (const event of recovered) merged.set(event.id, event);
      events = [...merged.values()].sort((a, b) => a.timestampMs - b.timestampMs || a.id.localeCompare(b.id));
    }
    eventsBySession.set(source.key, events);
    if (events.length) {
      admitted.add(source.key);
      nextWatermarks[source.key] = { mtimeMs: recoveryOnly ? (previous?.provider ? previous.mtimeMs : Date.parse(recovery.through)) : source.mtimeMs, parserVersion: BUILDLOG_TRANSCRIPT_PARSER_VERSION,
        provider: source.provider, lastTimestampMs: events.at(-1).timestampMs, promptCount: events.length };
      delete localWatermarks[source.key];
    } else {
      delete nextWatermarks[source.key];
      localWatermarks[source.key] = { mtimeMs: source.mtimeMs, parserVersion: BUILDLOG_TRANSCRIPT_PARSER_VERSION };
    }
  }
  if (recoveryOnly && Object.keys(recovery.sessions).some(key => !descriptors.has(key))) {
    throw new Error("A reviewed parent transcript is unavailable; capture left unchanged.");
  }
  const events = [...eventsBySession.values()].flat().sort((a, b) => a.timestampMs - b.timestampMs || a.id.localeCompare(b.id));
  const sources = summarizeBuildlogProviders(events);
  const changed = JSON.stringify(events) !== JSON.stringify(cache.events);
  if (changed || JSON.stringify(nextWatermarks) !== JSON.stringify(cache.watermarks) || commitCacheChanged || cutoffChanged ||
      JSON.stringify(sources) !== JSON.stringify(cache.sources) || !existsSync(PROMPTS_CACHE_PATH)) {
    withTrailPublicationLock(ROOT, () => {
      if (JSON.stringify(loadPromptsCache().events) !== JSON.stringify(cache.events)) throw new Error("Prompt capture changed while scanning. Refresh again.");
      writeJson(PROMPTS_CACHE_PATH, { schemaVersion: 1, updatedAt: changed && !recoveryOnly ? new Date().toISOString() : cache.updatedAt,
      commitCacheUpdatedAt: commitCache.updatedAt, minimumTimestampMs,
      ...(expectedMaxProp !== undefined ? { maximumTimestampMs: expectedMaxProp } : {}),
      watermarks: nextWatermarks, events, sources });
    });
  }
  const admittedSessions = [...admitted].sort();
  const nextLocal = { schemaVersion: 2, watermarks: localWatermarks, admissions, admittedSessions };
  if (JSON.stringify(localWatermarks) !== JSON.stringify(localCache.watermarks) || JSON.stringify(admissions) !== JSON.stringify(localCache.admissions ?? {}) ||
      JSON.stringify(admittedSessions) !== JSON.stringify(localCache.admittedSessions ?? [])) privateJson(LOCAL_TRANSCRIPTS_CACHE_PATH, nextLocal);
  console.log(`Prompt cache ready: ${events.length} scoped parent prompts (${scanned} transcripts scanned, ${skippedCached} unchanged cache hits).`);
  console.log(sources.map(source => `${source.provider}: ${source.promptCount} prompts / ${source.sessionCount} sessions (${source.status})`).join("; "));
}

function loadPullRequestsCache() {
  return existsSync(PULL_REQUESTS_CACHE_PATH)
    ? readJson(PULL_REQUESTS_CACHE_PATH)
    : { schemaVersion: 1, updatedAt: new Date().toISOString(), pullRequests: [] };
}

function cmdSyncPulls() {
  const { repos } = readJson(REPOS_PATH);
  const { commits } = loadCache();
  const cache = loadPullRequestsCache();
  const existing = mergeBuildlogPullRequests(cache.pullRequests, [], commits);
  const known = new Set(existing.map((pr) => `${pr.repo}#${pr.number}`));
  const missing = new Map();
  for (const commit of commits) {
    if (!commit.prNumber) continue;
    const repo = repos.find((r) => r.id === commit.repo);
    const key = `${commit.repo}#${commit.prNumber}`;
    if (repo && !known.has(key)) missing.set(key, { repo, number: commit.prNumber });
  }
  const requests = [...missing.values()];
  const incoming = [];
  for (let offset = 0; offset < requests.length; offset += 25) {
    const batch = requests.slice(offset, offset + 25);
    const selections = batch.map(({ repo, number }, i) => {
      const [owner, name] = repo.github.split("/");
      if (!owner || !name || !/^[\w.-]+\/[\w.-]+$/.test(repo.github)) throw new Error("Invalid buildlog repository slug.");
      return `r${i}:repository(owner:${JSON.stringify(owner)},name:${JSON.stringify(name)}){pullRequest(number:${number}){number url createdAt mergedAt mergeCommit{oid} additions deletions changedFiles}}`;
    });
    const response = JSON.parse(execFileSync("gh", ["api", "graphql", "-f", `query=query{${selections.join(" ")}}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
    if (response.errors?.length || !response.data) throw new Error("GitHub did not return a complete pull-request metadata batch.");
    batch.forEach(({ repo }, i) => {
      const pr = response.data[`r${i}`]?.pullRequest;
      if (!pr?.mergedAt || !pr.mergeCommit?.oid) return;
      incoming.push({
        repo: repo.id,
        number: pr.number,
        url: pr.url,
        createdAt: pr.createdAt,
        mergedAt: pr.mergedAt,
        mergeCommitSha: pr.mergeCommit.oid,
        insertions: pr.additions,
        deletions: pr.deletions,
        filesChanged: pr.changedFiles,
      });
    });
    console.log(`  [metadata] ${Math.min(offset + batch.length, requests.length)}/${requests.length} uncached PRs queried`);
  }
  const pullRequests = mergeBuildlogPullRequests(existing, incoming, commits);
  if (JSON.stringify(pullRequests) !== JSON.stringify(cache.pullRequests) || !existsSync(PULL_REQUESTS_CACHE_PATH)) {
    writeJson(PULL_REQUESTS_CACHE_PATH, { schemaVersion: 1, updatedAt: new Date().toISOString(), pullRequests });
  }
  console.log(`Merge cache ready: ${pullRequests.length} exact-commit GitHub receipts (${pullRequests.length - existing.length} new, ${existing.length} immutable cache hits).`);
}

function loadCiExamples() {
  const path = resolve(BUILDLOG_DIR, "ci-examples.json");
  if (!existsSync(path)) return [];
  const ledger = readJson(path);
  if (ledger.schemaVersion !== 1 || !Array.isArray(ledger.examples)) throw new Error("Invalid CI example ledger.");
  return ledger.examples;
}

function loadReviewedPrompts() {
  const cache = loadPromptsCache(), events = withTrailAdmissions(ROOT, cache.events);
  return { ...cache, events, sources: events === cache.events ? cache.sources : summarizeBuildlogProviders(events) };
}

async function tokenUsageFor(events) {
  if (!existsSync(resolve(BUILDLOG_DIR, "tokens.cache.json"))) return [[], []];
  return (await import("./buildlog-tokens.mjs")).loadBuildlogTokenUsage(ROOT, events);
}

async function cmdBuild() {
  const { repos } = readJson(REPOS_PATH);
  const cache = loadCache();
  const promptsCache = loadReviewedPrompts();
  const chaptersFile = readJson(CHAPTERS_PATH);

  const { dataset, errors, unsummarized } = compileBuildlogDataset(
    repos,
    cache.commits,
    chaptersFile,
    30,
    promptsCache.events,
    loadPullRequestsCache().pullRequests,
    promptsCache.sources ?? [],
    ...await tokenUsageFor(promptsCache.events),
    loadCiExamples(),
    loadBuildlogTrail(ROOT, promptsCache.events),
  );

  if (errors.length > 0) {
    console.error(`buildlog:build FAILED (${errors.length} error${errors.length === 1 ? "" : "s"}):`);
    for (const err of errors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  const jsonPayload = `${JSON.stringify(dataset, null, 2)}\n`;
  const mdPayload = renderBuildlogMarkdown(dataset, "https://vapor.town");

  mkdirSync(dirname(WEB_DATA_OUT), { recursive: true });
  mkdirSync(dirname(PUBLIC_JSON_OUT), { recursive: true });
  writeFileSync(WEB_DATA_OUT, jsonPayload, "utf8");
  writeFileSync(PUBLIC_JSON_OUT, jsonPayload, "utf8");
  writeFileSync(PUBLIC_MD_OUT, mdPayload, "utf8");

  console.log(
    `buildlog:build OK — ${dataset.stats.totalChapters} chapters, ${dataset.stats.coveredCommits}/${dataset.stats.totalCommits} commits covered across ${dataset.stats.totalRepos} repos (${unsummarized.length} unsummarized).`,
  );
}

async function cmdCheck() {
  const { repos } = readJson(REPOS_PATH);
  const cache = loadCache();
  const promptsCache = loadReviewedPrompts();
  const chaptersFile = readJson(CHAPTERS_PATH);
  const { dataset, errors, unsummarized } = compileBuildlogDataset(
    repos,
    cache.commits,
    chaptersFile,
    30,
    promptsCache.events,
    loadPullRequestsCache().pullRequests,
    promptsCache.sources ?? [],
    ...await tokenUsageFor(promptsCache.events),
    loadCiExamples(),
    loadBuildlogTrail(ROOT, promptsCache.events),
  );

  const checkErrors = [...errors];
  if (unsummarized.length > 0) {
    checkErrors.push(
      `${unsummarized.length} cached commit(s) are not yet assigned to a chapter in buildlog/chapters.json.`,
    );
  }

  const expectedJson = `${JSON.stringify(dataset, null, 2)}\n`;
  const expectedMd = renderBuildlogMarkdown(dataset, "https://vapor.town");

  for (const [label, filePath, expected] of [
    ["apps/web/src/data/buildlog.generated.json", WEB_DATA_OUT, expectedJson],
    ["apps/web/public/buildlog.json", PUBLIC_JSON_OUT, expectedJson],
    ["apps/web/public/buildlog.md", PUBLIC_MD_OUT, expectedMd],
  ]) {
    if (!existsSync(filePath)) {
      checkErrors.push(`Missing generated artifact ${label} (run npm run buildlog:build).`);
    } else if (readFileSync(filePath, "utf8") !== expected) {
      checkErrors.push(`Stale generated artifact ${label} (run npm run buildlog:build).`);
    }
  }

  if (checkErrors.length > 0) {
    console.error(`buildlog:check FAILED (${checkErrors.length} issue${checkErrors.length === 1 ? "" : "s"}):`);
    for (const err of checkErrors) {
      console.error(`  - ${err}`);
    }
    process.exit(1);
  }

  console.log(
    `buildlog:check OK (${dataset.stats.totalChapters} chapters, ${dataset.stats.totalCommits} commits, 100% coverage, artifacts fresh).`,
  );
}

const [, , command = "status", ...rest] = process.argv;
switch (command) {
  case "sync": {
    const trail = optionValue(rest, "--trail-bin") ?? "trail";
    // Incremental indexing and publication are local. CI verifies the resulting static capture.
    execFileSync(trail, ["sync"], { stdio: "inherit" });
    syncBuildlogTrail(ROOT, () => loadReviewedPrompts().events, trail, optionValue(rest, "--replace-sha256"));
    cmdSync(rest);
    break;
  }
  case "sync-commits":
    cmdSync(rest);
    break;
  case "sync-prompts":
    cmdSyncPrompts(rest);
    break;
  case "sync-pulls":
    cmdSyncPulls();
    break;
  case "admit-trail":
    admitBuildlogTrail(ROOT, optionValue(rest, "--repo"), rest.flatMap((value, index) => value === "--exchange" ? [rest[index + 1]] : []), optionValue(rest, "--trail-bin"));
    break;
  case "sync-trail":
    syncBuildlogTrail(ROOT, () => loadReviewedPrompts().events, optionValue(rest, "--trail-bin"), optionValue(rest, "--replace-sha256"));
    break;
  case "sync-tokens":
    (await import("./buildlog-tokens.mjs")).syncBuildlogTokens(ROOT, rest);
    break;
  case "status":
    cmdStatus();
    break;
  case "build":
    await cmdBuild();
    break;
  case "check":
    await cmdCheck();
    break;
  default:
    console.error(`Unknown command "${command}". Expected: sync | sync-commits | sync-prompts | sync-pulls | sync-tokens | admit-trail | sync-trail | status | build | check`);
    process.exit(1);
}
