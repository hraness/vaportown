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

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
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

  const mergedCommits = mergeCommitCache(cache.commits, incoming);
  const nextCache = {
    schemaVersion: 1,
    updatedAt: totalAdded > 0 ? nowIso : cache.updatedAt,
    watermarks: nextWatermarks,
    commits: mergedCommits,
  };

  if (totalAdded > 0 || !existsSync(CACHE_PATH)) {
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

function cmdSyncPrompts(args) {
  const brainIdx = args.indexOf("--brain-dir");
  const brainDir = resolve(
    brainIdx >= 0 && args[brainIdx + 1]
      ? args[brainIdx + 1]
      : process.env.AGY_BRAIN_DIR ?? resolve(homedir(), ".gemini/antigravity-cli/brain"),
  );
  if (!existsSync(brainDir)) throw new Error("The configured transcript directory is unavailable.");

  const cache = loadPromptsCache();
  const { repos } = readJson(REPOS_PATH);
  const commitCache = loadCache();
  const { commits } = commitCache;
  const commitCacheChanged = cache.commitCacheUpdatedAt !== commitCache.updatedAt;
  // Previously published sessions are admitted for this migration. New sessions
  // must begin with an explicit Vapor-scoped owner request, not a tool mention.
  const admitted = new Set(cache.events.map((event) => event.sessionKey));
  const localCache = existsSync(LOCAL_TRANSCRIPTS_CACHE_PATH)
    ? readJson(LOCAL_TRANSCRIPTS_CACHE_PATH)
    : { watermarks: {} };
  const nextWatermarks = {};
  const localWatermarks = { ...localCache.watermarks };
  // Migrate rejected-session fingerprints out of the public cache without
  // rereading their bodies or exposing unrelated session activity in Git.
  for (const [key, watermark] of Object.entries(cache.watermarks)) {
    if (admitted.has(key)) {
      nextWatermarks[key] = watermark;
      delete localWatermarks[key];
    } else {
      localWatermarks[key] = {
        mtimeMs: watermark.mtimeMs,
        parserVersion: watermark.parserVersion,
      };
    }
  }
  const eventsBySession = new Map();
  for (const event of cache.events) {
    const events = eventsBySession.get(event.sessionKey) ?? [];
    events.push(event);
    eventsBySession.set(event.sessionKey, events);
  }
  let scanned = 0, skippedCached = 0;
  const seenKeys = new Set();
  for (const id of readdirSync(brainDir).sort()) {
    const tpath = resolve(brainDir, id, ".system_generated/logs/transcript.jsonl");
    if (!existsSync(tpath)) continue;
    const stat = statSync(tpath);
    const sessionKey = id.slice(0, 6);
    if (seenKeys.has(sessionKey)) throw new Error("Transcript session-key collision; extend the anonymous key before syncing.");
    seenKeys.add(sessionKey);
    const previous = nextWatermarks[sessionKey] ?? localWatermarks[sessionKey];
    if (previous?.mtimeMs === stat.mtimeMs && previous?.parserVersion === BUILDLOG_TRANSCRIPT_PARSER_VERSION &&
      (!admitted.has(sessionKey) || !commitCacheChanged)) {
      skippedCached += 1;
      continue;
    }
    scanned += 1;
    const raw = readFileSync(tpath, "utf8");
    const events = admitted.has(sessionKey) || hasVaporBuildlogFirstRequest(raw)
      ? parseBuildlogTranscript(raw, sessionKey, repos, commits, Date.parse("2026-12-04T11:50:00-04:00"))
      : [];
    // Replace a changed session's projection so enriched durations/references
    // and scope corrections are not discarded by an append-only event merge.
    eventsBySession.set(sessionKey, events);
    if (events.length > 0) {
      nextWatermarks[sessionKey] = {
        mtimeMs: stat.mtimeMs,
        parserVersion: BUILDLOG_TRANSCRIPT_PARSER_VERSION,
        lastTimestampMs: events.at(-1).timestampMs,
        promptCount: events.length,
      };
      delete localWatermarks[sessionKey];
    } else {
      delete nextWatermarks[sessionKey];
      localWatermarks[sessionKey] = {
        mtimeMs: stat.mtimeMs,
        parserVersion: BUILDLOG_TRANSCRIPT_PARSER_VERSION,
      };
    }
  }
  const events = [...eventsBySession.values()].flat().sort((a, b) => a.timestampMs - b.timestampMs || a.id.localeCompare(b.id));
  const changed = JSON.stringify(events) !== JSON.stringify(cache.events);
  const watermarksChanged = JSON.stringify(nextWatermarks) !== JSON.stringify(cache.watermarks);
  if (changed || watermarksChanged || commitCacheChanged || !existsSync(PROMPTS_CACHE_PATH)) {
    writeJson(PROMPTS_CACHE_PATH, {
      schemaVersion: 1,
      updatedAt: changed ? new Date().toISOString() : cache.updatedAt,
      commitCacheUpdatedAt: commitCache.updatedAt,
      watermarks: nextWatermarks,
      events,
    });
  }
  if (JSON.stringify(localWatermarks) !== JSON.stringify(localCache.watermarks)) {
    mkdirSync(BUILDLOG_DIR, { recursive: true });
    writeFileSync(LOCAL_TRANSCRIPTS_CACHE_PATH,
      `${JSON.stringify({ schemaVersion: 1, watermarks: localWatermarks }, null, 2)}\n`,
      { encoding: "utf8", mode: 0o600 });
  }
  console.log(`Prompt cache ready: ${events.length} scoped parent prompts (${scanned} transcripts scanned, ${skippedCached} unchanged cache hits).`);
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

function cmdBuild() {
  const { repos } = readJson(REPOS_PATH);
  const cache = loadCache();
  const promptsCache = loadPromptsCache();
  const chaptersFile = readJson(CHAPTERS_PATH);

  const { dataset, errors, unsummarized } = compileBuildlogDataset(
    repos,
    cache.commits,
    chaptersFile,
    30,
    promptsCache.events,
    loadPullRequestsCache().pullRequests,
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

function cmdCheck() {
  const { repos } = readJson(REPOS_PATH);
  const cache = loadCache();
  const promptsCache = loadPromptsCache();
  const chaptersFile = readJson(CHAPTERS_PATH);
  const { dataset, errors, unsummarized } = compileBuildlogDataset(
    repos,
    cache.commits,
    chaptersFile,
    30,
    promptsCache.events,
    loadPullRequestsCache().pullRequests,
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
  case "sync":
    cmdSync(rest);
    break;
  case "sync-prompts":
    cmdSyncPrompts(rest);
    break;
  case "sync-pulls":
    cmdSyncPulls();
    break;
  case "status":
    cmdStatus();
    break;
  case "build":
    cmdBuild();
    break;
  case "check":
    cmdCheck();
    break;
  default:
    console.error(`Unknown command "${command}". Expected: sync | sync-prompts | sync-pulls | status | build | check`);
    process.exit(1);
}
