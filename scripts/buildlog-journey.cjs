const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const pw = require('playwright-core');
const { resolvePinnedBrowserPath, pinnedChromiumLaunchOptions } = require('./buildlog-browser.cjs');
const { createBuildlogEssayFixture } = require('./fixtures/buildlog-essay-fixture.cjs');
const {
  createBuildlogEssayAnalysis, selectBuildlogEssayProvider, parseIsoTzOffsetMinutes, resolveBuildlogFoundations,
} = require('../packages/domain/src/index.ts');

const base = (process.env.VAPOR_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
const output = process.env.RA_WALK_DIR;
const contexts = [];
const captures = new WeakMap();
const exceptions = [];
const providerNames = { antigravity: 'Antigravity', codex: 'Codex', claude: 'Claude' };
const formatNumber = value => value.toLocaleString('en-US', { maximumFractionDigits: 0 });
const normalizedText = value => value.replace(/\s+/g, ' ').trim();

function duration(minutes) {
  if (minutes === null) return '—';
  if (minutes < 1) return `${Math.round(minutes * 60)}s`;
  if (minutes < 60) return `${Number(minutes.toFixed(1))}m`;
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  return m === 60 ? `${h + 1}h` : m ? `${h}h ${m}m` : `${h}h`;
}
function clock(ms, offset) { return new Date(ms + offset * 60000).toISOString().slice(11, 16); }
function reportedNumber(label, value, message) {
  if (value === null || value === undefined) return assert.equal(label, '—', message);
  const match = /^(\d+(?:\.\d+)?)\s*([kKmMbBtT])?$/.exec(label.replaceAll(',', ''));
  assert.ok(match, `${message}: ${label}`);
  const multiplier = { k: 1000, m: 1000000, b: 1000000000, t: 1000000000000 }[match[2]?.toLowerCase()] ?? 1;
  const decimalPlaces = match[1].split('.')[1]?.length ?? 0;
  const tolerance = multiplier === 1 ? 0 : multiplier / 10 ** decimalPlaces / 2;
  assert.ok(Math.abs(Number(match[1]) * multiplier - value) <= tolerance, message);
}
function analysisOf(feed) {
  assert.ok(feed.operator?.attribution && Array.isArray(feed.operator.events), 'Compiled telemetry is required.');
  return createBuildlogEssayAnalysis(feed.operator.events, feed.operator.attribution);
}
function captureAsset(request) {
  if (!['fetch', 'xhr'].includes(request.resourceType())) return false;
  const pathname = new URL(request.url()).pathname;
  return pathname.startsWith('/assets/buildlog.generated-') && pathname.endsWith('.json') || pathname.endsWith('/data/buildlog.generated.json');
}

function choice(scope, name) {
  const trigger = scope.getByRole('button', { name: new RegExp('^' + name + ': ') });
  const page = trigger.page();
  const source = scope.locator(`select[aria-label="${name}"]`);
  const popup = page.getByRole('dialog', { name, exact: true });
  const input = popup.getByRole('combobox', { name, exact: true });
  const options = popup.getByRole('option');
  return { trigger, input, popup, options,
    async value() {
      const selected = await source.evaluate(element => ({ value: element.value, label: element.selectedOptions[0].label }));
      assert.equal(await trigger.innerText(), selected.label, 'The visible choice follows the committed value.');
      return selected.value;
    },
    async values() {
      await trigger.click();
      const values = await options.evaluateAll(elements => elements.map(item => item.dataset.value));
      await input.press('Escape');
      return values;
    },
    async choose(value) {
      await trigger.click();
      const row = popup.locator(`[role="option"][data-value=${JSON.stringify(value)}]`);
      if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await row.tap();
      else await row.click();
      await popup.waitFor({ state: 'hidden' });
    },
  };
}

async function frame(page, selector) {
  const locator = page.locator(selector).first();
  await locator.waitFor();
  await locator.evaluate(async element => {
    // Let pending focus and navigation restoration finish before framing the next section.
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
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
    await page.locator('.be-topline').waitFor();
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
async function exploreMetrics(page) {
  const analysis = page.locator('details.be-analysis');
  if (await analysis.getAttribute('open') === null) await analysis.locator('summary').click();
  await page.locator('.be-readings').waitFor();
}
async function noOverflow(page) {
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  assert.ok(dimensions.document <= dimensions.viewport, `Viewport overflow: ${JSON.stringify(dimensions)}`);
}
async function assertOpenMono(page) {
  const result = await page.evaluate(async () => {
    await document.fonts.ready;
    const family = value => value.split(',')[0].trim().replace(/^["']|["']$/g, '');
    const mismatches = [];
    for (const element of document.body.querySelectorAll('*')) {
      if (!element.checkVisibility() || !element.getClientRects().length) continue;
      const hasText = [...element.childNodes].some(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
      if (!hasText && !element.matches('input, select, textarea, button')) continue;
      const actual = family(getComputedStyle(element).fontFamily);
      if (actual !== 'OpenMono Nerd') mismatches.push([element.localName, element.className, actual]);
    }
    return {
      loaded: [...document.fonts].some(face => family(face.family) === 'OpenMono Nerd' && face.status === 'loaded'),
      mismatches,
    };
  });
  assert.ok(result.loaded, 'The bundled OpenMono Nerd font loaded.');
  assert.deepEqual(result.mismatches, [], 'Visible essay copy, charts and controls use the Vapor Town typeface.');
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
async function opening(page, image) {
  const visible = await page.locator('.be-atlas [data-commit-sha]').evaluateAll(marks =>
    window.scrollY === 0 && marks.some(mark => {
      const bounds = mark.getBoundingClientRect();
      return bounds.top >= 0 && bounds.bottom <= window.innerHeight && bounds.left >= 0 && bounds.right <= window.innerWidth;
    }));
  await screenshot(page, image);
  assert.ok(visible, 'The first viewport shows recorded work before the reader scrolls.');
}
async function inspectAtlas(page, feed, checkpoint = false) {
  const atlas = page.locator('figure.be-atlas');
  const commits = feed.chapters.flatMap(chapter => chapter.commits);
  const marks = atlas.locator('[data-commit-sha]');
  const plotted = async () => (await marks.evaluateAll(elements => elements.map(mark => mark.getAttribute('data-commit-sha')))).sort();
  const all = commits.map(commit => commit.sha).sort();
  assert.deepEqual(await plotted(), all, 'Each atlas mark maps to an indexed commit.');
  const start = Math.min(...commits.map(commit => commit.timestampMs));
  const end = Math.max(...commits.map(commit => commit.timestampMs));
  for (const { repo, commitCount } of feed.repos.filter(row => row.commitCount)) {
    const lane = atlas.getByRole('img', { name: `${repo.id}, ${commitCount} commits`, exact: true });
    const positions = await lane.locator('[data-commit-sha]').evaluateAll(lines =>
      Object.fromEntries(lines.map(line => [line.getAttribute('data-commit-sha'), Number(line.getAttribute('x1'))])));
    for (const commit of commits.filter(item => item.repo === repo.id)) {
      const expected = (commit.timestampMs - start) * 100 / Math.max(1, end - start);
      assert.ok(Math.abs(positions[commit.sha] - expected) < 0.001, 'Repository marks share one linear clock.');
    }
  }
  const selector = choice(atlas, 'Strategic wave on the timeline');
  const wave = atlas.locator('a[href="#chronicle-detail"][data-chapter-id]');
  assert.equal(await selector.value(), '');
  assert.equal(await wave.count(), 0);
  const options = await selector.values();
  assert.deepEqual(options, ['', ...feed.chapters.map(chapter => chapter.id)]);
  const chapter = feed.chapters.findLast(chapter => chapter.prompts?.length) ?? feed.chapters.at(-1);
  const coordinates = () => marks.evaluateAll(lines => Object.fromEntries(
    lines.map(line => [line.getAttribute('data-commit-sha'), line.getAttribute('x1')])));
  const fullDay = await coordinates();
  async function selectWave() {
    await selector.choose(chapter.id);
    assert.deepEqual(await coordinates(), fullDay, 'A wave keeps all commits on their full-day coordinates.');
    const highlighted = await atlas.locator('[data-in-wave="true"][data-commit-sha]')
      .evaluateAll(lines => lines.map(line => line.getAttribute('data-commit-sha')).sort());
    assert.deepEqual(highlighted, chapter.commits.map(commit => commit.sha).sort());
    assert.equal(await atlas.locator('[data-in-wave="false"][data-commit-sha]').count(), commits.length - highlighted.length);
    const rows = await atlas.locator('.be-atlas-row').evaluateAll(items => items.map(item => [
      item.querySelector('span[title]').title, Number(item.querySelector('strong').textContent),
    ]));
    for (const [repo, count] of rows) assert.equal(count, chapter.commits.filter(commit => commit.repo === repo).length);
    assert.equal(await wave.getAttribute('data-chapter-id'), chapter.id);
  }
  await selectWave();
  if (checkpoint) await screenshot(page, '01e-selected-wave-atlas.png', '.be-atlas');
  const busiest = atlas.getByRole('button', { name: 'Busiest hour', exact: true });
  const restore = atlas.getByRole('button', { name: 'Show whole day', exact: true });
  await busiest.focus();
  await busiest.press('Enter');
  assert.equal(await restore.getAttribute('aria-pressed'), 'true');
  assert.equal(await selector.value(), '', 'Focusing an hour clears the wave selection.');
  assert.equal(await wave.count(), 0);
  const windows = commits.map(start => commits.filter(item =>
    item.timestampMs >= start.timestampMs && item.timestampMs < start.timestampMs + 3600000));
  const peak = Math.max(...windows.map(items => items.length));
  const peakMarks = await plotted();
  assert.equal(peakMarks.length, peak);
  assert.ok(windows.some(items => items.length === peak && items.every(item => peakMarks.includes(item.sha))),
    'Zoom keeps exactly the commits from one densest rolling hour.');
  assert.match(normalizedText(await atlas.innerText()), new RegExp(`\\b${peak} commits?\\b`, 'i'), 'Peak matches the densest rolling hour.');
  if (checkpoint) await screenshot(page, '01a-busiest-hour.png', '.be-atlas');
  await restore.press('Enter');
  assert.equal(await busiest.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await plotted(), all, 'Leaving the busiest hour restores the full day.');
  await busiest.press('Enter');
  await selectWave();
  assert.equal(await busiest.getAttribute('aria-pressed'), 'false', 'Selecting a wave exits the zoomed hour.');
  const chapterId = chapter.id;
  await wave.focus();
  await wave.press('Enter');
  await page.locator(`#chronicle-detail[data-chapter-id="${chapterId}"]`).waitFor();
  await page.waitForFunction(() => document.activeElement?.id === 'chronicle-detail');
}
async function chooseWave(page, chapter, keyboard = false) {
  const button = page.getByRole('group', { name: 'Choose a strategic wave', exact: true })
    .locator(`button[data-chapter-id="${chapter.id}"]`);
  if (keyboard) { await button.focus(); await button.press('Enter'); }
  else await button.click();
  await page.locator(`#chronicle-detail[data-chapter-id="${chapter.id}"]`).waitFor();
  assert.equal(await button.getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('.be-wave-picker button[aria-pressed="true"]').count(), 1);
}
async function waveEvidence(page, chapter) {
  const detail = page.locator('#chronicle-detail');
  const copy = normalizedText(await detail.innerText());
  assert.ok(copy.includes(normalizedText(chapter.title)), `${chapter.id}: selected title`);
  assert.ok(copy.includes(normalizedText(chapter.strategy)), `${chapter.id}: selected strategy`);
  const readings = await detail.locator('.be-wave-numbers dd').allTextContents();
  assert.equal(readings[0], formatNumber(chapter.commits.length));
  assert.equal(readings[1], formatNumber(new Set(chapter.commits.map(commit => commit.repo)).size));
  reportedNumber(readings[2], chapter.insertions + chapter.deletions, 'Selected wave shows its measured change volume.');
  const notes = detail.locator('details.be-wave-notes');
  assert.equal(await notes.getAttribute('open'), null, 'The selected instruction stays ahead of the full narrative.');
  await notes.locator('summary').click();
  const narrative = normalizedText(await notes.locator('.be-chapter-copy').innerText());
  for (const paragraph of chapter.narrative) assert.ok(narrative.includes(normalizedText(paragraph)), `${chapter.id}: selected narrative`);
  await notes.locator('summary').click();
  for (const highlight of chapter.highlights.slice(0, 3)) {
    const receipt = chapter.commits.find(commit => commit.repo === highlight.repo && commit.sha === highlight.sha);
    assert.ok(receipt, 'A displayed strategic highlight has an indexed commit receipt.');
    const link = detail.locator('a').filter({ hasText: highlight.label });
    assert.equal(await link.count(), 1);
    assert.equal(await link.getAttribute('href'), receipt.prUrl ?? receipt.commitUrl);
  }
  const quotes = chapter.prompts ?? [];
  const checkCitation = async quote => {
    const citation = await detail.locator('blockquote cite').innerText();
    assert.ok(citation.includes(quote.sourceKind === 'conversation' ? 'curated conversation excerpt' : `${quote.words}-word prompt`), `${chapter.id}: quote provenance`);
  };
  if (quotes.length) assert.equal(await detail.locator('blockquote p').textContent(), `“${quotes[0].quote}”`,
    `${chapter.id}: literal curated prompt excerpt`);
  if (quotes.length) await checkCitation(quotes[0]);
  if (quotes.length > 1) {
    const choices = detail.getByRole('group', { name: 'Prompts in this wave', exact: true }).getByRole('button');
    assert.equal(await choices.count(), quotes.length);
    await choices.last().click();
    await page.waitForFunction(quote => document.querySelector('#chronicle-detail blockquote p')?.textContent === `“${quote}”`, quotes.at(-1).quote);
    assert.equal(await detail.locator('blockquote p').textContent(), `“${quotes.at(-1).quote}”`, `${chapter.id}: selected literal excerpt`);
    await checkCitation(quotes.at(-1));
    assert.equal(await choices.last().getAttribute('aria-pressed'), 'true');
    await choices.first().click();
    await page.waitForFunction(quote => document.querySelector('#chronicle-detail blockquote p')?.textContent === `“${quote}”`, quotes[0].quote);
  }
}
async function patternFilterRecovery(page, feed, link) {
  const targetId = await link.getAttribute('data-chapter-id');
  assert.ok(feed.chapters.some(chapter => chapter.id === targetId), 'Pattern navigation targets an indexed wave.');
  const search = page.getByRole('searchbox', { name: 'Search the chronicle', exact: true });
  const repository = choice(page, 'Code volume repository');
  const repo = feed.repos.find(source => source.commitCount > 0).repo.id;
  await repository.choose(repo);
  const picker = page.locator('.be-wave-picker button[data-chapter-id]');
  assert.deepEqual(await picker.evaluateAll(buttons => buttons.map(item => item.dataset.chapterId)),
    feed.chapters.map(chapter => chapter.id), 'Choosing a repository in hourly activity preserves every strategic wave.');
  const other = feed.chapters.find(chapter => chapter.id !== targetId);
  const restored = async () => {
    await page.waitForFunction(({ targetId, count }) => {
      const search = document.querySelector('.be-chronicle-controls input[type="search"]');
      const selected = document.querySelector('#chronicle-detail');
      return search?.value === '' && selected?.getAttribute('data-chapter-id') === targetId &&
        document.querySelectorAll('.be-wave-picker button[data-chapter-id]').length === count;
    }, { targetId, count: feed.chapters.length });
    assert.equal(await search.inputValue(), '', `${targetId}: pattern navigation clears the chronicle search`);
    assert.equal(await repository.value(), repo, 'Opening a prompt keeps the chosen repository in the work record.');
    assert.equal(await page.locator('.be-wave-picker button[data-chapter-id]').count(), feed.chapters.length);
  };
  if (other) {
    await search.fill(other.title);
    await page.locator(`#chronicle-detail[data-chapter-id="${other.id}"]`).waitFor();
    await page.waitForFunction(() => document.querySelectorAll('.be-wave-picker button[data-chapter-id]').length === 1);
    assert.equal(await page.locator(`.be-wave-picker button[data-chapter-id="${targetId}"]`).count(), 0,
      `${targetId}: a restrictive search first hides the target wave`);
    await link.click();
    await restored();
  }
  await search.fill('zz__no_pattern_navigation_match__');
  await page.getByRole('status').filter({ hasText: 'No waves or commits match' }).waitFor();
  assert.equal(await page.locator('#chronicle-detail').count(), 0, 'The empty chronicle first has no target panel.');
  await link.click();
  await restored();
}
async function tokenLedger(page, feed, checkpoint) {
  const trail = feed.operator.trail;
  if (trail) {
    const priced = trail.receipts.filter(row => row.microfuel !== null);
    const expected = priced.length ? priced.reduce((sum, row) => sum + row.microfuel, 0) / 1e6 : null;
    const block = page.locator('.be-trail');
    const readout = (await block.locator('[data-trail-fuel]').innerText()).split(/\s/, 1)[0].replaceAll(',', '');
    if (expected === null) assert.equal(readout, '—');
    else assert.ok(Math.abs(Number(readout) - expected) <= 0.0051, 'Fuel equals priced receipts within display rounding.');
    const breakdown = block.locator('details');
    await breakdown.locator('summary').click();
    const cells = await breakdown.locator('tbody tr td:nth-child(2)').allTextContents();
    assert.equal(cells.reduce((sum, label) => sum + Number(label.replaceAll(',', '')), 0), trail.receipts.length);
    if (checkpoint) await screenshot(page, '10-trail-fuel.png', '.be-trail');
    await breakdown.locator('summary').click();
  } else {
    await page.getByText('Trail has no indexed measurements for this capture.').waitFor();
  }
  const ledger = page.locator('details.be-token-ledger');
  const analysis = analysisOf(feed);
  const parents = feed.operator.tokenUsage ?? [];
  const workers = feed.operator.workerTokenUsage ?? [];
  const measured = [...parents, ...workers].filter(row => row.inputTokens !== null || row.outputTokens !== null);
  const complete = measured.length && measured.every(row => row.inputTokens !== null && row.outputTokens !== null);
  const sum = key => measured.reduce((total, row) => total + row[key], 0);
  const headline = await page.locator('.be-topline [data-metric="tokens"] dd').innerText();
  reportedNumber(headline, complete ? sum('inputTokens') + sum('outputTokens') : null, 'Headline sums the two token directions once.');
  const flow = page.locator('.be-token-flow');
  if (complete) {
    const parts = measured.every(row => row.cachedInputTokens !== null)
      ? { cached: sum('cachedInputTokens'), other: sum('inputTokens') - sum('cachedInputTokens') }
      : { input: sum('inputTokens') };
    parts.output = sum('outputTokens');
    for (const [key, expected] of Object.entries(parts)) {
      const reading = flow.locator(`[data-token-part="${key}"] dd`);
      reportedNumber(await reading.innerText(), expected, `Token composition: ${key}`);
      assert.equal(await reading.getAttribute('title'), formatNumber(expected));
    }
    assert.equal(await flow.locator('[data-token-part]').count(), Object.keys(parts).length);
    if (checkpoint) await screenshot(page, '09a-token-composition.png', '.be-token-flow');
  } else {
    assert.equal(await flow.count(), 0);
    await page.getByText('Token traffic is unavailable for this capture.', { exact: true }).waitFor();
  }

  if (await ledger.getAttribute('open') === null) await ledger.locator('summary').click();
  try {
    const parentRows = ledger.locator('.be-token-table:not(.be-worker-table) tbody tr');
    const workerRows = ledger.locator('.be-worker-table tbody tr');
    assert.equal(await parentRows.count(), analysis.providers.length);
    assert.equal(await workerRows.count(), workers.length);
    async function checkRow(row, provider, usage, coverage) {
      assert.equal(await row.locator('th').innerText(), providerNames[provider]);
      const cells = (await row.locator('td').allTextContents()).map(value => value.trim());
      for (const [index, key] of ['inputTokens', 'cachedInputTokens', 'outputTokens'].entries()) {
        reportedNumber(cells[index], usage?.[key] ?? null, `${provider} ${key} follows reported coverage`);
      }
      assert.equal(cells[3], coverage);
    }
    for (const source of analysis.providers) {
      const usage = parents.find(row => row.provider === source.provider);
      await checkRow(ledger.locator(`.be-token-table:not(.be-worker-table) tr[data-provider="${source.provider}"]`),
        source.provider, usage, `${usage?.coveredPrompts ?? 0}/${source.prompts}`);
    }
    for (const worker of workers) {
      await checkRow(ledger.locator(`.be-worker-table tr[data-provider="${worker.provider}"]`),
        worker.provider, worker, `${worker.coveredSessions}/${worker.discoveredSessions}`);
    }
    const sessions = parents.reduce((total, row) => total + row.coveredSessions, 0);
    const covered = workers.reduce((total, row) => total + row.coveredSessions, 0);
    const discovered = workers.reduce((total, row) => total + row.discoveredSessions, 0);
    const coverage = await ledger.locator('summary').innerText();
    assert.ok(coverage.includes(`${sessions}/${analysis.totals.sessions} parent sessions`));
    assert.ok(coverage.includes(`${covered}/${discovered} linked workers`));
    if (checkpoint) await screenshot(page, '09-token-ledger.png', '.be-token-ledger');
    await noOverflow(page);
  } finally {
    if (await ledger.getAttribute('open') !== null) await ledger.locator('summary').click();
  }
}
function cycleObservations(feed) {
  const events = feed.operator.events;
  const receipts = new Map();
  const sessions = new Map();
  for (const event of events) {
    const session = JSON.stringify([event.provider ?? 'antigravity', event.sessionKey]);
    const neighbors = sessions.get(session) ?? [];
    neighbors.push(event);
    sessions.set(session, neighbors);
  }
  const next = new Map();
  for (const session of sessions.values()) {
    session.sort((a, b) => a.timestampMs - b.timestampMs || a.id.localeCompare(b.id));
    session.forEach((event, index) => next.set(event.id, session[index + 1]?.timestampMs ?? null));
  }
  for (const delivery of feed.operator.attribution.deliveries) {
    const p = events.find(e => e.id === delivery.promptId);
    const pr = delivery.pullRequest;
    assert.ok(p, 'The linked delivery names a captured human turn.');
    const merge = Date.parse(pr.mergedAt);
    const reports = (p.reportedPullRequests ?? []).filter(r => r.repo === pr.repo && r.number === pr.number &&
      r.observedAtMs >= merge && r.observedAtMs <= p.observedEndMs).map(r => r.observedAtMs);
    assert.ok(reports.length, 'A linked delivery has a qualifying report.');
    receipts.set(`${pr.repo}#${pr.number}`, { prompt: p.id, url: pr.url, request: p.timestampMs, open: Date.parse(pr.createdAt),
      merge, report: Math.min(...reports), next: next.get(p.id) });
  }
  return receipts;
}

function cycleDuration(ms) {
  if (ms === null) return '—';
  const seconds = Math.round(ms / 1000);
  const minutes = Math.floor(seconds / 60), rest = seconds % 60;
  if (!minutes) return `${seconds}s`;
  return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
}

function percentileMs(input, fraction) {
  const values = [...input].sort((a, b) => a - b);
  const i = fraction * (values.length - 1);
  return values.length ? values[Math.floor(i)] + (values[Math.ceil(i)] - values[Math.floor(i)]) * (i % 1) : null;
}

async function deliveryCycle(page, feed, checkpoint) {
  const cycle = page.locator('#cycle');
  await cycle.waitFor();
  const receipts = cycleObservations(feed);
  const rows = [...receipts.values()];
  const ordered = rows.filter(row => row.open >= row.request);
  const stages = {
    requestToOpen: ordered.map(row => row.open - row.request),
    openToMerge: ordered.map(row => row.merge - row.open),
    mergeToReport: ordered.map(row => row.report - row.merge),
  };
  for (const [key, values] of Object.entries(stages)) {
    const row = cycle.locator(`[data-stage="${key}"]`);
    assert.equal(await row.getAttribute('data-n'), String(values.length), `${key}: distinct PR population`);
    for (const fraction of [.5, .9]) {
      const ms = percentileMs(values, fraction);
      assert.ok((await row.innerText()).includes(cycleDuration(ms)),
        `${key}: the visible interval follows the observed timestamps`);
    }
  }

  const turns = new Map();
  for (const row of rows) {
    const last = turns.get(row.prompt);
    if (!last || row.report > last.report) turns.set(row.prompt, row);
  }
  const complete = [...turns.values()].filter(row => row.next !== null && row.next >= row.report);
  for (const [key, origin] of [['reportToNext', 'report'], ['requestToNext', 'request']]) {
    const observation = cycle.locator(`[data-loop="${key}"]`);
    const ms = percentileMs(complete.map(row => row.next - row[origin]), .5);
    assert.equal(await observation.locator('dd').innerText(), cycleDuration(ms),
      `${key}: count each originating turn once using its last qualifying PR report`);
  }

  assert.ok((await cycle.locator('.be-feedback p').innerText()).includes(`${complete.length} of ${turns.size}`),
    'The feedback denominator counts each originating human turn once.');

  const selector = choice(cycle, 'Delivery to inspect');
  const options = await selector.values();
  for (const key of receipts.keys()) assert.ok(options.includes(key), `${key} is available for inspection`);
  async function checkSelected(key) {
    const row = receipts.get(key);
    if (!row) return;
    for (const step of ['request', 'open', 'merge', 'report', 'next']) {
      const mark = cycle.locator(`[data-step="${step}"]`);
      if (row[step] === null) {
        assert.equal(await mark.locator('time').count(), 0, `${key}/${step}: a missing observation has no clock reading`);
        assert.ok(await mark.locator('.be-no-stamp').isVisible(), `${key}/${step}: its missing evidence is visible`);
      } else {
        const time = mark.locator('time');
        const datetime = await time.getAttribute('datetime');
        const local = new Date(row[step] + parseIsoTzOffsetMinutes(feed.stats.spanStart) * 60000).toISOString().slice(11, 19);
        assert.equal(await time.innerText(), local, `${key}/${step}: visible local clock time`);
        assert.equal(Date.parse(datetime), row[step], `${key}/${step}: exact recorded timestamp`);
      }
    }
    const visible = await cycle.locator('[data-step] time').evaluateAll(nodes => nodes.map(node => Date.parse(node.dateTime)));
    assert.deepEqual(visible, visible.slice().sort((a, b) => a - b), `${key}: chronological landmarks`);
    assert.ok((await cycle.locator('a[href]').evaluateAll(nodes => nodes.map(node => node.href))).includes(row.url));
  }

  await selector.choose(options[0]);
  const nextDelivery = cycle.getByRole('button', { name: 'Next delivery', exact: true });
  if (options.length > 1) { await nextDelivery.focus(); await nextDelivery.press('Enter'); }
  const keyboardKey = await selector.value();
  assert.equal(keyboardKey, options[Math.min(1, options.length - 1)], 'Keyboard input selects a different delivery.');
  await checkSelected(keyboardKey);
  const early = [...receipts].find(([, row]) => row.open < row.request);
  const missing = [...receipts].find(([, row]) => row.next === null);
  for (const example of [early, missing].filter(Boolean)) {
    await selector.choose(example[0]);
    await checkSelected(example[0]);
  }
  const examples = feed.ciExamples ?? [];
  const expectedOptions = [...new Set([...receipts.keys(), ...examples.map(item => `${item.repo}#${item.number}`)])].sort();
  assert.deepEqual(options.slice().sort(), expectedOptions, 'Only recorded delivery or CI evidence enters the case selector.');
  const jobs = cycle.locator('.be-ci-job[data-job-id]');
  for (const ci of examples) {
    const key = `${ci.repo}#${ci.number}`;
    await selector.choose(key);
    const jobIds = await jobs.evaluateAll(nodes => nodes.map(node => node.dataset.jobId).sort());
    assert.deepEqual(jobIds, ci.jobs.map(job => String(job.id)).sort(), `${key}: the selected check run supplies its jobs`);
    const origin = Math.min(Date.parse(ci.runCreatedAt), ...ci.jobs.map(job => Date.parse(job.createdAt)));
    const merge = Date.parse(ci.mergedAt);
    const finish = Math.max(merge, ...ci.jobs.map(job => Date.parse(job.completedAt)));
    const pct = ms => (ms - origin) * 100 / Math.max(1, finish - origin);
    const rendered = await jobs.evaluateAll(nodes => nodes.map(job => {
      const track = job.querySelector('.be-ci-track');
      const created = track.querySelector('i').style, active = track.querySelector('b').style;
      return { id: job.dataset.jobId, name: job.querySelector('a').textContent, url: job.querySelector('a').href,
        runtime: job.querySelector('strong').textContent, coordinates: [created.left, created.width,
          active.left, active.width, track.querySelector('em').style.left].map(parseFloat) };
    }));
    for (const job of ci.jobs) {
      const actual = rendered.find(item => item.id === String(job.id));
      const created = Date.parse(job.createdAt), started = Date.parse(job.startedAt), completed = Date.parse(job.completedAt);
      assert.equal(actual.name, job.name);
      assert.equal(actual.url, `https://github.com/vaportown/${ci.repo}/actions/runs/${ci.runId}/job/${job.id}`);
      assert.equal(actual.runtime, cycleDuration(completed - started), `${job.id}: actual job runtime`);
      const coordinates = [pct(created), pct(started) - pct(created), pct(started), pct(completed) - pct(started), pct(merge)];
      coordinates.forEach((value, i) => assert.ok(Math.abs(actual.coordinates[i] - value) < .001,
        `${job.id}: job start delays, concurrent runtime and merge marker use one clock`));
    }
    await checkSelected(key);
    if (!receipts.has(key)) {
      for (const step of ['request', 'report', 'next']) {
        assert.equal(await cycle.locator(`[data-step="${step}"] time`).count(), 0, `${key}: CI alone cannot identify ${step}`);
      }
    }
  }
  const noCi = [...receipts.keys()].find(key => !examples.some(item => key === `${item.repo}#${item.number}`));
  if (noCi) {
    await selector.choose(noCi);
    assert.equal(await jobs.count(), 0, 'A delivery without a matching CI sample shows no borrowed jobs.');
    assert.match(await cycle.locator('.be-case-clock').innerText(), /no job-level timing/i);
  }
  const featured = examples.find(item => receipts.has(`${item.repo}#${item.number}`));
  if (featured) await selector.choose(`${featured.repo}#${featured.number}`);
  if (checkpoint) {
    await screenshot(page, checkpoint, '#cycle');
    if (featured && checkpoint === '10-delivery-cycle.png') await screenshot(page, '10a-parallel-check-jobs.png', '.be-check-clock');
  }
  await noOverflow(page);
}

async function strategyFlow(page, feed, checkpoint = false) {
  const order = await page.evaluate(() => {
    const ids = ['chronicle', 'patterns', 'ratchet', 'rhythm', 'sources'];
    return ids.map(id => ({ id, element: document.getElementById(id) })).filter(item => item.element)
      .sort((a, b) => a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1).map(item => item.id);
  });
  assert.deepEqual(order.filter(id => id !== 'ratchet'), ['chronicle', 'patterns', 'rhythm', 'sources']);
  if (order.includes('ratchet')) assert.deepEqual(order, ['chronicle', 'patterns', 'ratchet', 'rhythm', 'sources']);
  assert.notEqual(await page.locator('#chronicle').evaluate(element => element.tagName), 'DETAILS', 'The strategic chronicle is immediately available.');
  assert.equal(await page.locator('details.be-analysis').getAttribute('open'), null, 'Detailed analytics support the story through progressive disclosure.');
  assert.equal(await page.locator('.be-source-switch').isVisible(), false);
  const topline = page.locator('.be-topline');
  const metric = key => topline.locator(`[data-metric="${key}"] dd`);
  assert.equal(await metric('commits').innerText(), formatNumber(feed.stats.totalCommits));
  assert.equal(await metric('prompts').innerText(), formatNumber(feed.operator.events.length));
  assert.equal(await metric('commit-span').innerText(), duration(feed.stats.spanMinutes));
  assert.equal(await metric('delivery').innerText(), duration(analysisOf(feed).totals.latencyMinutes.median));
  const changed = feed.stats.totalInsertions + feed.stats.totalDeletions;
  const compactChanged = changed >= 1000 ? `${Number((changed / 1000).toFixed(1))}k` : formatNumber(changed);
  assert.equal(await metric('changed-lines').innerText(), compactChanged);
  assert.doesNotMatch(await topline.innerText(), /NaN|Infinity|undefined/);
  const picker = page.getByRole('group', { name: 'Choose a strategic wave', exact: true });
  assert.equal(await picker.getByRole('button').count(), feed.chapters.length);
  assert.equal(await page.locator('.be-chapter').count(), 1, 'One selected wave keeps the chronicle compact.');
  const search = page.getByRole('searchbox', { name: 'Search the chronicle', exact: true });
  await search.fill(feed.chapters[0].title);
  await page.waitForFunction(() => document.querySelectorAll('.be-wave-picker button[data-chapter-id]').length === 1);
  assert.equal(await picker.getByRole('button').count(), 1);
  await page.locator(`#chronicle-detail[data-chapter-id="${feed.chapters[0].id}"]`).waitFor();
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  await page.waitForFunction(count => document.querySelectorAll('.be-wave-picker button[data-chapter-id]').length === count, feed.chapters.length);
  assert.equal(await search.inputValue(), '');
  assert.equal(await picker.getByRole('button').count(), feed.chapters.length);
  for (const chapter of feed.chapters) {
    await chooseWave(page, chapter);
    await waveEvidence(page, chapter);
  }
  await chooseWave(page, feed.chapters[0], true);
  const next = page.getByRole('button', { name: 'Next strategic wave', exact: true });
  const previous = page.getByRole('button', { name: 'Previous strategic wave', exact: true });
  if (feed.chapters.length > 1) {
    await next.click();
    await page.locator(`#chronicle-detail[data-chapter-id="${feed.chapters[1].id}"]`).waitFor();
    await previous.click();
    await page.locator(`#chronicle-detail[data-chapter-id="${feed.chapters[0].id}"]`).waitFor();
  }
  if (checkpoint) await screenshot(page, '01b-strategic-chronicle.png', '#chronicle');
  const patterns = page.locator('.be-pattern');
  assert.equal(await patterns.count(), feed.operator.habits.length);
  for (let index = 0; index < feed.operator.habits.length; index++) {
    const pattern = patterns.nth(index), habit = feed.operator.habits[index];
    const text = normalizedText(await pattern.innerText());
    assert.ok(text.includes(normalizedText(habit.title)), `${habit.id}: pattern title`);
    assert.ok(text.includes(normalizedText(habit.summary)), `${habit.id}: pattern explanation`);
    if (habit.quotes.length) assert.equal(await pattern.locator('blockquote').textContent(), `“${habit.quotes[0]}”`, `${habit.id}: literal curated instruction`);
    const link = pattern.locator('a[href="#chronicle-detail"][data-chapter-id]');
    const chapterId = await link.getAttribute('data-chapter-id');
    assert.ok(feed.chapters.some(chapter => chapter.id === chapterId));
    await link.click();
    await page.locator(`#chronicle-detail[data-chapter-id="${chapterId}"]`).waitFor();
    const promptId = await link.getAttribute('data-prompt-id');
    if (promptId) {
      const prompt = feed.chapters.find(chapter => chapter.id === chapterId).prompts.find(prompt => prompt.id === promptId);
      assert.ok(prompt, 'A pattern opens its curated instruction as well as its wave.');
      await page.waitForFunction(quote => document.querySelector('#chronicle-detail blockquote p')?.textContent === `“${quote}”`, prompt.quote);
    }
  }
  if (feed.operator.habits.length) await patternFilterRecovery(page, feed,
    patterns.first().locator('a[href="#chronicle-detail"][data-chapter-id]'));
  if (checkpoint) await screenshot(page, '01c-prompting-patterns.png', '#patterns');
  const example = analysisOf(feed).linkedOutcomes.find(outcome => outcome.words === 17 && outcome.changedLines === 14806 &&
    [60, 62].every(pr => outcome.deliveries.some(d => d.pullRequest.repo === 'vaportown' && d.pullRequest.number === pr)));
  const replay = page.getByRole('link', { name: /^Replay the two merges/ });
  if (example) {
    await replay.focus();
    await replay.press('Enter');
    await page.waitForFunction(promptId => document.querySelector('#returns').open &&
      document.querySelector('select[aria-label="Prompt to inspect"]').value === promptId, example.promptId);
    const deliveries = await choice(page, 'Delivery to replay').values();
    assert.equal(deliveries.length, 2, 'The short continuation opens both reported PRs.');
    await page.locator('#returns > summary').click();
  } else assert.equal(await replay.count(), 0, 'Other captures do not inherit the historical continuation.');
  const foundations = resolveBuildlogFoundations(feed);
  const layerGroup = page.getByRole('group', { name: 'Choose a verification layer', exact: true });
  assert.equal(await layerGroup.getByRole('button').count(), foundations.layers.length);
  const foundationDetail = page.locator('#foundation-detail');
  const nextLayer = page.getByRole('button', { name: 'Next verification layer', exact: true });
  const prevLayer = page.getByRole('button', { name: 'Previous verification layer', exact: true });
  await nextLayer.focus();
  await nextLayer.press('Enter');
  await page.locator(`#foundation-detail[data-layer-id="${foundations.layers[1].id}"]`).waitFor();
  await prevLayer.focus();
  await prevLayer.press('Enter');
  await page.locator(`#foundation-detail[data-layer-id="${foundations.layers[0].id}"]`).waitFor();
  for (const layer of foundations.layers) {
    await layerGroup.locator(`button[data-layer-id="${layer.id}"]`).click();
    await page.locator(`#foundation-detail[data-layer-id="${layer.id}"]`).waitFor();
    const detailCopy = normalizedText(await foundationDetail.innerText());
    assert.ok(detailCopy.includes(normalizedText(layer.headline)), `${layer.id}: foundation headline`);
    assert.ok(detailCopy.includes(normalizedText(layer.tools)), `${layer.id}: foundation tools`);
    const payoffItems = foundationDetail.locator('.be-payoff-list li[data-payoff]');
    assert.equal(await payoffItems.count(), layer.payoffs.length, `${layer.id}: payoff count matches indexed receipts`);
    for (const payoff of layer.payoffs) {
      const item = foundationDetail.locator(`.be-payoff-list li[data-payoff="${payoff.id}"]`);
      const hrefs = await item.locator('a').evaluateAll(links => links.map(link => link.href));
      assert.ok(hrefs.includes(payoff.receiptUrl), `${payoff.id}: public GitHub receipt`);
    }
  }
  const propertiesLayer = foundations.layers.find(item => item.id === 'properties') ?? foundations.layers[0];
  await layerGroup.locator(`button[data-layer-id="${propertiesLayer.id}"]`).click();
  await page.locator(`#foundation-detail[data-layer-id="${propertiesLayer.id}"]`).waitFor();
  if (propertiesLayer.payoffs.length) {
    const waveLink = foundationDetail.locator('.be-payoff-list a[href="#chronicle-detail"][data-chapter-id]').first();
    await patternFilterRecovery(page, feed, waveLink);
  }
  assert.equal(await page.getByRole('list', { name: 'How an audit or fix becomes a CI ratchet', exact: true }).locator('li').count(),
    foundations.loop.length);
  if (checkpoint) await screenshot(page, '01d-ratchets.png', '#ratchet');
  const ratchets = page.locator('.be-ratchet-table');
  if (foundations.ratchets.length) {
    assert.equal(await ratchets.locator('tbody tr').count(), foundations.ratchets.length);
    for (const rowSpec of foundations.ratchets) {
      const row = ratchets.locator(`tbody tr[data-ratchet="${rowSpec.id}"]`);
      assert.equal(await row.getAttribute('data-direction'), rowSpec.direction);
      const columns = (await row.locator('td').allTextContents()).map(value => value.trim());
      assert.deepEqual(columns.slice(0, 3), [rowSpec.before, rowSpec.after, rowSpec.observed]);
      const finalReceipt = `https://github.com/vaportown/${rowSpec.repo}/pull/${rowSpec.prs.at(-1)}`;
      assert.ok((await row.locator('a').evaluateAll(links => links.map(link => link.href))).includes(finalReceipt));
      const timing = row.getByRole('link', { name: /Inspect CI timing/ });
      if (rowSpec.ciExampleKey) {
        assert.equal(await timing.count(), 1);
        await timing.click();
        assert.equal(await choice(page, 'Delivery to inspect').value(), rowSpec.ciExampleKey);
        assert.ok(await page.locator('#delivery-clock .be-ci-job').count() > 0);
      } else {
        assert.equal(await timing.count(), 0);
      }
    }
    assert.match(await page.locator('#ratchet').innerText(), /ceiling/i);
    assert.match(await page.locator('#ratchet').innerText(), /floor/i);
    if (checkpoint) await screenshot(page, '01f-ratchet-bounds.png', '.be-ratchet-mechanic');
  } else assert.equal(await ratchets.count(), 0, 'Synthetic captures do not borrow real improvement evidence.');
  await tokenLedger(page, feed, checkpoint);
  await noOverflow(page);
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
  const methods = page.locator('details.be-methods');
  if (await methods.getAttribute('open') === null) await methods.locator('summary').click();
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

function clockHours(commits, offset) {
  const hour = 3600000, shift = offset * 60000;
  const hourStart = ms => Math.floor((ms + shift) / hour) * hour - shift;
  const first = hourStart(Math.min(...commits.map(commit => commit.timestampMs)));
  const last = hourStart(Math.max(...commits.map(commit => commit.timestampMs)));
  const hours = [];
  for (let start = first; start <= last; start += hour) {
    const rows = commits.filter(commit => commit.timestampMs >= start && commit.timestampMs < start + hour);
    const changed = rows.reduce((sum, row) => sum + row.insertions + row.deletions, 0);
    const date = new Date(start + shift).toISOString().slice(0, 10);
    hours.push({ start, date, changed, rows });
  }
  return hours;
}

async function searchRepository(page, repository, repo, checkpoint) {
  const previous = await repository.value();
  await repository.trigger.click();
  await repository.input.fill('zzzzzz-no-repository');
  await repository.popup.getByRole('status').filter({ hasText: 'No matching options' }).waitFor();
  assert.equal(await repository.options.count(), 0);
  await repository.input.press('Escape');
  assert.equal(await repository.value(), previous);
  assert.ok(await repository.trigger.evaluate(trigger => trigger === document.activeElement));

  const query = [...repo].filter((_, index) => index % 2 === 0).join('');
  if (checkpoint === 'phone') await repository.trigger.tap();
  else await repository.trigger.press('ArrowDown');
  await repository.input.fill(query);
  const target = repository.popup.locator(`[role="option"][data-value=${JSON.stringify(repo)}]`);
  await target.waitFor();
  if (checkpoint) await screenshot(page, `02-${checkpoint}-repository-search.png`);
  if (checkpoint === 'phone') await target.tap();
  else {
    await repository.input.fill(repo);
    await repository.input.press('Enter');
  }
  assert.equal(await repository.value(), repo);
}

async function volumeControls(page, feed, checkpoint) {
  const volume = page.locator('.be-volume');
  const repository = choice(volume, 'Code volume repository');
  const date = choice(volume, 'Code volume date');
  const hourButtons = volume.getByRole('button', { name: /^Inspect \d\d:\d\d,/ });
  const selected = volume.getByRole('region', { name: 'Selected hour', exact: true });
  const offset = parseIsoTzOffsetMinutes(feed.stats.spanStart);
  const all = feed.chapters.flatMap(chapter => chapter.commits);
  const peak = hours => hours.reduce((highest, next) => next.changed > highest.changed ? next : highest);
  const button = hour => hourButtons.and(volume.locator(`[data-start-ms="${hour.start}"]`));

  async function verifyDay(hours, expectedDate) {
    const day = hours.filter(hour => hour.date === expectedDate);
    const total = day.reduce((sum, hour) => sum + hour.changed, 0);
    const busiest = peak(day);
    if (total) {
      const range = `${clock(busiest.start, offset)}–${clock(busiest.start + 3600000, offset)}`;
      const repo = await repository.value();
      const scope = repo ? repo + "’s diff" : "the day’s diff";
      await volume.getByRole('heading', { name: `${range} accounted for ${Math.round(100 * busiest.changed / total)}% of ${scope}`, exact: true }).waitFor();
    }
    const expected = day.map(hour => [
      hour.start, hour.changed, `Inspect ${clock(hour.start, offset)}, ${formatNumber(hour.changed)} changed lines, ${formatNumber(hour.rows.length)} commit${hour.rows.length === 1 ? '' : 's'}`,
    ]);
    const actual = await hourButtons.evaluateAll(buttons => buttons.map(item => [
      Number(item.dataset.startMs), Number(item.dataset.changedLines), item.getAttribute('aria-label'),
    ]));
    assert.deepEqual(actual, expected, 'Each clock hour reports the changed lines and commits for this repository and date.');
  }

  async function verifySelection(hour) {
    assert.equal(await button(hour).getAttribute('aria-pressed'), 'true');
    assert.equal(await hourButtons.and(volume.locator('[aria-pressed="true"]')).count(), 1);
    const quarters = Array.from({ length: 4 }, (_, i) => {
      const start = hour.start + i * 900000;
      const rows = hour.rows.filter(commit => commit.timestampMs >= start && commit.timestampMs < start + 900000);
      return [start, rows.reduce((sum, row) => sum + row.insertions + row.deletions, 0)];
    });
    const plotted = await selected.locator('[data-start-ms][data-changed-lines]').evaluateAll(elements =>
      elements.map(item => [Number(item.dataset.startMs), Number(item.dataset.changedLines)]));
    assert.deepEqual(plotted, quarters, 'Quarter-hour marks account for every changed line, including quiet intervals.');
    const added = hour.rows.reduce((sum, row) => sum + row.insertions, 0);
    const removed = hour.changed - added;
    await selected.getByText(`+${formatNumber(added)} added`, { exact: true }).waitFor();
    await selected.getByText(`−${formatNumber(removed)} removed`, { exact: true }).waitFor();
    const links = await selected.locator('a[href]').evaluateAll(items => items.map(item => item.href).sort());
    assert.deepEqual(links, hour.rows.map(row => row.commitUrl).sort(), 'The hour links to each of its indexed commits.');
  }

  assert.equal(await volume.getByRole('slider').count(), 0, 'The work record can be read without adjusting time windows.');
  await repository.choose('');
  const hours = clockHours(all, offset), busiest = peak(hours);
  await verifyDay(hours, busiest.date);
  await verifySelection(busiest);
  const dates = [...new Set(hours.map(hour => hour.date))];
  assert.equal(await date.trigger.count(), dates.length > 1 ? 1 : 0);
  if (dates.length > 1) {
    const other = dates.find(day => day !== busiest.date);
    await date.choose(other);
    await verifyDay(hours, other);
    await verifySelection(peak(hours.filter(hour => hour.date === other)));
  }

  const repo = feed.repos.find(source => source.commitCount > 0).repo.id;
  await searchRepository(page, repository, repo, checkpoint);
  const scoped = clockHours(all.filter(commit => commit.repo === repo), offset);
  const repoPeak = peak(scoped);
  await verifyDay(scoped, repoPeak.date);
  await verifySelection(repoPeak);
  const day = scoped.filter(hour => hour.date === repoPeak.date);
  const alternate = day.find(hour => hour.rows.length === 0 && hour.start !== repoPeak.start)
    ?? day.find(hour => hour.start !== repoPeak.start);
  if (alternate) {
    if (checkpoint === 'phone') await button(alternate).tap();
    else {
      await button(alternate).focus();
      await button(alternate).press('Enter');
    }
    await verifySelection(alternate);
    if (!alternate.rows.length) await selected.getByText('No indexed commits this hour.', { exact: true }).waitFor();
    await button(repoPeak).click();
    await verifySelection(repoPeak);
  }
  if (repoPeak.rows.length > 1) {
    const disclosure = selected.locator('details');
    const receipt = selected.getByRole('link');
    assert.equal(await receipt.count(), 1, 'The largest commit is visible at a glance.');
    const largest = Math.max(...repoPeak.rows.map(row => row.insertions + row.deletions));
    const firstUrl = await receipt.getAttribute('href');
    assert.ok(repoPeak.rows.some(row => row.commitUrl === firstUrl && row.insertions + row.deletions === largest),
      'The first visible receipt belongs to a largest commit.');
    await disclosure.locator('summary').press('Enter');
    assert.equal(await receipt.count(), repoPeak.rows.length);
    await disclosure.locator('summary').press('Enter');
  }
  await repository.choose('');
  await verifySelection(busiest);
  if (checkpoint === 'desktop') await screenshot(page, '02-hourly-code-volume.png', '#rhythm');
  if (checkpoint === 'phone') {
    await screenshot(page, '06-phone-code-volume.png', '.be-volume button[data-start-ms][aria-pressed="true"]');
    const bounds = await volume.evaluate(element => ({
      content: element.scrollWidth, width: element.clientWidth,
      clipped: [...element.querySelectorAll('button, select')].filter(item => {
        const box = item.getBoundingClientRect();
        return box.width && (box.left < 0 || box.right > document.documentElement.clientWidth);
      }).map(item => item.textContent),
    }));
    assert.ok(bounds.content <= bounds.width, 'Hourly comparisons fit a 320 px screen without horizontal panning.');
    assert.deepEqual(bounds.clipped, [], 'Every timeline control fits the phone viewport.');
  }
  await assertOpenMono(page);
}

async function inspectPrompt(page, analysis, outcome, offset, checkpoint) {
  await chooseSource(page, analysis, outcome.provider);
  const select = choice(page, 'Prompt to inspect');
  await select.choose(outcome.promptId);
  await page.waitForFunction(id => document.querySelector('select[aria-label="Prompt to inspect"]')?.value === id, outcome.promptId);
  const facts = (await page.locator('.be-inspector-facts strong').allTextContents()).map(value => value.trim());
  assert.deepEqual(facts, [String(outcome.words), formatNumber(outcome.changedLines), String(outcome.deliveries.length)]);
  const trace = page.locator('.be-trace');
  await trace.waitFor();
  let delivery = outcome.deliveries[0];
  assert.equal(await page.locator('.be-trace-heading a').getAttribute('href'), delivery.pullRequest.url);
  const prSelector = choice(page, 'Delivery to replay');
  if (outcome.deliveries.length > 1) {
    await prSelector.choose('1');
    await page.waitForFunction(url => document.querySelector('.be-trace-heading a')?.getAttribute('href') === url, outcome.deliveries[1].pullRequest.url);
    await prSelector.choose('0');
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
  const select = choice(page, 'Prompt to inspect');
  await page.waitForFunction(id => document.querySelector('select[aria-label="Prompt to inspect"]')?.value === id, largest.promptId);
  const shortest = [...analysis.linkedOutcomes].sort((a, b) => a.words - b.words)[0];
  await page.getByRole('button', { name: 'Shortest request', exact: true }).click();
  await page.waitForFunction(id => document.querySelector('select[aria-label="Prompt to inspect"]')?.value === id, shortest.promptId);
  await page.getByRole('button', { name: 'A typical return', exact: true }).click();
  const typical = await select.value();
  assert.ok(analysis.linkedOutcomes.some(outcome => outcome.promptId === typical));
  const example = analysis.linkedOutcomes.find(outcome => outcome.provider === 'codex') ?? largest;
  await inspectPrompt(page, analysis, example, parseIsoTzOffsetMinutes(feed.stats.spanStart), '04-observed-delivery-trace.png');
  const composition = page.getByRole('button', { name: 'Separate the artifacts', exact: true });
  if (await composition.count()) {
    const selectedBefore = await select.value();
    await composition.click();
    await page.getByRole('img', { name: '7,298 generated feed lines; 4,255 cache lines; 3,253 other changed lines', exact: true }).waitFor();
    const parts = (await page.locator('.be-composition-case figcaption b').allTextContents()).map(value => Number(value.replaceAll(',', '')));
    assert.deepEqual(parts, [7298, 4255, 3253]);
    assert.equal(parts.reduce((sum, value) => sum + value, 0), example.changedLines);
    assert.equal(await select.value(), selectedBefore);
    await screenshot(page, '04b-artifact-composition.png', '.be-composition-case');
    await page.getByRole('button', { name: 'Show the total', exact: true }).click();
    await page.getByRole('img', { name: '14,806 changed lines in total', exact: true }).waitFor();
  }
  await chooseSource(page, analysis, null);
}
async function recoverChronicle(page, feed, quote) {
  await exploreMetrics(page);
  const repo = feed.repos.find(source => source.commitCount > 0).repo.id;
  await choice(page, 'Code volume repository').choose(repo);
  const search = page.getByRole('searchbox', { name: 'Search the chronicle', exact: true });
  await search.fill('zz__no_buildlog_match__');
  await page.getByRole('status').filter({ hasText: 'No waves or commits match' }).waitFor();
  if (!quote) await screenshot(page, '05-empty-chronicle-filter.png', '.be-chronicle-controls');
  await page.getByRole('button', { name: 'Show all work', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.be-chronicle-controls input[type="search"]')?.value === '');
  assert.equal(await choice(page, 'Code volume repository').value(), repo,
    'Clearing the chronicle search preserves the repository chosen in the work record.');
  assert.equal(await page.locator('.be-wave-picker button[data-chapter-id]').count(), feed.chapters.length);
  await chooseWave(page, feed.chapters[0]);
  const first = page.locator('#chronicle-detail');
  const ledger = first.getByRole('button', { name: / commits in Wave / });
  if (await ledger.getAttribute('aria-expanded') !== 'true') await ledger.click();
  const region = first.getByRole('region', { name: /^Commits in Wave / });
  await region.waitFor();
  assert.equal(await ledger.getAttribute('aria-expanded'), 'true');
  const links = await region.locator('a.be-commit-link').evaluateAll(items => items.map(item => item.href));
  assert.deepEqual(links, feed.chapters[0].commits.map(commit => commit.commitUrl));
  if (quote) assert.ok((await first.locator('blockquote p').textContent()).includes(quote), `${feed.chapters[0].id}: recovered literal excerpt`);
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
    await opening(page, '01-desktop-essay.png');
    await inspectAtlas(page, feed, true);
    await strategyFlow(page, feed, true);
    await deliveryCycle(page, feed, '10-delivery-cycle.png');
    await exploreMetrics(page);
    const analysis = await providerCoverage(page, feed, true);
    await volumeControls(page, feed, 'desktop');
    await promptControls(page, analysis, feed);
    await recoverChronicle(page, feed);
    await noOverflow(page);
    assert.equal(captures.get(desktop).attempts, 1, 'Interactions reuse the already loaded immutable capture.');

    const phone = await context(browser, { viewport: { width: 320, height: 568 }, hasTouch: true,
      isMobile: true, deviceScaleFactor: 1, colorScheme: 'dark' });
    const mobile = await phone.newPage();
    await open(mobile);
    await noOverflow(mobile);
    await opening(mobile, '06a-phone-opening.png');
    await inspectAtlas(mobile, feed);
    await strategyFlow(mobile, feed);
    await deliveryCycle(mobile, feed, '10b-phone-cycle.png');
    await chooseWave(mobile, feed.chapters[0], true);
    await screenshot(mobile, '06b-phone-chronicle.png', '#chronicle-detail');
    await screenshot(mobile, '06c-phone-foundations.png', '#ratchet');
    await exploreMetrics(mobile);
    await providerCoverage(mobile, feed);
    await volumeControls(mobile, feed, 'phone');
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
    await inspectAtlas(fixturePage, fixture.dataset);
    await strategyFlow(fixturePage, fixture.dataset);
    const fixtureReceipts = [...cycleObservations(fixture.dataset).values()];
    assert.ok(fixtureReceipts.some(row => row.open < row.request) && fixtureReceipts.some(row => row.next === null),
      'The fixture exercises a pre-open PR and an unobserved next request.');
    await deliveryCycle(fixturePage, fixture.dataset);
    await exploreMetrics(fixturePage);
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
    await volumeControls(fixturePage, fixture.dataset);
    await recoverChronicle(fixturePage, fixture.dataset, fixture.quote);
    await noOverflow(fixturePage);
    assert.equal(captures.get(synthetic).attempts, 2, 'Recovered fixture remains cached across all interactions.');
    assert.deepEqual(exceptions, []);
    console.log(JSON.stringify({ strategicWaves: feed.chapters.length, promptingPatterns: feed.operator.habits.length,
      strategy: 'visible chronicle, chapter/quote selection, public receipts, measured ratchets',
      metrics: 6, sources: analysis.providers.map(source => ({ provider: source.provider, prompts: source.prompts })),
      linkedDeliveries: analysis.deliveries.length, volume: 'local clock hours, quarter-hour totals, keyboard and touch',
      trace: 'prompt/merge/report/observed end', syntheticClaude: 2, recovery: 'capture retry and empty chronicle filter',
      phone: '320x568', reducedMotion: true, pageErrors: exceptions.length }));
  } finally {
    await Promise.allSettled(contexts.map(item => item.close()));
    await browser.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
