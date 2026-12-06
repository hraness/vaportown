import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildlogEventsDigest } from "./buildlog-tokens.mjs";
import { isBuildlogTrailCapture } from "../packages/domain/src/buildlog-trail.ts";

const fileName = "trail.cache.json";
function checked(raw, events) {
  const capture = JSON.parse(raw);
  if (!isBuildlogTrailCapture(capture, events, buildlogEventsDigest(events))) {
    throw new Error("Trail export failed its public field, coverage, or scope checks. Run buildlog:sync-trail for these exact turns.");
  }
  return capture;
}

export function loadBuildlogTrail(root, events) {
  const path = join(root, "buildlog", fileName);
  return existsSync(path) ? checked(readFileSync(path, "utf8"), events) : undefined;
}

const require = createRequire(import.meta.url);
export function withTrailPublicationLock(root, publish) {
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(join(root, "buildlog", ".trail-local.sqlite"));
  try {
    db.exec("PRAGMA busy_timeout=15000; BEGIN IMMEDIATE");
    const result = publish();
    db.exec("COMMIT");
    return result;
  } finally {
    db.close();
  }
}

export function syncBuildlogTrail(root, readEvents, command = "trail", replaceSha) {
  const events = readEvents();
  const temp = mkdtempSync(join(tmpdir(), "vapor-buildlog-trail-"));
  const destination = join(root, "buildlog", fileName);
  const staging = mkdtempSync(join(root, "buildlog", ".trail-"));
  try {
    const scope = join(temp, "scope.json"), output = join(temp, "export.json");
    writeFileSync(scope, JSON.stringify({
      schema: "vapor-trail.buildlog.scope.v1", eventsSha256: buildlogEventsDigest(events),
      events: events.map(event => ({
        id: event.id, provider: event.provider ?? "antigravity", sessionKey: event.sessionKey,
        startMs: event.timestampMs, endMs: event.observedEndMs ?? event.timestampMs,
      })),
    }), { mode: 0o600 });
    execFileSync(command, ["export", "--format", "buildlog", "--scope", scope, "--output", output], { stdio: ["ignore", "ignore", "inherit"] });
    const capture = checked(readFileSync(output, "utf8"), events);
    if (events.length && !capture.receipts.length) throw new Error("Trail has no matching exchanges. Sync the local index before publishing.");
    withTrailPublicationLock(root, () => {
      if (capture.eventsSha256 !== buildlogEventsDigest(readEvents())) throw new Error("The reviewed scope changed during export. Refresh again.");
      const previous = existsSync(destination) ? readFileSync(destination, "utf8") : undefined;
      if (replaceSha !== undefined && (previous === undefined || createHash("sha256").update(previous).digest("hex") !== replaceSha)) {
        throw new Error("Existing Trail ledger differs from the reviewed --replace-sha256.");
      }
      if (previous && !replaceSha) {
        const prior = JSON.parse(previous), byId = new Map(capture.receipts.map(row => [row.promptId, row]));
        const admitted = new Set(events.map(event => event.id));
        for (const row of prior.receipts ?? []) {
          if (!admitted.has(row.promptId)) continue;
          const next = byId.get(row.promptId);
          if (!next || next.calls < row.calls || next.pricedCalls < row.pricedCalls || next.timedTools < row.timedTools) {
            throw new Error("Trail has incomplete coverage for a previously published turn. See the corrective refresh in buildlog/EDITORIAL.md.");
          }
        }
      }
      const bytes = JSON.stringify(capture, null, 2) + "\n";
      if (previous !== bytes) {
        const path = join(staging, fileName);
        writeFileSync(path, bytes, { mode: 0o600 });
        chmodSync(path, 0o644); renameSync(path, destination);
      }
    });
    console.log(`Trail matched ${capture.receipts.length}/${events.length} admitted turns.`);
    return capture;
  } finally {
    rmSync(temp, { recursive: true, force: true });
    rmSync(staging, { recursive: true, force: true });
  }
}

