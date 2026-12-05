const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const pw = require('playwright-core');
const { resolvePinnedBrowserPath } = require('./buildlog-browser.cjs');

const base = (process.env.VAPOR_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
const output = process.env.RA_WALK_DIR;
const contexts = [];
const exceptions = [];

async function screenshot(page, name, fullPage = false) {
  if (!output) return;
  await fs.mkdir(output, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(output, name), fullPage });
}

async function browserExecutable() {
  // Use the browser revision provisioned for this lockfile's Playwright only.
  // Resolving the path also rejects a symlink to an installed Chrome app.
  const metadata = JSON.parse(await fs.readFile(path.join(
    path.dirname(require.resolve('playwright-core/package.json')), 'browsers.json'), 'utf8'));
  const chromium = metadata.browsers.find(browser => browser.name === 'chromium');
  assert.ok(chromium, 'The pinned Playwright package must specify Chromium.');
  const revisions = [chromium.revision, ...Object.values(chromium.revisionOverrides || {})];
  const executable = await resolvePinnedBrowserPath(pw.chromium.executablePath(), revisions);
  return { executable, version: chromium.browserVersion };
}

async function context(browser, options) {
  const result = await browser.newContext({ reducedMotion: 'reduce', ...options });
  contexts.push(result);
  result.setDefaultTimeout(10000);
  await result.route('**/*', route => {
    const url = new URL(route.request().url());
    if (!['http:', 'https:'].includes(url.protocol)) return route.continue();
    if (url.origin !== new URL(base).origin) return route.abort();
    if (url.pathname === '/api/auth/me') return route.fulfill({ status: 401, json: { ok: false, error: 'UNAUTHORIZED' } });
    if (url.pathname === '/api/analytics') return route.fulfill({ status: 204 });
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: { ok: false } });
    return route.continue();
  });
  result.on('page', page => page.on('pageerror', error => exceptions.push(error.message)));
  return result;
}

async function open(page) {
  await page.goto(`${base}/buildlog`);
  try {
    await page.getByRole('heading', { name: 'How the work moves.', exact: true }).waitFor();
  } catch (error) {
    await screenshot(page, '00-failed-dashboard.png');
    console.error(JSON.stringify({ url: page.url(), title: await page.title(), pageErrors: exceptions,
      body: (await page.locator('body').innerText()).slice(0, 1000) }));
    throw error;
  }
  await page.locator('.bl-metrics').waitFor();
  await page.evaluate(() => document.fonts.ready);
}

async function noOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
  }));
  assert.ok(dimensions.document <= dimensions.viewport,
    `Viewport overflow: ${JSON.stringify(dimensions)}`);
}

async function checkDeliveryOrder(page, feed, order) {
  const expected = [...feed.operator.attribution.deliveries].sort((a, b) => order === 'fastest'
    ? a.minutesToMerge - b.minutesToMerge
    : b.pullRequest.insertions + b.pullRequest.deletions - a.pullRequest.insertions - a.pullRequest.deletions);
  const button = page.getByRole('button', { name: order === 'fastest' ? 'Fastest merges' : 'Largest linked PRs', exact: true });
  await button.click();
  assert.equal(await button.getAttribute('aria-pressed'), 'true');
  const actual = await page.locator('.bl-deliveries li a').evaluateAll(links => links.map(link => link.href));
  assert.deepEqual(actual, expected.slice(0, 6).map(delivery => delivery.pullRequest.url));
  for (const link of actual) assert.match(link, /^https:\/\/github\.com\/hraness\/[^/]+\/pull\/\d+$/);
}

async function recoverChronicle(page, feed) {
  const story = page.locator('#waves');
  if (await story.getAttribute('open') === null) await story.locator('summary').click();
  const search = page.getByRole('searchbox', { name: 'Search the chronicle' });
  await search.fill('zz__no_buildlog_match__');
  await page.getByRole('status').filter({ hasText: 'No waves or commits match' }).waitFor();
  await screenshot(page, '03-empty-filter.png');
  await page.getByRole('button', { name: 'Show all work', exact: true }).click();
  assert.equal(await search.inputValue(), '');
  assert.equal(await page.getByRole('combobox', { name: 'Code volume repository' }).inputValue(), '');
  assert.equal(await page.locator('.bl-chapter').count(), feed.chapters.length);
  const firstChapter = page.locator('.bl-chapter').first();
  const ledger = firstChapter.getByRole('button', { name: / in Wave / });
  await ledger.click();
  const commits = firstChapter.getByRole('region', { name: /^Commits in Wave / });
  await commits.waitFor();
  assert.equal(await ledger.getAttribute('aria-expanded'), 'true');
  const links = await commits.locator('a.bl-commit-sha').evaluateAll(items => items.map(item => item.href));
  assert.deepEqual(links, feed.chapters[0].commits.map(commit => commit.commitUrl));
  await screenshot(page, '04-restored-chronicle.png');
}

