// The player. The address is the score: it is read from the URL, played, drawn,
// and written back to the URL whenever the music grows.
import {check, generate, surprise, evolve, styles, styleNames, formatTrack, trackMidi, render, encodeWav, describeSound, describeBuses, sceneChanges} from '../index.mjs';
import {createPlayback} from '../audio/play.mjs';
import {enhanceSelect} from './search-select.mjs';
import {createRoll, cssColour} from './roll.mjs';
import {createDjDesk, receiveSubmission} from './dj-desk.mjs';
import {generateForContext, djContext} from '../track/dj.mjs';
import {randomSource} from '../compose/generate.mjs';
import {scoreEditor} from './editor.mjs';
import {createLibrary} from './library.mjs';
import {createLiveScore} from './live.mjs';
import {scoreFromAddress, asLines, asScore} from './text.mjs';

const $ = id => document.getElementById(id), canvas = $('field');
const root = '/music/', budget = 2000;                 // characters a piece may grow to before it is left to end
const store = {
  get auto() { try { return localStorage.getItem('vapor-music-autoplay') !== 'off'; } catch { return true; } },
  set auto(on) { try { localStorage.setItem('vapor-music-autoplay', on ? 'on' : 'off'); } catch { /* private mode */ } }
};
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
function say(message, onScore = false) {
  const status = $('status');
  status.textContent = message;
  status.dataset.onScore = String(onScore);
  clearTimeout(say.timer);
  say.timer = setTimeout(() => { status.textContent = ''; }, 4200);
}

let sourceEditor, dj, playAttempt = 0;
let shownSection = -1, lastTime = 0, mix = '', live, library, restartTimer;
let roll, playback, text = '', track = null, performance_ = null, sound = [], changes = [], sounding = [], focus = null, growing = null, grownAt = Infinity, disposed = false, silent = false, raf = 0;

/** Take a checked score as the current one and work out what a listener is told about it. */
function adopt(result, score) {
  text = score; track = result.track; performance_ = result.performance; sound = describeSound(performance_);
  const {sections, events, parts} = performance_;
  changes = sections.map((sec, i) => i ? sceneChanges(track, sections[i - 1].name, sec.name).filter(c => c.kind !== 'into').map(c => c.kind === 'harmony' ? 'new chords' : c.text) : []);
  sounding = sections.map(() => new Set());
  for (const e of events) sounding[e.section].add(parts[e.part].id);
  shownSection = -1;
}

// The musical text travels in the path. The optional recipe travels in the query
// so a shared or renamed generation can be explored with the same ingredients.
function readMix(value) {
  const names = (value || '').split('.');
  return names.length <= 2 && names.every(name => styleNames.includes(name)) ? names.join('.') : '';
}
const mixLabel = value => value ? value.split('.').map(name => styles[name].name).join(' × ') : '';
const mixFromLabel = label => readMix((label || '').split(' × ').map(part => styleNames.find(name => styles[name].name === part)).join('.'));
const recipePickers = [];
function previewRecipe() {
  const rhythm = styles[$('style').value], colour = styles[$('cross').value] || rhythm;
  const rhythmLine = rhythm ? rhythm.name + ' rhythm · ' + rhythm.tempo.join('–') + ' bpm' : 'Random rhythm & tempo';
  const harmonyLine = colour ? colour.name + ' harmony · ' + colour.space + ' reverb' : 'Harmony follows the rhythm style';
  $('ingredients').textContent = rhythmLine + ' / ' + harmonyLine;
}
function fresh({initial = false, play = false, push = false, related = false} = {}) {
  const seed = randomSeed(), picked = surprise(seed);
  let style = initial ? picked.style : $('style').value;
  const cross = initial ? picked.with : $('cross').value;
  if (!style) {
    style = picked.style;
    if (style === cross) {
      const others = styleNames.filter(name => name !== cross);
      style = randomSource(seed).pick(others);
    }
  }
  const recipe = [style, cross && style !== cross && cross].filter(Boolean).join('.');
  const options = {style, with: cross || undefined, seed};
  const score = related && playback.playing
    ? generateForContext(djContext(text, performance_, playback.time), options)
    : generate(options);
  if (play && playback.playing) {
    const answer = dj.queue(score, recipe, 'Generator', initial);
    if (answer.status !== 'queued') say(answer.reason);
    return;
  }
  const opened = open(score, {recipe, play, push, syncControls: initial});
  if (opened) live.generated(track, performance_, mixLabel(recipe));
  return opened;
}
function address(next, push = false) {
  const url = new URL(root + next, location.origin);
  if (mix) url.searchParams.set('mix', mix);
  if (location.href !== url.href) history[push ? 'pushState' : 'replaceState'](null, '', url.href);
}
function showTitle() {
  const title = track.title || 'Untitled';
  document.title = title + ' · Vapor Music';
  $('title').textContent = title;
}