const admissionsName = "trail-admissions.json";
const unsigned = value => Number.isSafeInteger(value) && value >= 0;
function admissionRows(raw) {
  const doc = JSON.parse(raw);
  if (Object.keys(doc).sort().join(",") !== "events,schema" || doc.schema !== "vapor-trail.buildlog.admitted.v1" || !Array.isArray(doc.events)) {
    throw new Error("Invalid Trail publication admissions.");
  }
  return doc.events.map(row => {
    const validSession = { codex: /^codex:[a-f0-9]{24}$/, claude: /^claude:[a-f0-9]{24}$/, antigravity: /^[a-f0-9]{6}$/ };
    if (Object.keys(row).sort().join(",") !== "chars,endMs,id,provider,sessionKey,startMs,toolCalls,words" ||
        !Object.hasOwn(validSession, row.provider) || typeof row.sessionKey !== "string" || !validSession[row.provider].test(row.sessionKey) ||
        row.id !== `${row.sessionKey}:${row.startMs}` || ![row.startMs, row.endMs, row.words, row.chars, row.toolCalls].every(unsigned) ||
        row.endMs < row.startMs || row.endMs > 8.64e15 || row.words < 1 || row.chars < row.words) {
      throw new Error("A Trail admission has unexpected fields or invalid measurements.");
    }
    return row;
  });
}

export function withTrailAdmissions(root, events) {
  const path = join(root, "buildlog", admissionsName);
  if (!existsSync(path)) return events;
  const occupied = new Set(events.map(event => event.sessionKey + ":" + event.timestampMs));
  const result = [...events];
  for (const row of admissionRows(readFileSync(path, "utf8"))) {
    if (occupied.has(row.id)) continue;
    occupied.add(row.id);
    result.push({ id: row.id, provider: row.provider, sessionKey: row.sessionKey, timestamp: new Date(row.startMs).toISOString(),
      timestampMs: row.startMs, observedEndMs: row.endMs, turnDurationSec: (row.endMs - row.startMs) / 1000,
      words: row.words, chars: row.chars, toolCalls: row.toolCalls });
  }
  return result.sort((a, b) => a.timestampMs - b.timestampMs || a.id.localeCompare(b.id));
}

export function admitBuildlogTrail(root, project, ids, command = "trail") {
  if (!project || !JSON.parse(readFileSync(join(root, "buildlog/repos.json"), "utf8")).repos.some(repo => repo.id === project)) {
    throw new Error("Choose a published buildlog repository ID with --repo.");
  }
  if (!ids.length || ids.some(id => !/^e_[a-f0-9]{24}$/.test(id))) throw new Error("Select reviewed Trail exchange IDs with --exchange.");
  const temp = mkdtempSync(join(tmpdir(), "vapor-buildlog-admit-")), directory = join(root, "buildlog");
  const staging = mkdtempSync(join(directory, ".admissions-"));
  try {
    const scope = join(temp, "scope.json"), output = join(temp, "output.json");
    writeFileSync(scope, JSON.stringify({ schema: "vapor-trail.buildlog.admission.v1", project, exchangeIds: ids }), { mode: 0o600 });
    execFileSync(command, ["export", "--format", "buildlog", "--scope", scope, "--output", output], { stdio: ["ignore", "ignore", "inherit"] });
    const rows = admissionRows(readFileSync(output, "utf8")), destination = join(directory, admissionsName);
    if (rows.length !== ids.length || new Set(rows.map(row => row.id)).size !== rows.length) throw new Error("Incomplete Trail admissions.");
    withTrailPublicationLock(root, () => {
      const existing = existsSync(destination) ? admissionRows(readFileSync(destination, "utf8")) : [];
      const merged = new Map(existing.map(row => [row.id, row]));
      for (const row of rows) {
        const prior = merged.get(row.id);
        if (prior && Object.keys(prior).some(key => prior[key] !== row[key])) throw new Error("Reviewed Trail turn differs from its previous admission.");
        merged.set(row.id, row);
      }
      const events = [...merged.values()].sort((a, b) => a.startMs - b.startMs || a.id.localeCompare(b.id));
      const bytes = JSON.stringify({ schema: "vapor-trail.buildlog.admitted.v1", events }, null, 2) + "\n";
      const working = join(staging, admissionsName);
      writeFileSync(working, bytes, { mode: 0o644 }); renameSync(working, destination);
      console.log(`Reviewed ${ids.length} completed exchanges for ${project}; ${events.length} Trail admissions.`);
    });
  } finally {
    rmSync(temp, { recursive: true, force: true }); rmSync(staging, { recursive: true, force: true });
  }
}
