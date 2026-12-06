// The Vapor Music journey: a link is a piece of music. Open one, hear it, watch it
// grow, edit it, and recover from a link with nothing in it.
//
//   VAPOR_URL=http://127.0.0.1:PORT node scripts/music-journey.cjs
//
// Runs the project's pinned Playwright Chromium with real WebGL and real audio
// synthesis (output muted). Checkpoint pictures go to RA_WALK_DIR.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const pw = require(process.env.VAPOR_PLAYWRIGHT || 'playwright-core');
const {resolvePinnedBrowserPath, pinnedChromiumLaunchOptions} = require('./buildlog-browser.cjs');

const base = (process.env.VAPOR_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
const output = process.env.RA_WALK_DIR;
const software = process.platform === 'linux' || process.env.VAPOR_SOFTWARE_WEBGL === '1';
// Twelve seconds: long enough to hear, short enough that autoplay has to act at once.
const short = '/music/v19.Short-Walk/tempo=120/keys:epiano/bass:sub/A=chords:C,Am,F,G;keys:x---;bass:1---/B=A;chords:F,G;keys:x-x-';
const signed = '/music/v1.ATEAAAAEAAAEJMhyzgAgfgx0AiDeaJkB.yoWSDc52dZLK_QUbVQRQQWyUMT8a7WnWC7CzYXX2Tkk';

// Count what a page gives back when it is left, and tap the master output so sound can be measured while muted.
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

const field = (page, name) => page.locator('#field').getAttribute('data-' + name);
const score = page => page.evaluate(() => decodeURI(location.pathname).slice('/music/'.length));
async function ready(page) {
  try { await page.waitForSelector('#field[data-graphics="ready"]', {timeout: 30000}); }
  catch (error) {
    const state = await page.evaluate(() => [location.href, document.title, {...document.querySelector('#field')?.dataset}, document.getElementById('unavailable')?.textContent]);
    throw new Error('The player did not open: ' + JSON.stringify(state), {cause: error});
  }
}
async function tap(page, id) {
  const control = page.locator('#' + id), box = await control.boundingBox();
  assert.ok(box?.width && box?.height, 'Missing control ' + id);
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
}
async function pick(page, id, query, label, touch = false) {
  const trigger = page.locator('[data-select-for="' + id + '"]');
  if (touch) await trigger.tap(); else await trigger.click();
  const input = page.getByRole('combobox');
  await input.fill(query);
  const option = page.getByRole('option', {name: label, exact: true});
  await option.waitFor();
  if (touch) await option.tap(); else await input.press('Enter');
  await input.waitFor({state: 'hidden'});
}
async function editorAtTitle(page) {
  await page.waitForFunction(() => {
    const scroller = document.querySelector('.cm-scroller'), first = document.querySelector('.cm-line');
    if (!first || !scroller) return false;
    const box = first.getBoundingClientRect(), frame = scroller.getBoundingClientRect();
    return scroller.scrollTop === 0 && scroller.scrollLeft === 0 && first.textContent.startsWith('v19.') &&
      box.y >= frame.y && box.y < frame.y + 24 && scroller.scrollWidth <= scroller.clientWidth + 1;
  });
}
async function image(page, name) {
  if (!output) return;
  await fs.mkdir(output, {recursive: true});
  await page.screenshot({path: path.join(output, name)});
}
/** The loudest sample at the master output right now, once there is one. */
async function sounding(page) {
  const peak = await page.waitForFunction(() => {
    if (!window.musicAnalyser) return false;
    const pcm = new Float32Array(window.musicAnalyser.fftSize);
    window.musicAnalyser.getFloatTimeDomainData(pcm);
    const peak = Math.max(...pcm.map(Math.abs));
    return peak > .001 && peak;
  }, undefined, {timeout: 20000, polling: 50});
  return peak.jsonValue();
}
const time = page => field(page, 'time').then(Number);
const until = (page, seconds, timeout = 40000) => page.waitForFunction(t => Number(document.getElementById('field').dataset.time) >= t, seconds, {timeout});
/** The roll has drawn something other than its background. */
async function drawn(page) {
  const shot = await page.locator('#field').screenshot(), {width, height, colours} = await page.evaluate(async bytes => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], {type: 'image/png'}));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const {data} = context.getImageData(0, 0, bitmap.width, bitmap.height), colours = new Set();
    for (let i = 0; i < data.length; i += 4 * 97) colours.add((data[i] >> 4) << 8 | (data[i + 1] >> 4) << 4 | data[i + 2] >> 4);
    return {width: bitmap.width, height: bitmap.height, colours: colours.size};
  }, [...shot]);
  assert.ok(width > 200 && height > 200 && colours > 12, `The roll looks empty (${colours} colours)`);
  return colours;
}