async function run() {
  const { executable, version } = await browserExecutable();
  const browser = await pw.chromium.launch({
    executablePath: executable,
    headless: true,
    args: ['--mute-audio', '--disable-features=PaintHolding,MacAppCodeSignClone'],
  });
  try {
    assert.equal(browser.version(), version, 'Launched browser must match the pinned browser version.');
    console.log(JSON.stringify({ executable, browserVersion: browser.version() }));
    const desktop = await context(browser, { viewport: { width: 1280, height: 900 } });
    const page = await desktop.newPage();
    const response = await desktop.request.get(`${base}/buildlog.json`);
    assert.equal(response.status(), 200);
    const feed = await response.json();
    assert.ok(feed.operator?.stats && feed.operator?.attribution, 'Compiled telemetry is required.');
    assert.doesNotMatch(JSON.stringify(feed), /\/Users\/|\/home\/|<USER_REQUEST>|transcript_full|CLOUDFLARE_API_TOKEN/);
    for (const event of feed.operator.events) {
      for (const field of ['text', 'content', 'prompt', 'raw', 'transcript', 'path']) assert.equal(field in event, false);
    }
    await open(page);
    const metrics = page.locator('.bl-metrics .bl-metric');
    assert.equal(await metrics.count(), 6);
    assert.doesNotMatch(await page.locator('.bl-metrics').innerText(), /NaN|Infinity|undefined/);
    assert.equal(await metrics.nth(2).locator('dd').innerText(),
      `${Math.round(feed.operator.stats.avgPromptWords).toLocaleString('en-US')} words`);
    await noOverflow(page);
    await screenshot(page, '01-desktop-overview.png', true);

    const repository = page.getByRole('combobox', { name: 'Code volume repository' });
    const repo = feed.repos[0].repo.id;
    await repository.selectOption(repo);
    await page.getByRole('combobox', { name: 'Code volume measure' }).selectOption('changed');
    for (const [label, minutes] of [['5m', 5], ['1h', 60], ['1d', 1440]]) {
      const button = page.getByRole('group', { name: 'Code volume granularity' }).getByRole('button', { name: label, exact: true });
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'), 'true');
      await page.getByRole('img', { name: `Lines changed per ${minutes} minutes`, exact: true }).waitFor();
      assert.doesNotMatch(await page.locator('.bl-bucket-detail').innerText(), /NaN|Infinity|undefined/);
      const range = page.getByRole('slider', { name: 'Inspect code volume bucket' });
      await range.focus();
      await range.press('Home');
      assert.equal(await range.inputValue(), '0');
      if (Number(await range.getAttribute('max')) > 0) {
        await range.press('ArrowRight');
        assert.equal(await range.inputValue(), '1');
      }
    }
    // The first recorded day must conserve the selected repository's diff totals.
    const repoCommits = feed.chapters.flatMap(chapter => chapter.commits).filter(commit => commit.repo === repo);
    const timezone = feed.stats.spanStart.match(/([+-])(\d{2}):(\d{2})$/);
    const offsetMs = timezone ? (timezone[1] === '-' ? -1 : 1) *
      (Number(timezone[2]) * 60 + Number(timezone[3])) * 60000 : 0;
    const firstDay = Math.floor((Math.min(...repoCommits.map(commit => commit.timestampMs)) + offsetMs) / 86400000);
    const dayCommits = repoCommits.filter(commit => Math.floor((commit.timestampMs + offsetMs) / 86400000) === firstDay);
    await page.getByRole('slider', { name: 'Inspect code volume bucket' }).press('Home');
    const detail = await page.locator('.bl-bucket-detail').innerText();
    assert.ok(detail.includes(`+${dayCommits.reduce((sum, commit) => sum + commit.insertions, 0).toLocaleString('en-US')}`));
    assert.ok(detail.includes(`−${dayCommits.reduce((sum, commit) => sum + commit.deletions, 0).toLocaleString('en-US')}`));
    await screenshot(page, '02-code-volume.png');

    await checkDeliveryOrder(page, feed, 'largest');
    await checkDeliveryOrder(page, feed, 'fastest');
    await recoverChronicle(page, feed);
    await noOverflow(page);

    const phone = await context(browser, {
      viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1,
      colorScheme: 'dark',
    });
    const mobile = await phone.newPage();
    await open(mobile);
    await noOverflow(mobile);
    await screenshot(mobile, '05-phone-overview.png');
    await mobile.getByRole('combobox', { name: 'Code volume repository' }).selectOption(repo);
    await mobile.getByRole('combobox', { name: 'Code volume measure' }).selectOption('deletions');
    await mobile.getByRole('group', { name: 'Code volume granularity' }).getByRole('button', { name: '1h', exact: true }).click();
    await mobile.getByRole('img', { name: 'Lines deleted per 60 minutes', exact: true }).waitFor();
    await mobile.locator('#velocity').scrollIntoViewIfNeeded();
    await noOverflow(mobile);
    await screenshot(mobile, '06-phone-chart.png');
    assert.deepEqual(exceptions, []);
    console.log(JSON.stringify({ metrics: 6, granularities: ['5m', '1h', '1d'], repository: repo,
      linkedDeliveries: feed.operator.attribution.deliveries.length, recovery: 'empty filter to full chronicle',
      phone: '320x568', pageErrors: exceptions.length }));
  } finally {
    await Promise.allSettled(contexts.map(item => item.close()));
    await browser.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
