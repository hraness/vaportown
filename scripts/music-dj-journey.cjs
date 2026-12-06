// The unmuted signal is measured before the pinned browser mutes its physical output.
const assert = require('node:assert/strict');
const {mkdtemp, writeFile, rm} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {launchMusicBrowser, observe, ready, sounding, image} = require('./music-journey.cjs');

const base = process.env.VAPOR_URL || 'http://127.0.0.1:5173';
const first = 'v19.Night-Bus/tempo=120/key=C/human=0/pad:warm/A=bars:16;chords:C;pad:x';
const cli = path.join(path.dirname(require.resolve('vapor-music/package.json')), 'bin/vapor-music.mjs');
const command = (args, input) => execFileSync(process.execPath, [cli, ...args], {input, encoding:'utf8'}).trim();

async function run() {
  const browser = await launchMusicBrowser(), dir = await mkdtemp(path.join(tmpdir(), 'vapor-dj-'));
  const context = await browser.newContext({viewport:{width:1100,height:780}});
  const errors = [];
  try {
    await observe(context);
    context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: new URL(base).origin});
    const owner = await context.newPage();
    await owner.goto(base + '/music/' + first); await ready(owner);
    if (await owner.locator('#autoplay').isChecked()) await owner.locator('.switch').click();
    await owner.locator('#play').click(); await sounding(owner);
    await owner.locator('#dj-open').click();
    await owner.locator('#dj-copy').click();
    await owner.getByText('Agent brief copied.', {exact:true}).first().waitFor();
    const brief = await owner.evaluate(async () => JSON.parse(await navigator.clipboard.readText()));
    assert.equal(brief.title, 'Night Bus'); assert.equal(brief.tempo, 120); assert.ok(brief.sessionId);
    const file = path.join(dir, 'brief.json'); await writeFile(file, JSON.stringify(brief));
    const generated = command(['new','--context',file,'--style','ambient','--seed','59']);
    const written = JSON.parse(command(['dj-context', generated]));
    assert.equal(written.tempo, brief.tempo); assert.equal(written.key, brief.key);
    // An agent-written compatible, sustained arrangement makes silence during a handoff measurable.
    const next = 'v19.Last-Train/tempo=' + brief.tempo + '/key=' + brief.key + '/human=0/pad:warm/bass:sub/B=bars:16;chords:C;pad:x;bass:1';
    const link = new URL(command(['submit','-','--context',file,'--id','train-1'], next));
    const target = base + link.pathname + link.search;
    await owner.evaluate(() => {
      const analyser = window.musicAnalyser, samples = new Float32Array(analyser.fftSize);
      window.djPeaks = [];
      window.djMeter = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        let peak = 0;
        for (const s of samples) peak = Math.max(peak, Math.abs(s));
        window.djPeaks.push(peak);
      }, 40);
    });
    const courier = await context.newPage();
    await courier.goto(target); await courier.locator('#dj-response[data-status=queued]').waitFor();
    assert.equal(await courier.evaluate(() => !!globalThis.vaporMusic || !!window.musicAnalyser), false);
    await owner.locator('#dj-up-next').filter({hasText:'Last Train'}).waitFor();
    await image(owner, '01-on-deck.png');
    const ack = await owner.evaluate(request => vaporMusic.submit(request), {
      version:1, sessionId:brief.sessionId, requestId:'train-1', score:next,
    });
    assert.equal(ack.status,'queued'); assert.equal(ack.plan.strategy,'blend'); assert.ok(ack.plan.duration >= 2);
    await courier.reload(); await courier.locator('#dj-response[data-status=queued]').waitFor();
    await image(courier,'02-receipt.png');
    await owner.waitForURL(url => url.pathname.startsWith('/music/v19.Last-Train/'), {timeout:35000});
    await owner.waitForFunction(() => Number(document.querySelector('#field').dataset.time) >= 1);
    assert.equal(await owner.locator('#field').getAttribute('data-playing'),'true');
    const meter = await owner.evaluate(() => {
      clearInterval(window.djMeter);
      return {count: djPeaks.length, minimum: Math.min(...djPeaks), maximum: Math.max(...djPeaks)};
    });
    assert.ok(meter.count > 8 && meter.minimum > .0001 && meter.maximum < 1.01, 'Sustained audio across the cue: ' + JSON.stringify(meter));
    await sounding(owner);
    await owner.locator('#dj-current').filter({hasText:'Last Train'}).waitFor();
    await image(owner,'03-mixed.png');

    const preview = await context.newPage();
    await preview.goto(base + new URL(generated).pathname); await ready(preview);
    assert.equal(await preview.locator('#field').getAttribute('data-playing'),'false');
    assert.equal((await preview.evaluate(() => vaporMusic.context())).sessionId,brief.sessionId);
    await preview.locator('#play').click();
    await owner.getByRole('button',{name:'Cancel mix'}).waitFor();
    assert.equal(await preview.evaluate(() => vaporMusic.playback.playing),false);
    await owner.getByRole('button',{name:'Cancel mix'}).click();
    await owner.locator('#dj-up-next').filter({hasText:'No track queued'}).waitFor();
    await owner.locator('#dj-close').click(); await owner.locator('#play').click();
    await owner.waitForSelector('#field[data-playing=false]');
    await courier.reload(); await courier.locator('#dj-response[data-status=stale]').waitFor();
    await image(courier,'04-ended-session.png');
    await preview.locator('#play').click(); await sounding(preview);
    const newBrief = await preview.evaluate(() => vaporMusic.context());
    assert.equal(newBrief.status,'active'); assert.notEqual(newBrief.sessionId,brief.sessionId);
    const blocked = await context.newPage();
    await blocked.addInitScript(() => Object.defineProperty(navigator, 'locks', {value:undefined}));
    await blocked.goto(base + '/music/' + first);
    await ready(blocked);
    await blocked.locator('#play').click();
    await blocked.locator('#status').filter({hasText:'reserve audio'}).waitFor();
    assert.equal(await blocked.evaluate(() => vaporMusic.playback.playing),false);
    await preview.close();
    await owner.locator('#play').click();
    await owner.waitForSelector('#field[data-playing=true]');
    assert.notEqual((await owner.evaluate(() => vaporMusic.context())).sessionId, newBrief.sessionId);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({strategy:ack.plan.strategy, overlap:ack.plan.duration, meter, errors}));
  } finally {
    await context.close(); await browser.close(); await rm(dir,{recursive:true,force:true});
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
