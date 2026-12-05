const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const pw = require('playwright-core');
const { resolvePinnedBrowserPath, pinnedChromiumLaunchOptions } = require('./buildlog-browser.cjs');
const { createBuildlogEssayFixture } = require('./fixtures/buildlog-essay-fixture.cjs');
const {
  createBuildlogEssayAnalysis, selectBuildlogEssayProvider, computeMultiMetricSeries,
  busiestBuildlogWindow, parseIsoTzOffsetMinutes,
} = require('../packages/domain/src/index.ts');

const base = (process.env.VAPOR_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
const output = process.env.RA_WALK_DIR;
const contexts = [];
const captures = new WeakMap();
const exceptions = [];
const providerNames = { antigravity: 'Antigravity', codex: 'Codex', claude: 'Claude' };
const formatNumber = value => value.toLocaleString('en-US', { maximumFractionDigits: 0 });

function duration(minutes) {
  if (minutes === null) return '—';
  if (minutes < 1) return `${Math.round(minutes * 60)}s`;
  if (minutes < 60) return `${Number(minutes.toFixed(1))}m`;
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  return m === 60 ? `${h + 1}h` : m ? `${h}h ${m}m` : `${h}h`;
}
function clock(ms, offset) { return new Date(ms + offset * 60000).toISOString().slice(11, 16); }
function analysisOf(feed) {
  assert.ok(feed.operator?.attribution && Array.isArray(feed.operator.events), 'Compiled telemetry is required.');
  return createBuildlogEssayAnalysis(feed.operator.events, feed.operator.attribution);
}
function captureAsset(request) {
  if (!['fetch', 'xhr'].includes(request.resourceType())) return false;
  const pathname = new URL(request.url()).pathname;
  return pathname.startsWith('/assets/buildlog.generated-') && pathname.endsWith('.json') || pathname.endsWith('/data/buildlog.generated.json');
}

async function frame(page, selector) {
  const locator = page.locator(selector).first();
  await locator.waitFor();
  await locator.evaluate(element => {
    const configured = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--anchor-offset'));
    window.scrollTo({ top: Math.max(0, element.getBoundingClientRect().top + window.scrollY - (Number.isFinite(configured) ? configured + 12 : 155)), behavior: 'instant' });
  });
}
async function screenshot(page, name, selector) {
  if (!output) return;
  await fs.mkdir(output, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  if (selector) await frame(page, selector);
  await page.screenshot({ path: path.join(output, name) });
}
async function browserExecutable() {
  const metadata = JSON.parse(await fs.readFile(path.join(
    path.dirname(require.resolve('playwright-core/package.json')), 'browsers.json'), 'utf8'));
  const chromium = metadata.browsers.find(browser => browser.name === 'chromium');
  assert.ok(chromium, 'The pinned Playwright package must specify Chromium.');
  const revisions = [chromium.revision, ...Object.values(chromium.revisionOverrides || {})];
  const executable = await resolvePinnedBrowserPath(pw.chromium.executablePath(), revisions);
  return { executable, version: chromium.browserVersion };
}
async function context(browser, options, source = {}) {
  const result = await browser.newContext({ reducedMotion: 'reduce', ...options });
  contexts.push(result);
  result.setDefaultTimeout(10000);
  const capture = { attempts: 0, urls: [] };
  captures.set(result, capture);
  await result.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (!['http:', 'https:'].includes(url.protocol)) return route.continue();
    if (url.origin !== new URL(base).origin) return route.abort();
    if (captureAsset(request)) {
      capture.attempts++;
      capture.urls.push(url.pathname);
      if (source.failOnce && capture.attempts === 1) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: '{"schemaVersion":1}' });
      }
      if (source.fixture) return route.fulfill({ status: 200, json: source.fixture });
    }
    if (url.pathname === '/api/auth/me') return route.fulfill({ status: 401, json: { ok: false, error: 'UNAUTHORIZED' } });
    if (url.pathname === '/api/analytics') return route.fulfill({ status: 204 });
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: { ok: false } });
    return route.continue();
  });
  result.on('page', page => page.on('pageerror', error => exceptions.push(error.message)));
  return result;
}
async function ready(page) {
  try {
    await page.locator('.be-readings').waitFor();
    await page.evaluate(() => document.fonts.ready);
  } catch (error) {
    await screenshot(page, '00-failed-essay.png');
    console.error(JSON.stringify({ url: page.url(), title: await page.title(), pageErrors: exceptions,
      body: (await page.locator('body').innerText()).slice(0, 1000) }));
    throw error;
  }
}
async function open(page) {
  await page.goto(`${base}/buildlog`);
  await page.getByRole('heading', { level: 1 }).waitFor();
  await ready(page);
}
async function noOverflow(page) {
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  assert.ok(dimensions.document <= dimensions.viewport, `Viewport overflow: ${JSON.stringify(dimensions)}`);
}
async function inputValue(page, name, expected) {
  await page.waitForFunction(({ name, expected }) => {
    const input = [...document.querySelectorAll('input[type="range"]')].find(element => element.getAttribute('aria-label') === name);
    return input?.value === String(expected);
  }, { name, expected });
}
function privacy(feed) {
  assert.doesNotMatch(JSON.stringify(feed), /\/Users\/|\/home\/|<USER_REQUEST>|transcript_full|CLOUDFLARE_API_TOKEN/);
  for (const event of feed.operator.events) {
    for (const field of ['text', 'content', 'prompt', 'raw', 'transcript', 'path']) assert.equal(field in event, false);
  }
}
async function sourceMetrics(page, analysis, provider) {
  const selection = selectBuildlogEssayProvider(analysis, provider), summary = selection.summary;
  const expected = [duration(summary.latencyMinutes.median),
    summary.changedLines.median === null ? '—' : formatNumber(summary.changedLines.median),
    `${summary.promptWords.mean === null ? '—' : formatNumber(summary.promptWords.mean)} words`,
    duration(summary.sessionMinutes.mean), duration(summary.turnMinutes.median),
    summary.prompts ? String(Number((summary.toolCalls / summary.prompts).toFixed(1))) : '—'];
  await page.waitForFunction(values => {
    const actual = [...document.querySelectorAll('.be-readings dd')].map(element => element.textContent.replace(/\s+/g, ' ').trim());
    return actual.length === values.length && actual.every((value, index) => value === values[index]);
  }, expected);
  assert.equal(await page.locator('.be-readings > div').count(), 6);
  assert.doesNotMatch(await page.locator('.be-readings').innerText(), /NaN|Infinity|undefined/);
  const label = await page.locator('.be-selection-label').innerText();
  assert.ok(label.includes(provider ? providerNames[provider] : 'All captured sources'));
  assert.ok(label.includes(`${summary.prompts} prompts`));
  assert.ok(label.includes(`${summary.sessions} sessions`));
  return selection;
}
async function chooseSource(page, analysis, provider) {
  const group = page.getByRole('group', { name: 'Explore an agent source', exact: true });
  const button = provider ? group.locator(`button[data-provider="${provider}"]`) : group.getByRole('button', { name: /^All sources/ });
  await button.click();
  const selected = await sourceMetrics(page, analysis, provider);
  assert.equal(await button.getAttribute('aria-pressed'), 'true');
  return selected;
}
async function providerCoverage(page, feed, checkpoint = false) {
  const analysis = analysisOf(feed);
  await sourceMetrics(page, analysis, null);
  const axes = await page.locator('.be-distribution-plot .be-axis').allTextContents();
  for (const provider of ['antigravity', 'codex', 'claude']) {
    await chooseSource(page, analysis, provider);
    assert.deepEqual(await page.locator('.be-distribution-plot .be-axis').allTextContents(), axes,
      'Selecting a source must preserve the shared comparison scales and population context.');
    const summary = analysis.providers.find(source => source.provider === provider);
    const row = page.locator(`.be-source-table tbody tr[data-provider="${provider}"]`);
    const cells = (await row.locator('td').allTextContents()).map(value => value.trim());
    assert.deepEqual(cells, [String(summary.prompts), String(summary.sessions), String(summary.linkedPrompts), duration(summary.latencyMinutes.median)]);
    if (summary.prompts === 0) {
      await page.getByRole('status').filter({ hasText: 'prepared for its first captured Vapor conversation' }).waitFor();
      assert.equal(summary.latencyMinutes.median, null);
      assert.equal(summary.changedLines.median, null);
      await page.getByRole('button', { name: 'Return to all sources', exact: true }).click();
      await sourceMetrics(page, analysis, null);
    }
    if (checkpoint && provider === 'codex') await screenshot(page, '03-provider-distributions.png', '.be-source-switch');
  }
  await chooseSource(page, analysis, null);
  for (const figure of ['Delivery time scale', 'Change size scale']) {
    const group = page.getByRole('group', { name: figure, exact: true });
    const logarithmic = group.getByRole('button', { name: 'Log', exact: true });
    await logarithmic.click();
    const chart = group.locator('..').getByRole('img');
    await page.waitForFunction(label => [...document.querySelectorAll('.be-distribution-plot')].some(element => element.getAttribute('aria-label') === label), `${figure === 'Delivery time scale' ? 'Delivery latency' : 'Changed lines per prompt'} distributions by provider, on a shared log scale`);
    assert.equal(await logarithmic.getAttribute('aria-pressed'), 'true');
    await group.getByRole('button', { name: 'Linear', exact: true }).click();
    await page.waitForFunction(label => [...document.querySelectorAll('.be-distribution-plot')].some(element => element.getAttribute('aria-label') === label), `${figure === 'Delivery time scale' ? 'Delivery latency' : 'Changed lines per prompt'} distributions by provider, on a shared linear scale`);
    assert.ok((await chart.getAttribute('aria-label')).includes('linear'));
  }
  return analysis;
}