/** Load a score: read it, draw it, hand it to the audio. Returns false (and says why) if it is not a score. */
function open(next, {push = false, play = false, recipe = '', syncControls = true, editing = false, mixed = null} = {}) {
  const keepDraft = mixed && $('text').value !== asLines(text);
  let result;
  try { result = mixed ?? check(next); } catch (error) { say(error.message); return false; }
  // A clean score is kept in its plainest spelling. One with something wrong is kept as it was written, so nothing typed is lost.
  adopt(result, result.warnings.length ? next : formatTrack(result.track));
  clearTimeout(restartTimer);
  grownAt = Infinity; growing = null; focus = null; lastTime = 0;
  live.clearWrite();
  delete canvas.dataset.chosen;
  delete canvas.dataset.grown;
  mix = readMix(recipe);
  const label = library.select(text, track, performance_, mixLabel(mix));
  mix ||= mixFromLabel(label);
  $('recipe').textContent = mixLabel(mix);
  if (syncControls) {
    const [style = '', cross = ''] = mix.split('.');
    $('style').value = style; $('cross').value = cross;
    for (const picker of recipePickers) picker.sync();
  }
  previewRecipe();
  address(text, push);
  roll.show(performance_); roll.focus(null);
  live.load(performance_, roll.colours().map(cssColour));
  showTitle();
  const first = performance_.sections[0];
  const buses = describeBuses(track);
  $('meta').textContent = [Math.round(track.tempo) + ' bpm', first?.keyLabel, track.by && 'by ' + track.by].filter(Boolean).join(' · ');
  // The key to the roll names this piece's own room and echo.
  $('key-rev').textContent = 'reverb smoke: ' + (buses.space?.type ?? 'hall');
  $('key-echo').textContent = 'echo repeats: ' + ({'4': 'quarter', '8': 'eighth', '8d': 'dotted eighth', '16': 'sixteenth', '4d': 'dotted quarter', '8t': 'eighth triplet', '4t': 'quarter triplet', '2': 'half'}[buses.echo?.time] ?? buses.echo?.time ?? 'eighth');
  drawParts(); drawTimeline();
  if (!keepDraft) {
    if (!editing || !sourceEditor.enhanced) showWarnings(result.warnings);
    sourceEditor.setSource(asLines(text), !editing);
  }
  fit();
  canvas.dataset.score = text; canvas.dataset.scenes = String(performance_.sections.length);
  if (track.auto?.some(p => p.name === 'off')) setAuto(false, false);
  // A link with no music in it yet is shown as text, with what is wrong, so it can be put right here.
  silent = !performance_.events.length;
  canvas.dataset.silent = String(silent);
  const wasPlaying = playback.playing;
  if (silent) {
    void pauseOwned();
    playback.text = null;
    $('now').textContent = 'Nothing plays yet'; $('next').textContent = '';
    editor(true);
    return true;
  }
  playback.text = text;
  if (!mixed) {
    playback.load(text, 0);
    if (play || wasPlaying) void playOwned();
  }
  dj.refresh(true);
  return true;
}

