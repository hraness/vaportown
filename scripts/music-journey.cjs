const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const pw = require(process.env.VAPOR_PLAYWRIGHT || 'playwright-core');
const engine = process.env.VAPOR_BROWSER || 'chromium';
const base = (process.env.VAPOR_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
const output = process.env.RA_WALK_DIR;
const oldTake = '/music/v1.ATEAAAAEAAAEJMhyzgAgfgx0AiDeaJkB.yoWSDc52dZLK_QUbVQRQQWyUMT8a7WnWC7CzYXX2Tkk';

async function observe(context) {
  await context.addInitScript(() => {
    const count = key => sessionStorage.setItem(key, Number(sessionStorage.getItem(key)) + 1);
    const audioClose = AudioContext.prototype.close;
    AudioContext.prototype.close = function () { count('closedAudio'); return audioClose.call(this); };
    const terminate = Worker.prototype.terminate;
    Worker.prototype.terminate = function () { count('closedWorkers'); return terminate.call(this); };
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (destination, ...args) {
      if (destination === this.context.destination && !window.musicAnalyser) {
        window.musicAnalyser = this.context.createAnalyser();
        connect.call(this, window.musicAnalyser);
      }
      return connect.call(this, destination, ...args);
    };
    const getExtension = WebGL2RenderingContext.prototype.getExtension;
    const seen = new WeakSet();
    WebGL2RenderingContext.prototype.getExtension = function (name) {
      const extension = getExtension.call(this, name);
      if (name === 'WEBGL_lose_context' && extension && !seen.has(extension)) {
        seen.add(extension);
        const lose = extension.loseContext.bind(extension);
        extension.loseContext = () => { count('closedGraphics'); return lose(); };
      }
      return extension;
    };
  });
}

async function tap(page, id) {
  const control = typeof id === 'string' ? page.locator('#' + id) : id;
  const b = await control.boundingBox();
  assert.ok(b?.width && b?.height, 'Missing control ' + id);
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}
async function ready(page, model = 'ready') {
  try {
    await page.waitForSelector('#field[data-graphics="ready"][data-model="' + model + '"]', {timeout: 30000});
  } catch (error) {
    const state = await page.evaluate(() => [location.href, document.title, document.querySelector('#field')?.dataset, document.getElementById('status')?.textContent]);
    throw new Error('Score failed to open: ' + JSON.stringify(state), {cause: error});
  }
}
async function image(page, name) {
  if (!output) return;
  await fs.mkdir(output, {recursive: true});
  await page.screenshot({path: path.join(output, name)});
}
async function play(page) {
  await tap(page, 'play');
  await page.waitForSelector('#field[data-playing="true"]');
  const peak = await page.waitForFunction(() => {
    if (!window.musicAnalyser) return false;
    const pcm = new Float32Array(window.musicAnalyser.fftSize);
    window.musicAnalyser.getFloatTimeDomainData(pcm);
    const peak = Math.max(...pcm.map(Math.abs));
    return peak > .001 && peak;
  }, undefined, {timeout: 20000});
  return await peak.jsonValue();
}

async function run() {
  const browser = await pw[engine].launch(engine === 'chromium' ? {
    executablePath: process.env.VAPOR_CHROMIUM || pw.chromium.executablePath(),
    args: ['--mute-audio', '--use-gl=angle', '--use-angle=metal'],
  } : {});
  try {
    const context = await browser.newContext({viewport: {width: 1280, height: 800}, acceptDownloads: true});
    await observe(context);
    const urls = [], exceptions = [];
    await context.route('**/*', route => {
      const u = new URL(route.request().url());
      urls.push(u);
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        if (u.origin !== new URL(base).origin) return route.abort();
      }
      return route.continue();
    });
    const page = await context.newPage();
    page.on('pageerror', e => { exceptions.push(e.message); console.error(e.message); });
    await page.goto(base);
    await page.getByRole('navigation', {name: 'Primary navigation'}).getByRole('button', {name: 'Music', exact: true}).waitFor();
    assert.equal(urls.filter(u => u.pathname.startsWith('/music-assets/')).length, 0);
    await page.getByRole('navigation', {name: 'Primary navigation'}).getByRole('button', {name: 'Music', exact: true}).click();
    await ready(page);
    assert.match(page.url(), /\/music\/v16\./);
    assert.equal(await page.title(), 'Vapor Music · Vapor Town');
    assert.match(await page.locator('#field').getAttribute('data-arrangement'),
      /^(phase|nocturne|breakbeat|dialogue|chorale|counterpoint)$/);
    const grain = await page.evaluate(async () => {
      const app = new URL(document.querySelector('script[data-player]').dataset.player, location.href);
      const {barEffects, effectReader, parameterCount} = await import(new URL('effect-moves.mjs', app));
      const {createBar} = await import(new URL('../../score.mjs', app));
      const hit = {voice: 6, instrument: 'drum-kit', pitch: 38, velocity: 71, length: .1, at: 0};
      const bar = createBar({notes: [{...hit, grain: {motion: 'reverse', seed: 8, amount: .4}},
        {...hit, at: .25}]});
      const memory = new Map(), event = barEffects(bar, 0, memory);
      const first = event.events.find(e => e.column === 8);
      const read = effectReader();
      const active = time => read(event, time).values.has(first.slot);
      return [first.touched, first.from, active(0), active(.25 * 60 / bar.qpm),
        active(first.until + .01), parameterCount(15), parameterCount(16)];
    });
    assert.deepEqual(grain, [true, 0, true, true, false, 8, 9]);
    assert.deepEqual(await page.locator('#field').evaluate(el =>
      ['blend', 'harmony', 'density', 'atmosphere'].map(id => el.dataset[id])), ['3','3','3','1']);
    await tap(page, page.locator('#styles button').last());
    await page.waitForSelector('#field[data-blend="4"]');
    const peak = await play(page);
    await page.waitForSelector('#field[data-worker-zones]:not([data-worker-zones="0"])');
    await image(page, '01-playing.png');
    await tap(page, 'play');
    await page.waitForSelector('#field[data-playing="false"]');
    await tap(page, 'legend');
    await page.waitForFunction(() => !document.getElementById('midi').hidden);
    const signed = new URL(page.url()).pathname;
    const expected = await page.evaluate(async source => {
      const entry = new URL('../../score.mjs', new URL(document.querySelector('script[data-player]').dataset.player, location.href));
      const {readAddress, Score, midiFile} = await import(entry.href);
      const take = await readAddress(source), score = Score.fromAddress(take);
      const bars = take.entries.length ? take.entries.flatMap(instruction => score.playEntry(instruction)) : score.pair();
      const bytes = midiFile(bars);
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join('');
    }, signed);
    const downloadEvent = page.waitForEvent('download');
    await tap(page, 'midi');
    const file = await downloadEvent;
    const midi = await fs.readFile(await file.path());
    assert.equal(midi.toString('ascii', 0, 4), 'MThd');
    assert.equal(createHash('sha256').update(midi).digest('hex'), expected);
    await tap(page, 'history');
    const transfer = page.getByRole('link', {name: 'Import history'});
    await transfer.waitFor();
    await image(page, '02-history.png');
    await transfer.click();
    await page.waitForURL('**/music/transfer');
    assert.equal(await page.locator('a[href="https://portal.toys/music/transfer"]').count(), 1);
    const disposed = await page.evaluate(() => ['closedAudio', 'closedWorkers', 'closedGraphics'].map(key => Number(sessionStorage.getItem(key))));
    assert.ok(disposed[0] >= 1 && disposed[1] >= 2 && disposed[2] >= 1, 'Disposed audio, workers, graphics: ' + disposed);
    await page.goBack();
    await ready(page);
    assert.equal(new URL(page.url()).pathname, signed);
    assert.equal(await page.locator('#field').getAttribute('data-blend'), '4');
    await tap(page, 'newscore');
    await page.waitForURL(url => url.pathname.startsWith('/music/v16.') && url.pathname !== signed);
    await ready(page);
    assert.equal(await page.locator('#field').getAttribute('data-blend'), '4');
    await page.getByRole('link', {name: 'Vapor Town', exact: true}).click();
    await page.waitForURL(base + '/');
    const phone = await browser.newContext({viewport: {width: 320, height: 568}, hasTouch: true, deviceScaleFactor: 1});
    await observe(phone);
    await phone.route('**/models/*.bin', route => route.abort());
    const mobile = await phone.newPage();
    await mobile.goto(base + oldTake);
    await ready(mobile, 'offline');
    assert.equal(await mobile.locator('#field').getAttribute('data-arrangement'), null);
    assert.equal(new URL(mobile.url()).pathname, oldTake);
    const offlinePeak = await play(mobile);
    await tap(mobile, 'play');
    await mobile.waitForSelector('#field[data-playing="false"]');
    await tap(mobile, 'legend');
    await mobile.waitForSelector('#legend[aria-expanded="true"]');
    await image(mobile, '03-phone.png');
    await phone.unroute('**/models/*.bin');
    await tap(mobile, 'retry');
    await ready(mobile);
    await mobile.goto(base + oldTake.slice(0, -2) + 'xx');
    await mobile.getByRole('link', {name: 'Open a new score'}).waitFor();
    await image(mobile, '04-recovery.png');
    await mobile.getByRole('link', {name: 'Open a new score'}).click();
    await ready(mobile);
    assert.equal(await mobile.locator('#field').getAttribute('data-blend'), '3');
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 320);
    await image(mobile, '05-mobile-rack.png');
    const restoredScore = new URL(mobile.url()).pathname;
    await phone.route('**/runtime/musicbox/app.mjs', route => route.abort());
    await mobile.reload();
    await mobile.getByRole('button', {name: 'Reload score'}).waitFor();
    await phone.unroute('**/runtime/musicbox/app.mjs');
    await mobile.getByRole('button', {name: 'Reload score'}).click();
    await ready(mobile);
    assert.equal(new URL(mobile.url()).pathname, restoredScore);
    assert.deepEqual(urls.filter(u => u.hostname.endsWith('portal.toys')), []);
    assert.deepEqual(exceptions, []);
    assert.ok(urls.some(u => u.pathname.endsWith('/three.mjs')));
    console.log(JSON.stringify({engine, peak, offlinePeak, midiBytes: midi.length, disposed, model: 'online/offline/recovered', phone: '320x568'}));
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