async function volumeControls(page, feed, checkpoint = true) {
  const repository = page.getByRole('combobox', { name: 'Code volume repository' });
  const repo = feed.repos.find(source => source.commitCount > 0).repo.id;
  await repository.selectOption(repo);
  await page.getByRole('combobox', { name: 'Code volume measure' }).selectOption('changed');
  const granularity = page.getByRole('group', { name: 'Code volume granularity', exact: true });
  for (const [label, minutes] of [['5m', 5], ['1h', 60], ['1d', 1440]]) {
    const button = granularity.getByRole('button', { name: label, exact: true });
    await button.click();
    await page.getByRole('img', { name: `Lines changed per ${minutes} minutes`, exact: true }).waitFor();
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    const range = page.getByRole('slider', { name: 'Inspect code volume bucket', exact: true });
    await range.press('Home');
    await inputValue(page, 'Inspect code volume bucket', 0);
    if (Number(await range.getAttribute('max')) > 0) {
      await range.press('ArrowRight');
      await inputValue(page, 'Inspect code volume bucket', 1);
    }
    assert.doesNotMatch(await page.locator('.be-bucket-detail').innerText(), /NaN|Infinity|undefined/);
  }
  const commits = feed.chapters.flatMap(chapter => chapter.commits).filter(commit => commit.repo === repo);
  const offset = parseIsoTzOffsetMinutes(feed.stats.spanStart);
  const day = ms => Math.floor((ms + offset * 60000) / 86400000);
  const firstDay = day(Math.min(...commits.map(commit => commit.timestampMs)));
  const dayCommits = commits.filter(commit => day(commit.timestampMs) === firstDay);
  await page.getByRole('slider', { name: 'Inspect code volume bucket', exact: true }).press('Home');
  await inputValue(page, 'Inspect code volume bucket', 0);
  const detail = await page.locator('.be-bucket-detail').innerText();
  assert.ok(detail.includes(`+${formatNumber(dayCommits.reduce((sum, commit) => sum + commit.insertions, 0))} added`));
  assert.ok(detail.includes(`−${formatNumber(dayCommits.reduce((sum, commit) => sum + commit.deletions, 0))} deleted`));

  await page.getByRole('button', { name: 'Busiest hour', exact: true }).click();
  const full = computeMultiMetricSeries(commits, [], 15, offset);
  const busy = busiestBuildlogWindow(full, 60, 'changed');
  assert.ok(busy);
  const expectedStart = full.findIndex(bucket => bucket.startMs === busy.startMs);
  const expectedEnd = full.findLastIndex(bucket => bucket.endMs === busy.endMs);
  await inputValue(page, 'Window start', expectedStart);
  await inputValue(page, 'Window end', expectedEnd);
  await page.getByRole('img', { name: 'Lines changed per 15 minutes', exact: true }).waitFor();
  assert.ok((await page.locator('.be-volume figcaption').innerText()).includes(`${formatNumber(busy.score)} lines changed`));
  if (checkpoint) await screenshot(page, '02-focused-code-volume.png', '.be-volume .be-plot');
  await page.getByRole('button', { name: 'Reset zoom', exact: true }).click();
  await inputValue(page, 'Window start', 0);
  await inputValue(page, 'Window end', full.length - 1);
  if (full.length > 3) {
    const start = page.getByRole('slider', { name: 'Window start', exact: true });
    await start.press('Home');
    await start.press('ArrowRight');
    await inputValue(page, 'Window start', 1);
    const end = page.getByRole('slider', { name: 'Window end', exact: true });
    await end.press('End');
    await end.press('ArrowLeft');
    await inputValue(page, 'Window end', full.length - 2);
    await page.getByRole('button', { name: 'Reset zoom', exact: true }).click();
    const overview = page.getByRole('img', { name: 'Whole-capture overview; drag horizontally to choose a time window', exact: true });
    await overview.scrollIntoViewIfNeeded();
    const box = await overview.boundingBox();
    assert.ok(box?.width && box?.height);
    await page.mouse.move(box.x + box.width * .28, box.y + box.height * .5);
    await page.mouse.down();
    try { await page.mouse.move(box.x + box.width * .68, box.y + box.height * .5, { steps: 8 }); }
    finally { await page.mouse.up(); }
    const chosenStart = Number(await start.inputValue()), chosenEnd = Number(await end.inputValue());
    assert.ok(chosenStart > 0 && chosenEnd < full.length - 1 && chosenEnd >= chosenStart, 'Pointer brush narrows the recorded window.');
    await page.getByRole('button', { name: 'Reset zoom', exact: true }).click();
  }
  return repo;
}

