const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

const installedChrome = /(?:^|[/\\])Applications[/\\](?:Google Chrome|Chromium)\.app(?:[/\\]|$)/i;

async function resolvePinnedBrowserPath(candidate, revisions) {
  assert.doesNotMatch(candidate, installedChrome, 'Installed system Chrome cannot run this journey.');
  const executable = await fs.realpath(candidate).catch(error => {
    throw new Error('Provision the pinned browser with npx --no-install playwright-core install chromium.', { cause: error });
  });
  assert.doesNotMatch(executable, installedChrome, 'Installed system Chrome cannot run this journey.');
  assert.ok(revisions.some(revision => executable.split(path.sep).includes(`chromium-${revision}`)),
    `Browser is outside the pinned Playwright revision: ${executable}`);
  return executable;
}

module.exports = { resolvePinnedBrowserPath };
