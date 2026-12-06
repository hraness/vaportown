const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {resolvePinnedBrowserPath, pinnedChromiumLaunchOptions} = require('./buildlog-browser.cjs');
const pw = require(process.env.VAPOR_PLAYWRIGHT || 'playwright-core');
const engine = process.env.VAPOR_BROWSER || 'chromium';
const base = (process.env.VAPOR_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
const output = process.env.RA_WALK_DIR;
const oldTake = '/music/v1.ATEAAAAEAAAEJMhyzgAgfgx0AiDeaJkB.yoWSDc52dZLK_QUbVQRQQWyUMT8a7WnWC7CzYXX2Tkk';
// Seed 8 with the recorded conductor decisions that resolve the minor ii–V to G.
const minorTake = '/music/v18.EggAAAAEBCsAAAAAAAAABAQrJAQrx_wcAAECASQEK1mJEQAfAAIkBCuz3zMAEQAMJAQrKCJXAAUAAyQEK6IdKAADAws.tNzNfl0s9zcvSxYgKGF1bH4mbxeKv_1CLvXLUhWa1j0';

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

async function fieldFixture(page, edition, seed, atmosphere) {
  return page.evaluate(async ({edition, seed, atmosphere}) => {
    const app = new URL(document.querySelector('script[data-player]').dataset.player, location.href);
    const {createScore, addressOf, midiFile} = await import(new URL('../../score.mjs', app));
    const {environmentRegions, createInstrument} = await import(new URL('../../sound.mjs', app));
    const score = createScore({edition, seed, blend: 3, harmony: 3, density: 3, atmosphere});
    const bars = [...score.nextPair(), ...score.nextPair()];
    let start = 0;
    const records = bars.map(bar => {
      const at = start;
      start += bar.beats * 60 / bar.qpm;
      return {bar, start: at};
    });
    const regions = environmentRegions(records);
    const path = (await addressOf(score.take())).replace('/musicbox/', '/music/');
    // The independent native render isolates the environmental channel, while
    // the real player below renders the original, complete signed performance.
    const ctx = new OfflineAudioContext(2, Math.ceil((start + .8) * 16000), 16000);
    const instrument = createInstrument(ctx);
    for (const {bar, start} of records) instrument.bar({...bar, notes: [], pedals: []}, start);
    const first = regions[0], inside = first && (first.start + Math.min(first.end, start)) / 2;
    const reading = first ? instrument.environmentAt(inside)[0] : null;
    const out = await ctx.startRendering(), pcm = out.getChannelData(0);
    const rms = time => {
      const offset = Math.round(time * out.sampleRate), length = Math.min(1600, pcm.length - offset);
      let sum = 0;
      for (let i = offset; i < offset + length; i++) sum += pcm[i] ** 2;
      return Math.sqrt(sum / length);
    };
    const body = first ? rms(inside) : rms(.3);
    instrument.close();
    const noField = bars.map(({environment, shoreSeed, ...bar}) => bar);
    const equalMidi = String(midiFile(bars)) === String(midiFile(noField));
    return {path, regions, body, reading, equalMidi};
  }, {edition, seed, atmosphere});
}

async function walkField(page) {
  const fixtures = [];
  for (const [edition, seed, atmosphere, kind] of [
    [17, 9, 3, 'brook'], [16, 3, 3, 'insects'], [16, 14, 3, 'wind'], [16, 12, 3, 'surf'],
    [15, 2, 3, 'shore'], [14, 2, 3, 'shore'], [13, 2, 3, 'shore'], [17, 9, 0], [17, 9, 4]
  ]) {
    const f = await fieldFixture(page, edition, seed, atmosphere);
    assert.ok(f.equalMidi);
    if (kind) {
      assert.equal(f.regions[0]?.kind, kind);
      assert.equal(f.reading?.kind, kind);
      assert.ok(f.reading.gain > 0 && f.body > .000005, JSON.stringify([edition, seed, f]));
    } else {
      assert.equal(f.regions.length, 0);
      assert.equal(f.body, 0);
    }
    fixtures.push(f);
  }
  const [brook, insects, , , shore] = fixtures;
  await page.goto(base + brook.path);
  await ready(page);
  const event = page.getByRole('button', {name: /^Brook, bar /}).first();
  await event.waitFor();
  assert.equal(await page.locator('#field').getAttribute('data-environment'), '');
  const lane = await event.boundingBox(), canvas = await page.locator('#field').boundingBox();
  let pitched = false;
  for (const dy of [15, 23, 32]) {
    for (const x of [.29, .45, .57, .70]) {
      await page.touchscreen.tap(canvas.x + canvas.width * x, lane.y - dy);
      if (/[A-G][#♭♯]?\d/.test(await page.locator('#note').textContent())) { pitched = true; break; }
    }
    if (pitched) break;
  }
  assert.ok(pitched, 'An exposed pitched note above the unpitched timeline can still be picked');
  await tap(page, event);
  await page.waitForSelector('#environment-events button[aria-pressed="true"]', {timeout: 4000});
  assert.match(await page.locator('#note').textContent(), /Brook, bar 2, beat .*seconds, pan .*right/);
  await image(page, '06-environment-score.png');
  await tap(page, event);
  await play(page);
  await page.waitForSelector('#field[data-environment="brook"]');
  const reading = await page.locator('#environment-readout').textContent();
  assert.match(reading, /Brook.*gain -\d+ dB.*right/);
  await image(page, '07-environment-mixer.png');
  await page.waitForSelector('#field[data-environment=""]');
  await tap(page, 'play');
  await page.waitForSelector('#field[data-playing="false"]');
  assert.match(await page.locator('#environment-readout').textContent(), /paused/i);
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Replay link in address bar'));
  const revision = new URL(page.url()).pathname;
  await page.reload();
  await ready(page);
  assert.equal(new URL(page.url()).pathname, revision);
  await page.goto(base + shore.path);
  await ready(page);
  assert.ok(await page.getByRole('button', {name: /^Shore wash, bar /}).count());
  await play(page);
  await page.waitForSelector('#field[data-environment="shore"]');
  assert.match(await page.locator('#environment-readout').textContent(), /Shore wash.*gain/);
  await page.goBack();
  await page.waitForURL(url => url.pathname === revision);
  await ready(page);
  assert.equal(new URL(page.url()).pathname, revision);
  assert.equal(await page.locator('#field').getAttribute('data-environment'), '');
  for (const rest of fixtures.slice(-2)) {
    await page.goto(base + rest.path);
    await ready(page);
    assert.equal(await page.locator('#environment-events button').count(), 0);
    await tap(page, 'environment-channel');
    await page.waitForFunction(() => document.getElementById('note').textContent.includes('Quiet'), undefined, {timeout: 4000});
  }
  await page.goto(base + insects.path);
  await ready(page);
  await page.setViewportSize({width: 480, height: 280});
  await page.waitForSelector('#field[data-viewport^="480x"]');
  for (const control of ['rack', 'environment-channel', 'harmony', 'atmosphere']) {
    const rect = await page.locator('#' + control).boundingBox();
    assert.ok(rect && rect.y >= 0 && rect.y + rect.height <= 280 && rect.x >= 0 && rect.x + rect.width <= 480, control);
  }
  await tap(page, 'environment-channel');
  await page.waitForFunction(() => document.getElementById('note').textContent.includes('Quiet'));
  await page.setViewportSize({width: 320, height: 568});
  return {reading, audible: fixtures.slice(0, 7).map(f => [f.reading.kind, Number(f.body.toFixed(6))]),
    rests: fixtures.slice(-2).map(f => f.body)};
}

async function walkMotif(desktop, signedPage) {
  const fixture = await signedPage.evaluate(async () => {
    const app = new URL(document.querySelector('script[data-player]').dataset.player, location.href);
    const {createScore, addressOf} = await import(new URL('../../score.mjs', app));
    const {performedDirections} = await import(new URL('player.mjs', app));
    const written = seed => createScore({edition: 17, seed, blend: 3, harmony: 3, density: 3, atmosphere: 1});
    const score = written(2), bars = Array.from({length: 4}, () => score.nextPair()).flat();
    const response = written(5).nextPair()[1];
    return {path: (await addressOf(score.take())).replace('/musicbox/', '/music/'),
      statements: [bars[0], bars[1], bars[2], bars[5], bars[6], bars[7], response].map(bar => performedDirections(bar).map(row => row.value))};
  });
  assert.deepEqual(fixture.statements, [['Introduce the theme'], [], ['Sequence the pitches'],
    ['Fragment the theme'], [], ['Interrupt the resolution'], ['Echo the previous theme']]);
  await desktop.goto(base + fixture.path);
  await ready(desktop);
  await tap(desktop, 'direction');
  await desktop.waitForFunction(() => document.getElementById('conductor').textContent.includes('Introduce the theme'));
  await play(desktop);
  await desktop.waitForFunction(() => document.getElementById('field').dataset.bar === '5' &&
    document.getElementById('conductor').textContent.includes('Fragment the theme') &&
    document.getElementById('conductor').textContent.includes('Predominant'), undefined, {timeout: 35000});
  await image(desktop, '08-phrase-direction.png');
  await desktop.waitForFunction(() => document.getElementById('field').dataset.bar === '7' &&
    document.getElementById('conductor').textContent.includes('Interrupt the resolution'), undefined, {timeout: 15000});
  await tap(desktop, 'play');
}

async function walkPop(desktop) {
  const fixtures = await desktop.evaluate(async () => {
    const entry = new URL(document.querySelector('script[data-player]').dataset.player, location.href);
    const {createScore, addressOf} = await import(new URL('../../score.mjs', entry));
    const {barEffects} = await import(new URL('effect-moves.mjs', entry));
    const make = async seed => {
      const score = createScore({edition: 18, seed});
      const bars = Array.from({length: 4}, () => score.nextPair()).flat();
      const fill = bars.find(bar => bar.notes.some(note => note.popRole === 'kit answer'));
      const toms = fill ? [...new Set(barEffects(fill, 0, new Map()).events
        .map(move => move.instrument).filter(name => /tom/i.test(name)))] : [];
      return {path: await addressOf(score.take()), family: bars[0].writing, toms};
    };
    return [await make(4), await make(16)];
  });
  for (const fixture of fixtures) {
    await desktop.goto(base + fixture.path);
    await ready(desktop);
    await desktop.waitForSelector('#field[data-arrangement="' + fixture.family + '"]');
    const roster = await desktop.locator('#mixer-roster').textContent();
    assert.match(roster, /Contour bass/);
    assert.ok(await play(desktop) > .001);
    if (fixture.family === 'city-pop') {
      assert.match(roster, /Bell electric piano/);
      await tap(desktop, 'direction');
      await desktop.waitForFunction(() => document.getElementById('conductor').textContent.includes('Tonic colour'));
      await image(desktop, '09-city-pop.png');
    } else {
      assert.match(roster, /Toms · Circuit kit/);
      assert.deepEqual(fixture.toms, ['Low tom', 'Low-mid tom']);
      await desktop.waitForFunction(() => document.getElementById('field').dataset.bar === '6',
        undefined, {timeout: 35000});
      await image(desktop, '10-electronic-kit.png');
    }
    await tap(desktop, 'play');
  }
  await desktop.goto(base + minorTake);
  await ready(desktop);
  const cadenceSymbols = await desktop.evaluate(async () => {
    const entry = new URL(document.querySelector('script[data-player]').dataset.player, location.href);
    const faces = await (await fetch(new URL('type.json', entry))).json();
    return faces.every(({glyphs}) => glyphs['ø'] && glyphs['♭']);
  });
  assert.ok(cadenceSymbols, 'The served score atlas must draw the half-diminished and flat signs');
  await tap(desktop, 'direction');
  await play(desktop);
  for (const [number, chord] of [[6, 'Aø7'], [7, 'D7♭9'], [8, 'Gm6/9']]) {
    await desktop.waitForFunction(([number, chord]) =>
      Number(document.getElementById('field').dataset.bar) + 1 === number &&
      document.getElementById('conductor').textContent.endsWith('. ' + chord),
      [number, chord], {timeout: 25000});
    if (number === 6) await image(desktop, '11-minor-cadence.png');
  }
  await tap(desktop, 'play');
}

async function run() {
  assert.ok(['chromium', 'webkit'].includes(engine));
  let options = {};
  if (engine === 'chromium') {
    const metadata = JSON.parse(await fs.readFile(path.join(path.dirname(require.resolve('playwright-core/package.json')), 'browsers.json')));
    const chromium = metadata.browsers.find(browser => browser.name === 'chromium');
    const executablePath = await resolvePinnedBrowserPath(pw.chromium.executablePath(), [chromium.revision, ...Object.values(chromium.revisionOverrides || {})]);
    const launch = pinnedChromiumLaunchOptions();
    options = {...launch, executablePath, args: [...launch.args, ...(process.platform === 'linux'
      ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-gl=angle', '--use-angle=metal'])]};
  }
  const browser = await pw[engine].launch(options);
  console.log(JSON.stringify({engine, version: browser.version(), executable: options.executablePath ?? pw[engine].executablePath()}));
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
    await page.goto(base + '/studio');
    await page.getByRole('link', {name: /Open Music desk/}).waitFor();
    assert.equal(urls.filter(u => u.pathname.startsWith('/music-assets/')).length, 0);
    // The site's Music link opens the text-score player. The desk that signed scores were made on starts here.
    await page.goto(base + '/music/legacy');
    await ready(page);
    assert.match(page.url(), /\/music\/v18\./);
    assert.equal(await page.title(), 'Vapor Music · Vapor Town');
    assert.match(await page.locator('#field').getAttribute('data-arrangement'),
      /^(phase|nocturne|breakbeat|dialogue|chorale|counterpoint|city-pop|electro-pop)$/);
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
    const guide = await context.newPage();
    try {
      await guide.goto(base + '/music/docs');
      await guide.locator('#try-play').click();
      await guide.getByRole('status').getByText('Pause the music in your other tab to play this example.').waitFor();
      assert.ok(await guide.evaluate(() => {
        const analyser = window.musicAnalyser;
        if (!analyser) return true;
        const pcm = new Float32Array(analyser.fftSize);
        analyser.getFloatTimeDomainData(pcm);
        return pcm.every(value => Math.abs(value) < .00001);
      }), 'The refused example has no audible samples.');
      assert.equal(await page.locator('#field').getAttribute('data-playing'), 'true', 'The signed desk keeps playing when its tab loses focus.');
      await image(guide, '01b-guide-audio-owner.png');
      await tap(page, 'play');
      await page.waitForSelector('#field[data-playing="false"]');
      await guide.locator('#try-play').click();
      await guide.waitForFunction(() => {
        if (!window.musicAnalyser) return false;
        const pcm = new Float32Array(window.musicAnalyser.fftSize);
        window.musicAnalyser.getFloatTimeDomainData(pcm);
        return pcm.some(value => Math.abs(value) > .001);
      });
      await tap(page, 'play');
      await page.locator('#status').getByText('Pause the music in your other tab to play this score.').waitFor();
      assert.equal(await page.locator('#field').getAttribute('data-playing'), 'false');
    } finally { await guide.close(); }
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
    await page.waitForURL(url => url.pathname.startsWith('/music/v18.') && url.pathname !== signed);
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
    const field = await walkField(mobile);
    await walkMotif(page, mobile);
    await walkPop(page);
    assert.deepEqual(urls.filter(u => u.hostname.endsWith('portal.toys')), []);
    assert.deepEqual(exceptions, []);
    assert.ok(urls.some(u => u.pathname.endsWith('/three.mjs')));
    console.log(JSON.stringify({engine, field, peak, offlinePeak, midiBytes: midi.length, disposed, model: 'online/offline/recovered', phone: '320x568'}));
  } finally {
    try { await Promise.all(browser.contexts().map(context => context.close())); }
    finally { await browser.close(); }
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