async function inspectPrompt(page, analysis, outcome, offset, checkpoint) {
  await chooseSource(page, analysis, outcome.provider);
  const select = page.getByRole('combobox', { name: 'Prompt to inspect', exact: true });
  await select.selectOption(outcome.promptId);
  await page.waitForFunction(id => document.querySelector('select[aria-label="Prompt to inspect"]')?.value === id, outcome.promptId);
  const facts = (await page.locator('.be-inspector-facts strong').allTextContents()).map(value => value.trim());
  assert.deepEqual(facts, [String(outcome.words), formatNumber(outcome.changedLines), String(outcome.deliveries.length)]);
  const trace = page.locator('.be-trace');
  await trace.waitFor();
  let delivery = outcome.deliveries[0];
  assert.equal(await page.locator('.be-trace-heading a').getAttribute('href'), delivery.pullRequest.url);
  const prSelector = page.getByRole('combobox', { name: 'Delivery to replay', exact: true });
  if (outcome.deliveries.length > 1) {
    await prSelector.selectOption('1');
    await page.waitForFunction(url => document.querySelector('.be-trace-heading a')?.getAttribute('href') === url, outcome.deliveries[1].pullRequest.url);
    await prSelector.selectOption('0');
  }
  const landmarks = page.getByRole('group', { name: 'Delivery landmarks', exact: true });
  for (const [label, phase] of [['Request', 'prompt'], ['Merged', 'merge'], ['Reported', 'report'], ['Last observation', 'observed-end']]) {
    const button = landmarks.getByRole('button', { name: new RegExp(`^${label}`) });
    await button.click();
    await page.locator(`.be-trace[data-phase="${phase}"]`).waitFor();
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    assert.ok((await page.locator('.be-trace-explanation strong').innerText()).includes(label));
    if (phase === 'merge') assert.equal(await page.locator('.be-trace-clock strong').innerText(), clock(Date.parse(delivery.pullRequest.mergedAt), offset));
  }
  const replay = page.getByRole('slider', { name: 'Replay observed delivery', exact: true });
  await replay.press('Home');
  await inputValue(page, 'Replay observed delivery', 0);
  await replay.press('ArrowRight');
  await inputValue(page, 'Replay observed delivery', 1);
  await replay.press('End');
  await inputValue(page, 'Replay observed delivery', 1000);
  await trace.locator('.be-trace-explanation').waitFor();
  if (checkpoint) await screenshot(page, checkpoint, '.be-prompt-inspector');
}
async function promptControls(page, analysis, feed) {
  await chooseSource(page, analysis, null);
  const largest = [...analysis.linkedOutcomes].sort((a, b) => b.changedLines - a.changedLines)[0];
  assert.ok(largest, 'At least one linked prompt is available for inspection.');
  await page.getByRole('button', { name: 'Largest change', exact: true }).click();
  const select = page.getByRole('combobox', { name: 'Prompt to inspect', exact: true });
  await page.waitForFunction(id => document.querySelector('select[aria-label="Prompt to inspect"]')?.value === id, largest.promptId);
  const shortest = [...analysis.linkedOutcomes].sort((a, b) => a.words - b.words)[0];
  await page.getByRole('button', { name: 'Shortest request', exact: true }).click();
  await page.waitForFunction(id => document.querySelector('select[aria-label="Prompt to inspect"]')?.value === id, shortest.promptId);
  await page.getByRole('button', { name: 'A typical return', exact: true }).click();
  const typical = await select.inputValue();
  assert.ok(analysis.linkedOutcomes.some(outcome => outcome.promptId === typical));
  const example = analysis.linkedOutcomes.find(outcome => outcome.provider === 'codex') ?? largest;
  await inspectPrompt(page, analysis, example, parseIsoTzOffsetMinutes(feed.stats.spanStart), '04-observed-delivery-trace.png');
  const composition = page.getByRole('button', { name: 'Separate the artifacts', exact: true });
  if (await composition.count()) {
    const selectedBefore = await select.inputValue();
    await composition.click();
    await page.getByRole('img', { name: '7,298 generated feed lines; 4,255 cache lines; 3,253 other changed lines', exact: true }).waitFor();
    const parts = (await page.locator('.be-composition-case figcaption b').allTextContents()).map(value => Number(value.replaceAll(',', '')));
    assert.deepEqual(parts, [7298, 4255, 3253]);
    assert.equal(parts.reduce((sum, value) => sum + value, 0), example.changedLines);
    assert.equal(await select.inputValue(), selectedBefore);
    await screenshot(page, '04b-artifact-composition.png', '.be-composition-case');
    await page.getByRole('button', { name: 'Show the total', exact: true }).click();
    await page.getByRole('img', { name: '14,806 changed lines in total', exact: true }).waitFor();
  }
  await chooseSource(page, analysis, null);
}
async function recoverChronicle(page, feed, quote) {
  const story = page.locator('#waves');
  if (await story.getAttribute('open') === null) await story.locator('summary').click();
  const search = page.getByRole('searchbox', { name: 'Search the chronicle', exact: true });
  await search.fill('zz__no_buildlog_match__');
  await page.getByRole('status').filter({ hasText: 'No waves or commits match' }).waitFor();
  if (!quote) await screenshot(page, '05-empty-chronicle-filter.png', '.be-chronicle-controls');
  await page.getByRole('button', { name: 'Show all work', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.be-chronicle-controls input[type="search"]')?.value === '');
  assert.equal(await page.getByRole('combobox', { name: 'Code volume repository', exact: true }).inputValue(), '');
  assert.equal(await page.locator('.be-chapter').count(), feed.chapters.length);
  const first = page.locator('.be-chapter').first();
  const ledger = first.getByRole('button', { name: / commits in Wave / });
  await ledger.click();
  const region = first.getByRole('region', { name: /^Commits in Wave / });
  await region.waitFor();
  assert.equal(await ledger.getAttribute('aria-expanded'), 'true');
  const links = await region.locator('a.be-commit-link').evaluateAll(items => items.map(item => item.href));
  assert.deepEqual(links, feed.chapters[0].commits.map(commit => commit.commitUrl));
  if (quote) assert.ok((await first.locator('blockquote').innerText()).includes(quote));
}

async function run() {
  const { executable, version } = await browserExecutable();
  const browser = await pw.chromium.launch({ executablePath: executable, headless: true,
    ...pinnedChromiumLaunchOptions() });
  try {
    assert.equal(browser.version(), version, 'Launched browser must match the pinned browser version.');
    const commandLine = await browser.newBrowserCDPSession();
    try {
      const { arguments: args } = await commandLine.send('Browser.getBrowserCommandLine');
      assert.equal(args.filter(arg => arg.startsWith('--disable-features=')).length, 1);
      assert.ok(args.includes(pinnedChromiumLaunchOptions().args[1]));
      assert.ok(args.includes('--mute-audio'));
    } finally { await commandLine.detach(); }
    console.log(JSON.stringify({ executable, browserVersion: browser.version() }));
    const desktop = await context(browser, { viewport: { width: 1280, height: 900 } });
    const page = await desktop.newPage();
    const response = await desktop.request.get(`${base}/buildlog.json`);
    assert.equal(response.status(), 200);
    const feed = await response.json();
    privacy(feed);
    await open(page);
    await noOverflow(page);
    await screenshot(page, '01-desktop-essay.png');
    const analysis = await providerCoverage(page, feed, true);
    const repo = await volumeControls(page, feed);
    await promptControls(page, analysis, feed);
    await recoverChronicle(page, feed);
    await noOverflow(page);
    assert.equal(captures.get(desktop).attempts, 1, 'Interactions reuse the already loaded immutable capture.');

    const phone = await context(browser, { viewport: { width: 320, height: 568 }, hasTouch: true,
      isMobile: true, deviceScaleFactor: 1, colorScheme: 'dark' });
    const mobile = await phone.newPage();
    await open(mobile);
    await noOverflow(mobile);
    await providerCoverage(mobile, feed);
    await mobile.getByRole('combobox', { name: 'Code volume repository', exact: true }).selectOption(repo);
    await mobile.getByRole('combobox', { name: 'Code volume measure', exact: true }).selectOption('deletions');
    await mobile.getByRole('group', { name: 'Code volume granularity', exact: true }).getByRole('button', { name: '1h', exact: true }).click();
    await mobile.getByRole('img', { name: 'Lines deleted per 60 minutes', exact: true }).waitFor();
    await screenshot(mobile, '06-phone-code-volume.png', '.be-volume .be-plot');
    await noOverflow(mobile);
    assert.equal(captures.get(phone).attempts, 1);

    // Real views, synthetic three-provider evidence, and a failed capture retry.
    const fixture = createBuildlogEssayFixture();
    const synthetic = await context(browser, { viewport: { width: 1280, height: 900 } }, { fixture: fixture.dataset, failOnce: true });
    const fixturePage = await synthetic.newPage();
    await fixturePage.goto(`${base}/buildlog`);
    await fixturePage.getByRole('alert').filter({ hasText: 'The recorded capture could not be opened.' }).waitFor();
    assert.equal(captures.get(synthetic).attempts, 1);
    await screenshot(fixturePage, '07-synthetic-capture-recovery.png');
    await fixturePage.getByRole('button', { name: 'Try the capture again', exact: true }).click();
    await ready(fixturePage);
    assert.equal(captures.get(synthetic).attempts, 2);
    const syntheticAnalysis = await providerCoverage(fixturePage, fixture.dataset);
    assert.equal(syntheticAnalysis.providers.find(source => source.provider === 'claude').prompts, 2);
    await chooseSource(fixturePage, syntheticAnalysis, 'claude');
    const claude = syntheticAnalysis.linkedOutcomes.find(outcome => outcome.provider === 'claude');
    await inspectPrompt(fixturePage, syntheticAnalysis, claude, parseIsoTzOffsetMinutes(fixture.dataset.stats.spanStart), '08-synthetic-claude-trace.png');
    const timeMarks = fixturePage.locator('.be-distribution').first().locator('.be-observation').filter({ hasText: /^Claude:/ });
    await timeMarks.first().click();
    await fixturePage.waitForFunction(id => document.querySelector('select[aria-label="Prompt to inspect"]')?.value === id, claude.promptId);
    await chooseSource(fixturePage, syntheticAnalysis, null);
    const multi = syntheticAnalysis.linkedOutcomes.find(outcome => outcome.deliveries.length > 1);
    await inspectPrompt(fixturePage, syntheticAnalysis, multi, parseIsoTzOffsetMinutes(fixture.dataset.stats.spanStart));
    await volumeControls(fixturePage, fixture.dataset, false);
    await recoverChronicle(fixturePage, fixture.dataset, fixture.quote);
    await noOverflow(fixturePage);
    assert.equal(captures.get(synthetic).attempts, 2, 'Recovered fixture remains cached across all interactions.');
    assert.deepEqual(exceptions, []);
    console.log(JSON.stringify({ metrics: 6, sources: analysis.providers.map(source => ({ provider: source.provider, prompts: source.prompts })),
      linkedDeliveries: analysis.deliveries.length, granularities: ['5m', '1h', '1d'], focus: 'busy hour, pointer brush, keyboard handles',
      trace: 'prompt/merge/report/observed end', syntheticClaude: 2, recovery: 'capture retry and empty chronicle filter',
      phone: '320x568', reducedMotion: true, pageErrors: exceptions.length }));
  } finally {
    await Promise.allSettled(contexts.map(item => item.close()));
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
