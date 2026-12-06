import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

/** Exercise the real CLI modules against an isolated fixture's own capture. */
export function copyBuildlogCli(root: string, fixture: string) {
  const domain = "packages/domain/src";
  const modules = readdirSync(join(root, domain)).filter(name => /^buildlog(?:-[a-z-]+)?\.ts$/.test(name));
  const files = ["scripts/buildlog.mjs", "scripts/buildlog-tokens.mjs", "scripts/buildlog-trail.mjs", ...modules.map(name => join(domain, name))];
  for (const file of files) {
    const target = join(fixture, file);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(root, file), target);
  }
}
