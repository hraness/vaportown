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
  mergePromptCache,
  renderBuildlogMarkdown,
} from "../packages/domain/src/buildlog.ts";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const BUILDLOG_DIR = resolve(ROOT, "buildlog");
const REPOS_PATH = resolve(BUILDLOG_DIR, "repos.json");
const CACHE_PATH = resolve(BUILDLOG_DIR, "commits.cache.json");
const PROMPTS_CACHE_PATH = resolve(BUILDLOG_DIR, "prompts.cache.json");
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

const VAPOR_SESSION_RE =
  /vapor|vaportown|vapor-mac|vapor-browser|vapor-diagrams|superlogical|euler spiral|clothoid|rex dispatch/i;
const EXCLUDED_PROMPT_RE =
  /ohputer\.com|dawn website|dawn posthog|ra project from hraness|delete all the blog posts/i;

function cmdSyncPrompts(args) {
  const brainIdx = args.indexOf("--brain-dir");
  const brainDir =
    brainIdx >= 0 && args[brainIdx + 1]
      ? resolve(args[brainIdx + 1])
      : process.env.AGY_BRAIN_DIR
        ? resolve(process.env.AGY_BRAIN_DIR)
        : resolve(homedir(), ".gemini/antigravity-cli/brain");

  if (!existsSync(brainDir)) {
    console.error(`Brain directory not found: ${brainDir}`);
    process.exit(1);
  }

  const cache = loadPromptsCache();
  const nextWatermarks = { ...cache.watermarks };
  const incoming = [];
  const nowIso = new Date().toISOString();

  let scanned = 0;
  let skippedCached = 0;

  for (const id of readdirSync(brainDir)) {
    const tpath = resolve(brainDir, id, ".system_generated/logs/transcript.jsonl");
    if (!existsSync(tpath)) continue;
    const stat = statSync(tpath);
    const sessionKey = id.slice(0, 6);
    const prevWm = cache.watermarks[sessionKey];

    if (prevWm && prevWm.mtimeMs === stat.mtimeMs) {
      skippedCached += 1;
      continue;
    }

    scanned += 1;
    const raw = readFileSync(tpath, "utf8");
    if (!VAPOR_SESSION_RE.test(raw)) {
      nextWatermarks[sessionKey] = {
        mtimeMs: stat.mtimeMs,
        lastTimestampMs: prevWm?.lastTimestampMs ?? 0,
        promptCount: 0,
      };
      continue;
    }

    const lines = raw.split("\n").filter(Boolean);
    let isSubagent = false;
    const sessEvents = [];

    for (const line of lines) {
      let obj;
      try {
        obj = JSON.parse(line);
      } catch {
        continue;
      }
      if (
        obj.type === "USER_INPUT" ||
        obj.type === "user_input" ||
        obj.source === "USER" ||
        obj.source === "user"
      ) {
        const text =
          typeof obj.content === "string"
            ? obj.content
            : obj.content?.text || obj.content?.user_response || "";
        const m = text.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/);
        const clean = (m ? m[1] : text).trim();
        if (
          !clean ||
          clean.startsWith("[Message]") ||
          clean.startsWith("PR watch:") ||
          clean.startsWith("<SYSTEM")
        ) {
          continue;
        }
        if (clean.includes("You are a subagent")) {
          isSubagent = true;
          continue;
        }
        if (EXCLUDED_PROMPT_RE.test(clean)) continue;

        const tm = text.match(/The current local time is:\s*([0-9T:+-]+)/);
        const localTs = tm?.[1] ?? obj.created_at;
        const tsMs = Date.parse(localTs);
        if (!Number.isFinite(tsMs) || tsMs < Date.parse("2026-12-04T11:50:00-04:00")) {
          continue;
        }
        const words = clean.split(/\s+/).filter(Boolean).length;
        sessEvents.push({
          id: `${sessionKey}:${tsMs}`,
          sessionKey,
          timestamp: localTs,
          timestampMs: tsMs,
          words,
          chars: clean.length,
        });
      }
    }

    if (!isSubagent && sessEvents.length > 0) {
      incoming.push(...sessEvents);
      nextWatermarks[sessionKey] = {
        mtimeMs: stat.mtimeMs,
        lastTimestampMs: sessEvents[sessEvents.length - 1].timestampMs,
        promptCount: sessEvents.length,
      };
    } else {
      nextWatermarks[sessionKey] = {
        mtimeMs: stat.mtimeMs,
        lastTimestampMs: prevWm?.lastTimestampMs ?? 0,
        promptCount: 0,
      };
    }
  }

  const merged = mergePromptCache(cache.events, incoming);
  const added = merged.length - cache.events.length;
  const nextCache = {
    schemaVersion: 1,
    updatedAt: added > 0 ? nowIso : cache.updatedAt,
    watermarks: nextWatermarks,
    events: merged,
  };

  if (added > 0 || scanned > 0 || !existsSync(PROMPTS_CACHE_PATH)) {
    writeJson(PROMPTS_CACHE_PATH, nextCache);
  }

  console.log(
    `Prompt cache ready: ${merged.length} Vapor prompt events (+${added} new, ${scanned} transcripts scanned, ${skippedCached} unchanged cache hits).`,
  );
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
    console.error(`Unknown command "${command}". Expected: sync | status | build | check`);
    process.exit(1);
}
