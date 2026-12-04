#!/usr/bin/env node
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");
const specPath = resolve(repoRoot, "specs/tla/AuthProtocol.tla");
const cfgPath = resolve(repoRoot, "specs/tla/AuthProtocol.cfg");

function findTlaJar() {
  const candidates = [
    process.env.TLA2TOOLS_JAR,
    "/tmp/tla2tools.jar",
    resolve(repoRoot, "specs/tla/tla2tools.jar"),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

const jarPath = findTlaJar();
if (!jarPath) {
  console.error("[tla] tla2tools.jar not found.");
  console.error("[tla] Checked: $TLA2TOOLS_JAR, /tmp/tla2tools.jar, specs/tla/tla2tools.jar");
  console.error("[tla] Install hint:");
  console.error(
    "  curl -fsSL https://github.com/tlaplus/tlaplus/releases/latest/download/tla2tools.jar -o /tmp/tla2tools.jar",
  );
  console.error("  # or set TLA2TOOLS_JAR=/path/to/tla2tools.jar");
  process.exit(2);
}

const javaCheck = spawnSync("java", ["-version"], { encoding: "utf8" });
if (javaCheck.error || javaCheck.status !== 0) {
  console.error("[tla] Java runtime not found on PATH.");
  console.error("[tla] Install a JDK (e.g. `brew install openjdk`) and ensure `java` is on PATH.");
  process.exit(2);
}

const args = [
  "-XX:+UseParallelGC",
  "-cp",
  jarPath,
  "tlc2.TLC",
  "-workers",
  "auto",
  "-config",
  cfgPath,
  specPath,
];

console.log(`[tla] Running TLC on specs/tla/AuthProtocol.tla using ${jarPath}`);
const result = spawnSync("java", args, {
  cwd: repoRoot,
  encoding: "utf8",
});

const combined = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);

const statesMatch = combined.match(/(\d+)\s+states generated,\s+(\d+)\s+distinct states found/);
const finishedOk =
  result.status === 0 && /Model checking completed\. No error has been found\./.test(combined);

console.log("\n--- TLA+ TLC Summary ---");
console.log(`Spec:   specs/tla/AuthProtocol.tla`);
console.log(`Config: specs/tla/AuthProtocol.cfg`);
if (statesMatch) {
  console.log(`States: ${statesMatch[1]} generated, ${statesMatch[2]} distinct`);
}
if (finishedOk) {
  console.log("Result: PASS (all invariants held)");
  process.exit(0);
} else {
  console.error(`Result: FAIL (exit code ${result.status ?? 1})`);
  process.exit(result.status && result.status !== 0 ? result.status : 1);
}