function drawParts() {
  const colours = roll.colours(), list = $('parts');
  list.replaceChildren(...performance_.parts.filter(part => !part.hidden).map(part => {
    const item = document.createElement('li'), button = document.createElement('button');
    button.type = 'button'; button.dataset.part = String(part.index); button.setAttribute('aria-pressed', 'false');
    button.style.setProperty('--part', cssColour(colours[part.index]));
    button.innerHTML = '<b></b><span></span><small></small>';
    button.children[1].textContent = part.id; button.title = part.name;
    button.onclick = () => {
      focus = focus === part.index ? null : part.index;
      roll.focus(focus);
      for (const other of list.querySelectorAll('button')) other.setAttribute('aria-pressed', String(Number(other.dataset.part) === focus));
    };
    item.append(button);
    return item;
  }));
}
// The words under each part's name: which effects are on it right now, in the roll's own vocabulary.
const effectNames = {lp: 'filter', hp: 'thin', drive: 'drive', crush: 'crush', cho: 'chorus', pha: 'phaser', fla: 'flanger', rotary: 'rotary', trem: 'tremolo',
  stut: 'stutter', duck: 'duck', rev: 'reverb', dly: 'echo', grain: 'cloud', wow: 'wow', apan: 'autopan'};
function describeParts(sectionIndex, playing) {
  for (const button of $('parts').querySelectorAll('button')) {
    const index = Number(button.dataset.part), part = performance_.parts[index], table = sound[index]?.[sectionIndex] ?? {};
    const slight = name => (name === 'rev' && Math.max(...table[name]) < 12) || (name === 'dly' && Math.max(...table[name]) < 8);
    const words = Object.keys(table).filter(name => effectNames[name] && !slight(name)).map(name => effectNames[name]
      + (table[name][0] !== table[name][1] ? (table[name][1] > table[name][0] ? ' ↗' : ' ↘') : ''));
    const on = playing.has(part.id);
    button.classList.toggle('resting', !on);
    const line = on ? words.join(' · ') || part.name : 'resting';
    if (button.children[2].textContent !== line) button.children[2].textContent = line;
  }
}

function drawTimeline() {
  const strip = $('timeline'), total = performance_.seconds || 1;
  strip.replaceChildren(...performance_.sections.map((sec, i) => {
    const cell = document.createElement('button');
    cell.type = 'button'; cell.tabIndex = -1; cell.dataset.index = String(i);
    cell.setAttribute('aria-label', sec.name);
    const name = document.createElement('span'), abbreviation = document.createElement('span');
    name.className = 'scene-name'; name.textContent = sec.name;
    abbreviation.className = 'scene-short'; abbreviation.textContent = sec.name.slice(0, 2);
    cell.append(name, abbreviation);
    cell.style.flexGrow = String((sec.end - sec.start) / total);
    if (sec.start >= grownAt) cell.classList.add('grown');
    cell.title = sec.name + ' · ' + sec.chords.map(c => c.name).filter((name, n, all) => name !== all[n - 1]).join(' ');
    cell.onclick = () => seek(sec.start);
    return cell;
  }), Object.assign(document.createElement('i'), {id: 'playhead'}));
}
function showWarnings(warnings) {
  $('warnings').replaceChildren(...warnings.map(warning => Object.assign(document.createElement('li'), {textContent: warning})));
  $('edit').classList.toggle('warned', warnings.length > 0);
}

async function seek(seconds) {
  if (silent) return;
  const at = Math.max(0, Math.min(performance_.seconds - .05, seconds));
  await growFrom(at);
  playback.text = text; playback.load(text, at);
}

