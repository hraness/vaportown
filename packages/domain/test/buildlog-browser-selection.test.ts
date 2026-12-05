import assert from "node:assert/strict";
import { mkdtemp, mkdir, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, it, type TestContext } from "node:test";

const require = createRequire(import.meta.url);
const { resolvePinnedBrowserPath, pinnedChromiumLaunchOptions } = require("../../../scripts/buildlog-browser.cjs") as {
  resolvePinnedBrowserPath: (candidate: string, revisions: readonly string[]) => Promise<string>;
  pinnedChromiumLaunchOptions: () => { ignoreDefaultArgs: string[]; args: string[] };
};

async function fixture(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "buildlog-browser-selection-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return {
    directory,
    async file(relative: string) {
      const file = join(directory, relative);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, "test executable identity");
      return file;
    },
  };
}

describe("buildlog browser selection", () => {
  it("merges the pinned browser's disabled features and mutes owned launches", () => {
    const options = pinnedChromiumLaunchOptions();
    assert.equal(options.ignoreDefaultArgs.length, 1);
    assert.ok(options.ignoreDefaultArgs[0]?.startsWith("--disable-features="));
    const disabled = options.args.filter(arg => arg.startsWith("--disable-features="));
    assert.equal(disabled.length, 1);
    const merged = new Set(disabled[0]?.slice("--disable-features=".length).split(","));
    const original = options.ignoreDefaultArgs[0]?.slice("--disable-features=".length).split(",") ?? [];
    for (const feature of [...original, "PaintHolding", "MacAppCodeSignClone"]) assert.ok(merged.has(feature));
    assert.ok(options.args.includes("--mute-audio"));
  });

  it("accepts the provisioned Playwright revision and returns its resolved executable", async t => {
    const files = await fixture(t);
    const executable = await files.file("chromium-1255/chrome-mac-arm64/chrome");
    assert.equal(await resolvePinnedBrowserPath(executable, ["1255"]), await realpath(executable));
  });

  it("rejects a different Playwright revision", async t => {
    const files = await fixture(t);
    const executable = await files.file("chromium-1240/chrome-mac-arm64/chrome");
    await assert.rejects(resolvePinnedBrowserPath(executable, ["1255"]), /outside the pinned Playwright revision/);
  });

  it("rejects an installed Chrome application even under a directory named for the expected revision", async t => {
    const files = await fixture(t);
    const executable = await files.file("chromium-1255/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
    await assert.rejects(resolvePinnedBrowserPath(executable, ["1255"]), /Installed system Chrome/);
  });

  it("rejects a symlink whose target is outside the expected revision", async t => {
    const files = await fixture(t);
    const target = await files.file("unversioned/chrome");
    const candidate = join(files.directory, "chromium-1255", "chrome");
    await mkdir(dirname(candidate), { recursive: true });
    await symlink(target, candidate);
    await assert.rejects(resolvePinnedBrowserPath(candidate, ["1255"]), /outside the pinned Playwright revision/);
  });

  it("rejects a symlink to an installed Chrome application", async t => {
    const files = await fixture(t);
    const target = await files.file("Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
    const candidate = join(files.directory, "chromium-1255", "chrome");
    await mkdir(dirname(candidate), { recursive: true });
    await symlink(target, candidate);
    await assert.rejects(resolvePinnedBrowserPath(candidate, ["1255"]), /Installed system Chrome/);
  });

  it("fails with provisioning guidance when the pinned browser is absent", async t => {
    const files = await fixture(t);
    await assert.rejects(resolvePinnedBrowserPath(join(files.directory, "chromium-1255", "missing"), ["1255"]),
      /Provision the pinned browser/);
  });
});
