import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function collectFiles(dir: string, exts: readonly string[]): string[] {
  const out: string[] = [];
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      out.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

describe("Vapor editorial & copy hygiene", () => {
  it("keeps synced WRITING.md and STYLE.md guides at repository root", () => {
    for (const file of ["WRITING.md", "STYLE.md"]) {
      const full = path.join(ROOT, file);
      assert.ok(existsSync(full), `${file} must exist at repository root`);
      const text = readFileSync(full, "utf8");
      assert.match(
        text,
        new RegExp(`<!-- synced from vaportown/\\.github ${file} sha256:[0-9a-f]{64} -->`),
        `${file} must carry its canonical vaportown/.github SHA-256 sync header`,
      );
    }
  });

  it("bans legacy hraness URLs, AI-slop vocabulary, cyber-slashes, and internal leaks in public surfaces", () => {
    const targets = [
      path.join(ROOT, "README.md"),
      path.join(ROOT, "apps/web/src/data/product.ts"),
      path.join(ROOT, "apps/web/src/data/docs.ts"),
      path.join(ROOT, "apps/web/src/data/doc-nav.ts"),
      ...collectFiles(path.join(ROOT, "apps/web/src/routes"), [".ts", ".tsx"]),
      ...collectFiles(path.join(ROOT, "apps/web/src/data/blog"), [".ts", ".tsx"]),
      ...collectFiles(path.join(ROOT, "apps/web/src/components/blog"), [".ts", ".tsx"]),
    ];

    const slopRe =
      /\b(delve|delves|delving|tapestry|testament|seamlessly|supercharge|supercharging|game-changer|cutting-edge|battle-tested)\b/i;
    const legacyOrgRe = /https?:\/\/(?:raw\.)?github(?:usercontent)?\.com\/hraness\//i;
    const internalLeakRe = /\b(oh board|OH daily meter|AUTH SANDBOX \(PLACEHOLDER\)|VaporTown(?![./]Auth))\b/;
    const cyberSlashRe = /["'`]\d{2}\s*\/\/\s*[A-Z]/;

    const violations: string[] = [];
    for (const file of targets) {
      const rel = path.relative(ROOT, file);
      const text = readFileSync(file, "utf8");
      const mSlop = slopRe.exec(text);
      if (mSlop) violations.push(`${rel}: banned AI-slop word "${mSlop[0]}"`);
      if (legacyOrgRe.test(text)) violations.push(`${rel}: stale hraness GitHub URL`);
      const mLeak = internalLeakRe.exec(text);
      if (mLeak) violations.push(`${rel}: internal leak or non-canonical brand "${mLeak[0]}"`);
      if (cyberSlashRe.test(text)) violations.push(`${rel}: legacy "01 //" cyber-slash eyebrow`);
    }
    assert.deepEqual(violations, []);
  });

  it("bans authored prose em dashes (U+2014) in README, docs, and blog essays", () => {
    const strictTargets = [
      path.join(ROOT, "README.md"),
      path.join(ROOT, "apps/web/src/data/product.ts"),
      path.join(ROOT, "apps/web/src/data/docs.ts"),
      path.join(ROOT, "apps/web/src/data/doc-nav.ts"),
      ...collectFiles(path.join(ROOT, "apps/web/src/data/blog"), [".ts", ".tsx"]),
      ...collectFiles(path.join(ROOT, "apps/web/src/components/blog"), [".ts", ".tsx"]),
    ];

    const emDashViolations: string[] = [];
    for (const file of strictTargets) {
      const rel = path.relative(ROOT, file);
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, idx) => {
        if (!line.includes("\u2014")) return;
        // Allow standalone empty-cell marker "—" in table arrays.
        const stripped = line.replace(/"\u2014"|'\u2014'|\|\s*\u2014\s*\|/g, "");
        if (stripped.includes("\u2014")) {
          emDashViolations.push(`${rel}:${idx + 1}: ${line.trim().slice(0, 100)}`);
        }
      });
    }
    assert.deepEqual(emDashViolations, []);
  });
});