// ---- autoplay: when the written music is about to run out, write one more scene.
function setAuto(on, remember = true) {
  $('autoplay').checked = on;
  if (remember) store.auto = on;
  canvas.dataset.autoplay = String(on);
}
/** Ask the browser's own language model, when it has one, which way the music should go. */
// Who chose the scene autoplay wrote last: the browser's own language model when it has one and answers in time, otherwise the engine.
async function chooser(options, context) {
  const api = globalThis.LanguageModel;
  if (!api?.availability || await api.availability() !== 'available') throw new Error('no model');
  const session = await api.create();
  try {
    const prompt = `You are the conductor of a piece called "${context.title}". It has played: ${context.form.slice(-8).join(', ')}. `
      + 'Choose what happens next. Answer with the number only.\n' + options.map((option, i) => `${i + 1}. ${option.move}: ${option.about}`).join('\n');
    const answer = await Promise.race([session.prompt(prompt), new Promise((_, reject) => setTimeout(reject, 2500, new Error('slow')))]);
    const picked = Number(String(answer).match(/\d+/)?.[0]) - 1;
    if (!(picked >= 0 && picked < options.length)) throw new Error('no answer');
    return picked;
  } finally { session.destroy?.(); }
}
// Where new scenes go: before a written ending, or after the last scene when there is none.
function seamOf({sections, seconds}) {
  const last = sections.at(-1);
  return sections.length > 1 && (last.into ?? '').split('.').includes('fade') ? last.start : seconds;
}
/** Take one more scene into the score and onto the roll. The caller tells the audio. */
function take(step, seam, chosenBy, candidates) {
  const cleanEditor = $('text').value === asLines(text);
  adopt(check(step.text), step.text);
  grownAt = Math.min(grownAt, seam);
  roll.show(performance_, {bornFrom: seam - .01, clock: globalThis.performance.now() / 1000});
  roll.focus(focus);
  live.load(performance_, roll.colours().map(cssColour));
  live.wrote(step, chosenBy, candidates);
  library.revise(text, track, performance_);
  address(text); drawTimeline();
  if (cleanEditor) sourceEditor.setSource(asLines(text));
  fit();
  canvas.dataset.score = text; canvas.dataset.scenes = String(performance_.sections.length); canvas.dataset.grown = step.scene; canvas.dataset.chosen = chosenBy;
  say((chosenBy === 'model' ? 'This browser\u2019s model chose ' : 'Autoplay wrote ') + step.scene + ': ' + step.about, true);
}
/** While playing: write the next scene early enough that it follows without a gap. */
async function grow(now) {
  if (growing || dj.pending || !$('autoplay').checked || !playback.playing) return;
  if (text.length > budget) {
    const remaining = performance_.seconds - now;
    if (remaining > .2 && remaining < 15) fresh({initial: true, play: true, related: true});
    return;
  }
  const seam = seamOf(performance_), lead = seam - now;
  // Late enough that the new scene is seen arriving. Nine seconds or more ahead it joins without a seam;
  // closer than that (autoplay switched on near the end) the player takes back what it had rendered past the join.
  if (lead > 15 || lead < 1.5) return;
  const job = {}, from = text;
  growing = job;
  try {
    let chosenBy = 'engine', candidates;
    const choose = async (options, context) => {
      candidates = options;
      const selected = await chooser(options, context);
      chosenBy = 'model';
      return selected;
    };
    const step = await evolve(from, {seed: randomSeed(), choose: globalThis.LanguageModel ? choose : null});
    if (disposed || dj.pending || growing !== job || text !== from || !$('autoplay').checked || !playback.playing || playback.time > seam - .8) return;
    if (step.text.length > budget + 400) { fresh({initial: true, play: true, related: true}); return; }
    take(step, seam, chosenBy, candidates);
    playback.text = text; playback.extend(text);
  } catch (error) { console.warn(error); } finally { if (growing === job) growing = null; }
}
/**
 * Starting or jumping to a point with too little written music left to extend it in passing: write the
 * next scene now, before the audio is loaded there. Returns whether the score grew.
 */
async function growFrom(at) {
  if (growing || !$('autoplay').checked || text.length > budget) return false;
  const seam = seamOf(performance_);
  if (at >= seam || seam - at >= 9) return false;
  const job = {}, from = text;
  growing = job;
  try {
    const step = await evolve(from, {seed: randomSeed()});
    if (disposed || growing !== job || text !== from || !$('autoplay').checked) return false;
    take(step, seam, 'engine');
    return true;
  } catch (error) { console.warn(error); return false; } finally { if (growing === job) growing = null; }
}