/** How much of the road ahead (the upper part of the roll) has notes on it, as a fraction of its pixels. */
async function ahead(page) {
  const shot = await page.locator('#field').screenshot();
  return page.evaluate(async bytes => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], {type: 'image/png'}));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height), context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const top = Math.round(bitmap.height * .15), rows = Math.round(bitmap.height * .4), {data} = context.getImageData(0, top, bitmap.width, rows);
    let lit = 0;
    for (let i = 0; i < data.length; i += 4) if (Math.max(data[i], data[i + 1], data[i + 2]) > 110) lit++;
    return lit / (data.length / 4);
  }, [...shot]);
}

async function launchMusicBrowser() {
  const manifest = JSON.parse(await fs.readFile(path.join(path.dirname(require.resolve('playwright-core/package.json')), 'browsers.json'), 'utf8'));
  const chromium = manifest.browsers.find(entry => entry.name === 'chromium');
  const executablePath = await resolvePinnedBrowserPath(pw.chromium.executablePath(), [chromium.revision, ...Object.values(chromium.revisionOverrides || {})]);
  const launch = pinnedChromiumLaunchOptions();
  const browser = await pw.chromium.launch({
    ...launch, executablePath,
    args: [...launch.args, '--autoplay-policy=no-user-gesture-required',
      ...(software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-gl=angle', '--use-angle=metal'])],
  });
  console.log(JSON.stringify({browser: browser.version(), executablePath, software}));
  return browser;
}

async function run() {
  const browser = await launchMusicBrowser();
  const exceptions = [], foreign = [];
  const watch = async context => {
    await observe(context);
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (/^https?:$/.test(url.protocol) && url.origin !== new URL(base).origin) { foreign.push(url.href); return route.abort(); }
      return route.continue();
    });
  };
  try {
    const context = await browser.newContext({viewport: {width: 1280, height: 800}, acceptDownloads: true});
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(base).origin});
    await watch(context);
    const page = await context.newPage();
    page.on('pageerror', error => { exceptions.push(error.message); console.error(error.message); });

    // 1. Music from the site's navigation: a new piece, written here, with its link in the address bar.
    await page.goto(base + '/studio');
    const musicLink = page.locator('a[href="/music"]').filter({hasText: 'Open Vapor Music'}).first();
    try { await musicLink.click({timeout: 15000}); }
    catch (error) {
      throw new Error('Studio entry unavailable: ' + (await page.locator('body').innerText()).slice(0, 500), {cause: error});
    }
    await ready(page);
    await page.waitForURL(url => url.pathname.startsWith('/music/v19.'));
    await tap(page, 'history');
    assert.equal(await page.locator('#heard-tracks li').count(), 0, 'Simply opening a piece is not a listen');
    await tap(page, 'close-history');
    const first = await score(page);
    assert.equal(await field(page, 'score'), first, 'The address is the score');
    assert.ok(Number(await field(page, 'notes')) > 20);
    const parts = await page.locator('#parts button').count();
    assert.ok(parts >= 1, 'Every part is named in the legend');
    assert.ok((await page.locator('#title').textContent()).trim().length > 1);
    await tap(page, 'play');
    await page.waitForSelector('#field[data-playing="true"]');
    const peak = await sounding(page);
    await until(page, 2.5);
    await page.locator('#live-score[data-playing="true"] .live-line').first().waitFor();
    const meter = await page.locator('.live-meter').innerText();
    await page.waitForFunction(before => document.querySelector('.live-meter').textContent !== before, meter);
    await page.locator('.live-sounding .live-heard').first().waitFor();
    assert.ok(await page.locator('.live-code mark').count() > 0);
    for (const centers of await page.locator('.live-line').evaluateAll(rows => rows.map(row =>
      [...row.children].map(el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; })))) {
      assert.ok(Math.max(...centers) - Math.min(...centers) < 1, 'Pattern, part and sounding note share a center');
    }
    const colours = await drawn(page);
    // Every part that is sounding says so, and names the effects on it.
    assert.ok(await page.locator('#parts button:not(.resting)').count() >= 1);
    assert.ok(await page.locator('.words .scene').count() >= 1, 'Scenes are named on the roll');
    assert.ok(await page.locator('.words .pad').count() + await page.locator('.words .chord').count() >= 1);
    await image(page, '01-playing.png');
    // Selecting a part dims the others; selecting it again brings them back.
    await page.locator('#parts button').first().click();
    assert.equal(await page.locator('#parts button[aria-pressed="true"]').count(), 1);
    await page.locator('#parts button').first().click();
    assert.equal(await page.locator('#parts button[aria-pressed="true"]').count(), 0);
    await tap(page, 'play');
    await page.waitForSelector('#field[data-playing="false"]');
    const paused = await time(page), pausedMeter = await page.locator('.live-meter').innerText();
    await page.waitForTimeout(400);
    assert.equal(await time(page), paused, 'Pause holds the clock');
    assert.equal(await page.locator('.live-meter').innerText(), pausedMeter, 'The notation holds with the music');

    // Change the recipe on the desk, audition a generation and keep it under a new name.
    const rhythm = page.locator('[data-select-for="style"]');
    await rhythm.focus();
    await rhythm.press('Enter');
    const filter = page.getByRole('combobox', {name:'Rhythm & tempo'});
    await filter.fill('zzzzzz');
    await page.getByText('No matching options', {exact:true}).waitFor();
    await filter.press('Escape');
    assert.equal(await rhythm.evaluate(el => el === document.activeElement), true);
    await pick(page, 'style', 'lfi', 'Lo-fi');
    await pick(page, 'cross', 'ctyp', 'City pop');
    assert.equal(await score(page), first, 'Choosing the next recipe leaves the current score in place');
    await tap(page, 'newscore');
    await page.waitForSelector('#field[data-playing="true"]');
    await until(page, 1);
    const mix = await score(page);
    assert.match(await page.locator('.live-write summary').innerText(), /Engine wrote Lo-fi × City pop/);
    assert.notEqual(mix, first);
    assert.match(mix, /drums:klofi/);
    assert.match(mix, /lead:(glide|sax|saw|voice)/);
    assert.equal(await page.locator('#recipe').textContent(), 'Lo-fi × City pop');
    assert.equal(new URL(page.url()).searchParams.get('mix'), 'lofi.citypop');
    await tap(page, 'rename');
    await page.locator('#piece-name').fill('Midnight cassette');
    const clockBeforeRename = await time(page);
    await tap(page, 'save-name');
    await page.waitForURL(url => url.pathname.startsWith('/music/v19.Midnight-cassette/'));
    assert.ok(await time(page) >= clockBeforeRename, 'Naming a piece preserves the playhead');
    const named = page.url();
    assert.equal((await score(page)).split('/').slice(1).join('/'), mix.split('/').slice(1).join('/'));
    await tap(page, 'share');
    await page.waitForFunction(() => document.getElementById('status').textContent === 'Link copied');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), named);
    await page.reload();
    await ready(page);
    assert.equal(await page.locator('#cross').inputValue(), 'citypop');
    await tap(page, 'history');
    assert.equal(await page.locator('#heard-tracks li').count(), 2);
    assert.match(await page.locator('#heard-tracks li').first().innerText(), /Midnight cassette[\s\S]*Lo-fi × City pop/);
    await image(page, '09-history.png');
    await page.locator('#heard-tracks li button').last().click();
    await page.waitForURL(url => decodeURI(url.pathname).endsWith(first));
    await page.waitForSelector('#field[data-playing="true"]');
    // Random rhythm still honors an explicit harmony source.
    await pick(page, 'style', 'rnd', 'Random');
    await pick(page, 'cross', 'ctyp', 'City pop');
    await tap(page, 'newscore');
    await page.waitForURL(url => url.searchParams.get('mix')?.endsWith('.citypop') && !decodeURI(url.pathname).endsWith(first));
    assert.equal(await page.locator('#style').inputValue(), '');

    // 2. A short link with autoplay on: the piece is extended before it runs out, and the link grows with it.
    await page.goto(base + short);
    await ready(page);
    assert.equal(await score(page), short.slice('/music/'.length));
    assert.equal(await field(page, 'autoplay'), 'true');
    assert.equal(await field(page, 'scenes'), '2');
    await tap(page, 'play');
    await page.waitForSelector('#field[data-grown]', {timeout: 15000});
    const grown = await score(page), written = await field(page, 'grown');
    assert.ok(grown.startsWith('v19.Short-Walk/') && grown.length > short.length - 7 && grown.includes('/' + written + '='), 'The new scene is in the link: ' + grown);
    assert.ok(Number(await field(page, 'scenes')) > 2);
    assert.ok(await page.locator('#timeline button.grown').count() >= 1, 'The timeline marks what autoplay wrote');
    await until(page, 12.6);
    assert.equal(await field(page, 'playing'), 'true', 'The music carries on past where the link used to end');
    assert.equal(await field(page, 'scene'), written);
    const grownPeak = await sounding(page);
    // What autoplay wrote is drawn on the road ahead, not only heard.
    const road = await ahead(page);
    assert.ok(road > .004, 'The new scene is on the roll: ' + road);
    assert.match(await page.locator('.live-write summary').innerText(), /Engine wrote/);
    await page.locator('.live-write summary').click();
    const edit = await page.evaluate(() => ({
      scene: document.querySelector('#field').dataset.grown,
      source: document.querySelector('.live-diff').textContent,
    }));
    assert.ok(edit.source.includes(edit.scene + '='), 'The latest edit contains the latest committed scene');
    await image(page, '02-autoplay.png');
    await page.locator('.live-write summary').click();

    // 3. Autoplay off: the same link plays to its written end and stops there.
    await page.locator('label[for="autoplay"], .switch').first().click();
    await page.waitForSelector('#field[data-autoplay="false"]');
    await page.goto(base + short);
    await ready(page);
    assert.equal(await field(page, 'autoplay'), 'false', 'The choice is remembered');
    await tap(page, 'play');
    await page.waitForSelector('#field[data-playing="true"]');
    await page.locator('#timeline button').last().click();      // jump to the last scene
    await until(page, 8.2);
    await page.waitForFunction(() => document.getElementById('next').textContent === 'Ends here', undefined, {timeout: 15000});
    await image(page, '03-ends.png');
    await page.waitForSelector('#field[data-playing="false"]', {timeout: 20000});
    assert.equal(await score(page), short.slice('/music/'.length), 'Nothing was added');
    assert.equal(await field(page, 'scenes'), '2');

    // Autoplay switched on with five seconds left: too late to join in passing, so the player takes back what it
    // had rendered past the end and the new scene still starts on its downbeat.
    await page.goto(base + short);
    await ready(page);
    await tap(page, 'play');
    await until(page, 7);
    await page.locator('.switch').first().click();
    await page.waitForSelector('#field[data-autoplay="true"][data-grown]', {timeout: 8000});
    const late = await field(page, 'grown');
    assert.ok(await time(page) < 11.5, 'The scene was written before the old ending');
    await until(page, 13);
    assert.equal(await field(page, 'playing'), 'true', 'The music carries on');
    assert.equal(await field(page, 'scene'), late);
    assert.ok(await sounding(page) > .01, 'The scene written late is heard');
    assert.ok(await time(page) < 16, 'The clock did not jump');
    await page.locator('.switch').first().click();
    await page.waitForSelector('#field[data-autoplay="false"]');
    await tap(page, 'play');
    await page.waitForSelector('#field[data-playing="false"]');
    await page.goto(base + short);                       // back to the link as it was written, autoplay off
    await ready(page);

    // A browser with its own language model is asked which way the piece goes; its answer is what gets written.
    const modelled = await browser.newContext({viewport: {width: 1280, height: 800}});
    await watch(modelled);
    await modelled.addInitScript(() => {
      window.musicPrompts = [];
      window.LanguageModel = {
        availability: async () => 'available',
        create: async () => ({prompt: async text => { window.musicPrompts.push(text); return 'I would take number 2.'; }, destroy() {}})
      };
    });
    const guided = await modelled.newPage();
    guided.on('pageerror', error => { exceptions.push(error.message); console.error(error.message); });
    await guided.goto(base + short);
    await ready(guided);
    await tap(guided, 'play');
    await guided.waitForSelector('#field[data-grown]', {timeout: 15000});
    const asked = await guided.evaluate(() => window.musicPrompts);
    assert.equal(asked.length, 1);
    assert.match(asked[0], /"Short Walk"[\s\S]*\n1\. \w+: [\s\S]*\n2\. (\w+): /);
    const second = /\n2\. (\w+): /.exec(asked[0])[1];
    assert.equal(await field(guided, 'chosen'), 'model');
    assert.match(await guided.locator('.live-write summary').innerText(), /Browser model chose/);
    assert.ok((await field(guided, 'grown')).startsWith(second), 'The model\u2019s choice was written: ' + await field(guided, 'grown') + ' for ' + second);
    assert.match(await guided.locator('#status').textContent(), /model chose/);
    await modelled.close();
    assert.equal(await field(page, 'grown'), null);

    // 4. The score is text. A slip is named as it is typed; a correction plays at once and becomes the link.
    await tap(page, 'edit');
    await page.waitForSelector('#editor:not([hidden])');
    const text = page.locator('#text'), original = await text.inputValue();
    assert.match(original, /^v19\.Short-Walk\ntempo=120\n/);
    assert.match(original, /\nA=chords:C,Am,F,G;\n {2}keys:x---;\n/, 'A scene is spread over lines, one part to a line');
    const source = page.getByRole('textbox', {name: 'Score text, one line per part or scene'});
    await page.locator('.cm-content .score-title').waitFor();
    await editorAtTitle(page);
    await source.fill('v19.Short-Walk\nkeys:epia');
    await source.press('Control+Space');
    await page.getByRole('option', {name: /epiano/}).first().waitFor();
    await source.press('Enter');
    assert.match(await text.inputValue(), /keys:epiano$/);
    await source.fill(original.replace('keys:epiano', 'keys:epianoo'));
    await page.waitForFunction(() => /epianoo/.test(document.getElementById('warnings').textContent));
    await page.getByRole('button', {name: /Line 3 .*epianoo/}).click();
    assert.equal(await page.evaluate(() => getSelection().toString()), 'epianoo');
    await image(page, '04-editor.png');
    const draft = await text.inputValue();
    await tap(page, 'close');
    await tap(page, 'edit');
    await editorAtTitle(page);
    assert.equal(await text.inputValue(), draft, 'Reopening retains unapplied edits');
    const pasted = base + short.replace('keys:epiano', 'keys:epianoo') + '?mix=lofi.citypop';
    await source.fill(pasted);
    await source.press('ControlOrMeta+Enter');
    await page.waitForURL(url => url.pathname === short.replace('keys:epiano', 'keys:epianoo'));
    await page.getByRole('button', {name: /Line 3 .*epianoo/}).waitFor();
    await source.fill(original.replace('tempo=120', 'tempo=96').replace('keys:epiano', 'keys:vibes'));
    await page.waitForFunction(() => !document.getElementById('warnings').children.length);
    await source.press('ControlOrMeta+Enter');
    await page.waitForURL(url => url.pathname.includes('/tempo=96/') && url.pathname.includes('/keys:vibes/'));
    await page.waitForSelector('#field[data-playing="true"]');
    assert.match(await page.locator('#meta').textContent(), /96 bpm/);
    assert.match(await page.locator('.live-write').textContent(), /Your edit[\s\S]*tempo=96/);
    const download = page.waitForEvent('download');
    await tap(page, 'midi');
    const midi = await fs.readFile(await (await download).path());
    assert.equal(midi.toString('ascii', 0, 4), 'MThd');
    await tap(page, 'copytext');
    await page.waitForFunction(() => document.getElementById('status').textContent === 'Link copied');
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await page.evaluate(() => location.href));
    await tap(page, 'close');
    // Back returns to the link as it was before the edit.
    await page.goBack();
    await page.waitForURL(url => url.pathname === short.replace('keys:epiano', 'keys:epianoo'));
    await page.goBack();
    await page.waitForFunction(expected => decodeURI(location.pathname) === expected, short);
    await page.waitForFunction(() => /120 bpm/.test(document.getElementById('meta').textContent));

    // 5. The guide: the language, a score to try, and the skill for an agent.
    await page.getByRole('link', {name: 'Docs', exact: true}).click();
    await page.waitForURL(base + '/music/docs');
    const released = await page.evaluate(() => ['closedAudio', 'closedWorkers', 'closedGraphics'].map(key => Number(sessionStorage.getItem(key))));
    assert.ok(released.every(n => n >= 1), 'Leaving the player releases audio, workers and graphics: ' + released);
    await page.waitForSelector('html[data-docs="ready"]', {timeout: 20000});
    for (const heading of ['The score language', 'Composing', 'Instruments']) assert.ok(await page.getByRole('heading', {name: new RegExp('^' + heading)}).count(), heading);
    await page.evaluate(() => { window.musicAnalyser = null; });
    await page.locator('#try-play').click();
    const docsPeak = await sounding(page);
    await page.locator('#try-play').click();
    assert.match(await page.locator('#try-open').getAttribute('href'), /^\/music\/v19\.First-Light\//);
    await page.locator('#copy-skill').click();
    await page.waitForFunction(() => document.getElementById('copy-skill').textContent === 'Copied');
    const skill = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(skill, /^---\nname: vapor-music\n/);
    assert.match(skill, /v19\./);
    await page.locator('.cm-content').fill(pasted);
    assert.equal(await page.locator('#try-open').getAttribute('href'), short.replace('keys:epiano', 'keys:epianoo'));
    await page.locator('#try-warnings button').filter({hasText: 'epianoo'}).waitFor();
    await page.locator('#try-play').click();
    await page.waitForFunction(() => document.querySelector('#try-play').textContent === 'Stop');
    await page.locator('#try-play').click();
    await pick(page, 'try-example', 'glss', 'Glass Hours');
    assert.match(await page.locator('#try-open').getAttribute('href'), /Glass-Hours/);
    await page.locator('.cm-content .score-title').filter({hasText:'Glass-Hours'}).waitFor();
    await image(page, '05-docs.png');
    await page.locator('#try-open').click();
    await ready(page);
    assert.match(await score(page), /^v19\.Glass-Hours\//);

    // 6. Recovery, on a phone: a link with no music in it is shown as text with what is wrong, and New still works.
    const phone = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true, deviceScaleFactor: 2});
    await watch(phone);
    const mobile = await phone.newPage();
    mobile.on('pageerror', error => { exceptions.push(error.message); console.error(error.message); });
    const lost = '/music/v19.Lost-Song/tempo=100/keys:piano';
    await mobile.goto(base + lost);
    await ready(mobile);
    await mobile.waitForSelector('#editor:not([hidden])');
    assert.equal(await field(mobile, 'silent'), 'true');
    assert.equal(decodeURI(new URL(mobile.url()).pathname), lost, 'A damaged link is left as it was written');
    assert.match(await mobile.locator('#warnings').textContent(), /no scenes/);
    assert.match(await mobile.locator('#text').inputValue(), /keys:piano/);
    await image(mobile, '06-recovery.png');
    await mobile.locator('.cm-content').fill('v19.Lost-Song\ntempo=100\nkeys:piano\nA=chords:C,F;\n  keys:x---');
    await tap(mobile, 'apply');
    await mobile.waitForSelector('#field[data-silent="false"][data-playing="true"]');
    await sounding(mobile);
    await tap(mobile, 'close');
    await pick(mobile, 'style', 'ambnt', 'Ambient', true);
    await pick(mobile, 'cross', 'sam', 'Same', true);
    await tap(mobile, 'newscore');
    await mobile.waitForURL(url => url.pathname.startsWith('/music/v19.') && !url.pathname.includes('Lost-Song'));
    await mobile.waitForSelector('#field[data-playing="true"]');
    await until(mobile, 1.5);
    assert.equal(await mobile.evaluate(() => document.documentElement.scrollWidth), 390, 'Nothing spills off a phone');
    await drawn(mobile);
    assert.equal(await mobile.locator('#recipe').textContent(), 'Ambient');
    await image(mobile, '07-phone.png');
    await mobile.setViewportSize({width: 320, height: 640});
    const fit = await mobile.locator('#reroll').evaluate(form => Array.from(form.elements).every(control => {
      const box = control.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
    }));
    assert.ok(fit, 'Both style controls and reroll fit a 320px phone');
    await tap(mobile, 'history');
    assert.ok(await mobile.locator('#heard-tracks li').count() >= 2);
    await tap(mobile, 'close-history');
    await image(mobile, '10-narrow.png');
    await tap(mobile, 'edit');
    const mobileSource = mobile.locator('.cm-content');
    await mobileSource.waitFor();
    const stretched = 'v19.Long-Patterns\n' + 'A=chords:C;keys:' + 'x---'.repeat(64) + ';\n  keys:x---'.repeat(25);
    await mobileSource.fill(stretched);
    await tap(mobile, 'close');
    await tap(mobile, 'edit');
    await editorAtTitle(mobile);
    assert.equal(await mobile.locator('#text').inputValue(), stretched);
    await image(mobile, '11-editor-narrow.png');
    await tap(mobile, 'close');
    // An unavailable editing bundle still leaves an editable, playable score.
    if (await mobile.locator('#autoplay').isChecked()) await mobile.locator('.switch').first().click();
    await phone.route('**/open/editor-view.mjs', route => route.abort());
    await mobile.reload();
    await ready(mobile);
    await tap(mobile, 'edit');
    await mobile.locator('#text').fill(short.slice('/music/'.length));
    await tap(mobile, 'apply');
    await mobile.waitForURL(url => decodeURI(url.pathname) === short);
    await phone.unroute('**/open/editor-view.mjs');
    // The player itself fails to arrive: say so and offer to reload the same link.
    const kept = new URL(mobile.url()).pathname;
    await phone.route('**/open/app.mjs', route => route.abort());
    await mobile.reload();
    await mobile.getByRole('button', {name: 'Reload score'}).waitFor();
    await phone.unroute('**/open/app.mjs');
    await mobile.getByRole('button', {name: 'Reload score'}).click();
    await ready(mobile);
    assert.equal(new URL(mobile.url()).pathname, kept);

    // 7. A signed link from an earlier edition still opens the desk it was made on.
    await page.goto(base + signed);
    await page.waitForSelector('#field[data-graphics="ready"][data-model]', {timeout: 30000});
    assert.equal(new URL(page.url()).pathname, signed);
    assert.match(await page.locator('script[data-player]').getAttribute('data-player'), /\/runtime\/musicbox\/app\.mjs$/);
    await image(page, '08-signed.png');

    assert.deepEqual(exceptions, []);
    assert.deepEqual(foreign, [], 'The player asks nothing of any other site');
    console.log(JSON.stringify({peak, grownPeak, docsPeak, colours, road, parts, written, midiBytes: midi.length, released, phone: '390x844'}));
    await phone.close(); await context.close();
  } finally { await browser.close(); }
}
module.exports = {launchMusicBrowser, observe, ready, tap, sounding, image};
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