// ---- the frame
let shownChord = '';
function frame() {
  if (disposed) return;
  raf = requestAnimationFrame(frame);
  const now = playback.time, clock = globalThis.performance.now() / 1000, sections = performance_.sections;
  roll.paint(now, clock);
  dj.refresh();
  if (canvas.dataset.playing !== String(playback.playing)) {
    canvas.dataset.playing = String(playback.playing);
    dj.refresh(true);
    $('play').textContent = playback.playing ? 'Pause' : 'Play'; $('play').setAttribute('aria-pressed', String(playback.playing));
  }
  if (silent || !sections.length) return;
  let i = sections.findIndex(sec => now < sec.end);
  if (i < 0) i = sections.length - 1;
  live.paint(now, i, playback.playing, focus);
  if (playback.playing && now > lastTime) library.heard();
  lastTime = now;
  const sec = sections[i], chord = sec.chords.find(c => now < c.end) ?? sec.chords.at(-1);
  if (i !== shownSection || chord?.name !== shownChord) {
    shownSection = i; shownChord = chord?.name;
    $('now').textContent = sec.name + (chord ? ' · ' + chord.name : '');
    $('meta').textContent = [Math.round(sec.tempo) + ' bpm', sec.keyLabel, track.by && 'by ' + track.by].filter(Boolean).join(' · ');
    describeParts(i, sounding[i]);
    for (const cell of $('timeline').querySelectorAll('button')) cell.classList.toggle('current', Number(cell.dataset.index) === i);
    canvas.dataset.scene = sec.name;
  }
  // What is about to change, said two bars before it does.
  const next = sections[i + 1], bar = (sec.end - sec.start) / Math.max(1, sec.bars), until = sec.end - now;
  let line = '';
  if (next && until < bar * 2 + .01 && (next.name !== sec.name || changes[i + 1]?.length)) line = ['Next: ' + next.name, ...(changes[i + 1] ?? []).slice(0, 4)].join(' · ');
  else if (!next && until < bar * 2) line = $('autoplay').checked ? 'Ends here. Autoplay starts a new piece' : 'Ends here';
  if ($('next').textContent !== line) $('next').textContent = line;
  $('playhead').style.left = (100 * Math.min(1, now / performance_.seconds)) + '%';
  $('timeline').setAttribute('aria-valuenow', String(Math.round(100 * now / performance_.seconds)));
  canvas.dataset.time = now.toFixed(2);
  grow(now);
}

// ---- controls
async function pauseOwned() {
  const token = ++playAttempt;
  await playback.pause();
  if (token === playAttempt) dj.session.release();
  dj.refresh(true);
}
async function playOwned(prepareFrom = null) {
  const token = ++playAttempt;
  try {
    // Resume from the gesture. No sources are started until this tab owns the transport.
    const [claim] = await Promise.all([dj.session.claim(), playback.unlock()]);
    if (token !== playAttempt || disposed) return;
    if (claim.status === 'busy') { await dj.send(text, mix); return; }
    if (claim.status !== 'owner') {
      say('This tab could not reserve audio. Open the player in a browser with Web Locks enabled.');
      return;
    }
    if (prepareFrom !== null && await growFrom(prepareFrom)) { playback.text = text; playback.load(text, prepareFrom); }
    if (token !== playAttempt || disposed) return;
    await playback.play();
    dj.refresh(true);
  } catch (error) {
    if (token === playAttempt && !playback.playing) dj.session.release();
    say(error.message);
  }
}
async function toggle() {
  clearTimeout(restartTimer);
  if (silent) { editor(true); say('Nothing plays yet. The notes below say why'); return; }
  if (playback.playing) {
    if (playback.time > 0) library.heard();
    return pauseOwned();
  }
  const at = playback.ended ? 0 : playback.time;
  await playOwned(at);
}
function newPiece(related = false) {
  if (dj.pending) return;
  if (fresh({push: true, play: true, related})) say('Playing ' + track.title + ' · ' + mixLabel(mix), true);
}
async function copy() {
  try { await navigator.clipboard.writeText(location.href); say('Link copied'); }
  catch { say('Copy the address from the address bar'); }
}
function save(name, bytes, type) {
  const link = Object.assign(document.createElement('a'), {href: URL.createObjectURL(new Blob([bytes], {type})), download: name});
  link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}
const fileName = () => (track.title || 'vapor-music').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase();
/** Tell the roll which of its edges are covered, so the stage sits in what is left. */
function fit() {
  const box = canvas.getBoundingClientRect(), phone = innerWidth <= 720, legend = $('parts').getBoundingClientRect();
  const header = document.querySelector('.hud.top');
  const top = Math.max(...Array.from(header.children, child => child.getBoundingClientRect().bottom)) - box.top + 10;
  canvas.parentElement.style.setProperty('--live-top', Math.ceil(top) + 'px');
  if (phone && !$('editor').hidden && window.visualViewport) {
    const viewport = window.visualViewport, bottom = viewport.offsetTop + viewport.height;
    $('editor').style.setProperty('--keyboard-inset', Math.max(0, box.bottom - bottom) + 'px');
    $('editor').style.setProperty('--editor-visible', Math.min(box.bottom, bottom) - Math.max(box.top, viewport.offsetTop) + 'px');
  }
  roll.inset({
    left: phone ? 0 : Math.round(legend.right - box.left + 14),
    right: phone || $('editor').hidden ? 0 : Math.round($('editor').getBoundingClientRect().width),
    bottom: Math.round(box.bottom - (phone ? legend.top : $('now').getBoundingClientRect().top) + 6)
  });
}
function editor(show) {
  $('editor').hidden = !show; $('edit').setAttribute('aria-expanded', String(show));
  if (show) sourceEditor.show();
  else $('edit').focus();
  fit();
}

function start() {
  sourceEditor = scoreEditor($('text'), {
    warnings: $('warnings'),
    onInput: () => {
      if (sourceEditor.enhanced) return;
      try { showWarnings(check(asScore($('text').value)).warnings); }
      catch (error) { showWarnings([error.message]); }
    },
    onWarnings: diagnostics => $('edit').classList.toggle('warned', diagnostics.length > 0),
    onPlay: () => $('apply').click(), onClose: () => editor(false),
  });
  roll = createRoll(canvas);
  live = createLiveScore($('live-score'));
  library = createLibrary({
    onReplay: (score, label) => {
      const recipe = mixFromLabel(label);
      if (!playback.playing) { open(score, {push: true, play: true, recipe}); return; }
      const result = dj.queue(score, recipe, 'History');
      if (result.status !== 'queued') say(result.reason);
    },
    onRename: (score, title) => {
      const oldHeader = asLines(text).split('\n', 1)[0];
      text = score; track.title = title; growing = null;
      if (!silent) playback.text = score;
      if ($('text').value.split('\n', 1)[0] === oldHeader) {
        sourceEditor.setSource($('text').value.replace(/^[^\n]*/, () => score.split('/', 1)[0]));
      }
      canvas.dataset.score = score;
      address(score, true); showTitle();
      say('Renamed to ' + title);
    }
  });
  const createWorker = () => new Worker(new URL('../audio/worker.mjs', import.meta.url), {type: 'module'});
  playback = createPlayback({
    worker: createWorker(), createWorker, onTransition: event => dj.changed(event),
    onError: error => {
      if (playback?.playing) void pauseOwned();
      else dj?.session.release();
      say(error.message);
    },
    onLevels: () => {
      if (playback.playing && playback.time > 0) {
        library.heard();
        if (document.hidden) void grow(playback.time);
      }
    },
    onEnd: () => {
      library.heard();
      if (dj.pending) return;
      if (!$('autoplay').checked) dj.session.release();
      // A background tab can wake after the scheduled ending.
      if ($('autoplay').checked) restartTimer = setTimeout(() => {
        if (!disposed && playback.ended && $('autoplay').checked) fresh({initial: true, push: true, play: true});
      }, 0);
    }
  });
  dj = createDjDesk({
    playback, announce: say, generate: () => newPiece(true),
    current: () => ({score: text, title: track?.title, performance: performance_, recipe: mix, now: $('now').textContent}),
    switchTo: next => {
      library.heard();
      open(next.score, {push: true, recipe: next.recipe, mixed: next.result, syncControls: next.syncControls});
      library.heard();
      if (next.author === 'Generator') live.generated(track, performance_, mixLabel(mix));
    },
  });
  for (const select of [$('style'), $('cross')]) {
    select.onchange = previewRecipe;
    select.append(new Option(select.id === 'style' ? 'Random' : 'Same', ''));
    for (const name of styleNames) select.append(new Option(styles[name].name ?? name, name));
    recipePickers.push(enhanceSelect(select));
  }
  globalThis.vaporMusic = {playback, roll, context: dj.session.context, submit: dj.session.submit, get text() { return text; }};      // for the console and for tests
  setAuto(store.auto, false);
  const resize = new ResizeObserver(fit);
  const editorViewport = () => { if (!$('editor').hidden) fit(); };
  window.visualViewport?.addEventListener('resize', editorViewport);
  window.visualViewport?.addEventListener('scroll', editorViewport);
  for (const element of [document.body, document.querySelector('.hud.top'), document.querySelector('.hud.bottom')]) resize.observe(element);
  const given = scoreFromAddress(location.pathname, location.hash);
  const addressMix = () => readMix(new URLSearchParams(location.search).get('mix'));
  if (!(given && open(given, {recipe: addressMix()}))) fresh({initial: true});
  $('loading-score')?.remove();
  canvas.dataset.graphics = 'ready';

  $('play').onclick = toggle;
  $('reroll').onsubmit = event => { event.preventDefault(); newPiece(); };
  $('autoplay').onchange = event => { setAuto(event.target.checked); say(event.target.checked ? 'Autoplay on: the music keeps composing' : 'Autoplay off: the piece ends where it is written to'); };
  $('share').onclick = copy; $('copytext').onclick = copy;
  $('edit').onclick = () => editor($('editor').hidden);
  $('close').onclick = () => editor(false);
  $('apply').onclick = () => {
    const before = text;
    if (open(asScore($('text').value), {push: true, play: true, recipe: mix, editing: true})) {
      live.edited(before, text);
      if (!silent) say('Playing your score');
    }
  };
  $('wav').onclick = () => { say('Rendering…'); setTimeout(() => { const mix = render(text); save(fileName() + '.wav', encodeWav(mix.left, mix.right, mix.rate), 'audio/wav'); say('Saved'); }, 30); };
  $('midi').onclick = () => save(fileName() + '.mid', trackMidi(performance_), 'audio/midi');
  $('key').onclick = () => { const box = $('keybox'); box.hidden = !box.hidden; $('key').setAttribute('aria-expanded', String(!box.hidden)); };
  $('timeline').onkeydown = event => {
    const i = Math.max(0, shownSection + (event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0));
    if (event.key.startsWith('Arrow') && performance_.sections[i]) { seek(performance_.sections[i].start); event.preventDefault(); }
  };
  addEventListener('keydown', event => {
    if (event.defaultPrevented || document.querySelector('dialog[open]') || event.target.closest?.('textarea, input, select, [contenteditable=true], .cm-editor') || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === ' ' && !event.target.closest?.('button, a, summary, label')) { toggle(); event.preventDefault(); }
    else if (event.key === 'n') newPiece();
    else if (event.key === 'a') { setAuto(!$('autoplay').checked); }
    else if (event.key === 'e') { editor($('editor').hidden); event.preventDefault(); }
    else if (event.key === 'Escape') editor(false);
    else if (event.key === 'Home') roll.home();
  });
  addEventListener('popstate', () => { const score = scoreFromAddress(location.pathname, location.hash); if (score && (score !== text || addressMix() !== mix)) open(score, {recipe: addressMix()}); });
  let drag = null;
  canvas.onpointerdown = event => { drag = [event.clientX, event.clientY]; canvas.setPointerCapture(event.pointerId); };
  canvas.onpointermove = event => { if (!drag) return; roll.turn((event.clientX - drag[0]) * -.004, (event.clientY - drag[1]) * .006); drag = [event.clientX, event.clientY]; };
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
  canvas.ondblclick = () => roll.home();
  addEventListener('pagehide', event => { playAttempt++; growing = null; clearTimeout(restartTimer); playback.pause(); if (!event.persisted) { disposed = true; dj.session.close(); window.visualViewport?.removeEventListener('resize', editorViewport); window.visualViewport?.removeEventListener('scroll', editorViewport); sourceEditor.destroy(); resize.disconnect(); clearTimeout(restartTimer); cancelAnimationFrame(raf); playback.dispose(); roll.dispose(); } });
  frame();
}

try { if (!receiveSubmission(location.href)) start(); } catch (error) {
  console.error(error);
  $('loading-score')?.remove();
  canvas.hidden = true;
  for (const element of document.querySelectorAll('.hud, .panel')) element.hidden = true;
  $('unavailable').hidden = false;
}
