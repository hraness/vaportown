// The player. The address is the score: it is read from the URL, played, drawn,
// and written back to the URL whenever the music grows.
import {check, generate, surprise, evolve, styles, styleNames, formatTrack, trackMidi, render, encodeWav, describeSound, describeBuses, sceneChanges} from '../index.mjs';
import {createPlayback} from '../audio/play.mjs';
import {createRoll, cssColour} from './roll.mjs';
import {scoreFromAddress, asLines, asScore} from './text.mjs';

const $ = id => document.getElementById(id), canvas = $('field');
const root = '/music/', budget = 2000;                 // characters a piece may grow to before it is left to end
const store = {
  get auto() { try { return localStorage.getItem('vapor-music-autoplay') !== 'off'; } catch { return true; } },
  set auto(on) { try { localStorage.setItem('vapor-music-autoplay', on ? 'on' : 'off'); } catch { /* private mode */ } }
};
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
const say = message => { $('status').textContent = message; clearTimeout(say.timer); say.timer = setTimeout(() => { $('status').textContent = ''; }, 4200); };

let shownSection = -1;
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

function fresh(style, cross) {
  const seed = randomSeed();
  return generate(style ? {style, with: cross || undefined, seed} : surprise(seed));
}
function address(next, push = false) {
  const url = root + next;
  if (location.pathname + location.hash !== url) history[push ? 'pushState' : 'replaceState'](null, '', url);
}

/** Load a score: read it, draw it, hand it to the audio. Returns false (and says why) if it is not a score. */
function open(next, {push = false, play = false} = {}) {
  let result;
  try { result = check(next); } catch (error) { say(error.message); return false; }
  // A clean score is kept in its plainest spelling. One with something wrong is kept as it was written, so nothing typed is lost.
  adopt(result, result.warnings.length ? next : formatTrack(result.track));
  grownAt = Infinity; growing = null; focus = null;
  address(text, push);
  roll.show(performance_); roll.focus(null);
  document.title = (track.title || 'Untitled') + ' · Vapor Music';
  $('title').textContent = track.title || 'Untitled';
  const first = performance_.sections[0];
  const buses = describeBuses(track);
  $('meta').textContent = [Math.round(track.tempo) + ' bpm', first?.keyLabel, track.by && 'by ' + track.by].filter(Boolean).join(' · ');
  // The key to the roll names this piece's own room and echo.
  $('key-rev').textContent = 'reverb smoke: ' + (buses.space?.type ?? 'hall');
  $('key-echo').textContent = 'echo repeats: ' + ({'4': 'quarter', '8': 'eighth', '8d': 'dotted eighth', '16': 'sixteenth', '4d': 'dotted quarter', '8t': 'eighth triplet', '4t': 'quarter triplet', '2': 'half'}[buses.echo?.time] ?? buses.echo?.time ?? 'eighth');
  drawParts(); drawTimeline(); showWarnings(result.warnings);
  if (!$('editor').hidden) $('text').value = asLines(text);
  fit();
  canvas.dataset.score = text; canvas.dataset.scenes = String(performance_.sections.length);
  if (track.auto?.some(p => p.name === 'off')) setAuto(false, false);
  // A link with no music in it yet is shown as text, with what is wrong, so it can be put right here.
  silent = !performance_.events.length;
  canvas.dataset.silent = String(silent);
  const wasPlaying = playback.playing;
  if (silent) {
    if (wasPlaying) playback.pause();
    playback.text = null;
    $('now').textContent = 'Nothing plays yet'; $('next').textContent = '';
    editor(true);
    return true;
  }
  playback.text = text; playback.load(text, 0);
  if (play || wasPlaying) playback.play();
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
    cell.type = 'button'; cell.tabIndex = -1; cell.textContent = sec.name; cell.dataset.index = String(i);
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
let chosenBy = 'engine';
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
    chosenBy = 'model';
    return picked;
  } finally { session.destroy?.(); }
}
// Where new scenes go: before a written ending, or after the last scene when there is none.
function seamOf({sections, seconds}) {
  const last = sections.at(-1);
  return sections.length > 1 && (last.into ?? '').split('.').includes('fade') ? last.start : seconds;
}
/** Take one more scene into the score and onto the roll. The caller tells the audio. */
function take(step, seam) {
  adopt(check(step.text), step.text);
  grownAt = Math.min(grownAt, seam);
  roll.show(performance_, {bornFrom: seam - .01, clock: globalThis.performance.now() / 1000});
  roll.focus(focus);
  address(text); drawTimeline();
  if (!$('editor').hidden && document.activeElement !== $('text')) $('text').value = asLines(text);
  fit();
  canvas.dataset.score = text; canvas.dataset.scenes = String(performance_.sections.length); canvas.dataset.grown = step.scene; canvas.dataset.chosen = chosenBy;
  say((chosenBy === 'model' ? 'This browser\u2019s model chose ' : 'Autoplay wrote ') + step.scene + ': ' + step.about);
}
/** While playing: write the next scene early enough that it follows without a gap. */
async function grow(now) {
  if (growing || !$('autoplay').checked || !playback.playing || text.length > budget) return;
  const seam = seamOf(performance_), lead = seam - now;
  // Late enough that the new scene is seen arriving. Nine seconds or more ahead it joins without a seam;
  // closer than that (autoplay switched on near the end) the player takes back what it had rendered past the join.
  if (lead > 15 || lead < 1.5) return;
  const job = {}, from = text;
  growing = job;
  try {
    chosenBy = 'engine';
    const step = await evolve(from, {seed: randomSeed(), choose: globalThis.LanguageModel ? chooser : null});
    if (disposed || growing !== job || text !== from || !$('autoplay').checked || step.text.length > budget + 400 || !playback.playing || playback.time > seam - .8) return;
    take(step, seam);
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
    take(step, seam);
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
  if (canvas.dataset.playing !== String(playback.playing)) {
    canvas.dataset.playing = String(playback.playing);
    $('play').textContent = playback.playing ? 'Pause' : 'Play'; $('play').setAttribute('aria-pressed', String(playback.playing));
  }
  if (silent || !sections.length) return;
  let i = sections.findIndex(sec => now < sec.end);
  if (i < 0) i = sections.length - 1;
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
async function toggle() {
  if (silent) { editor(true); say('Nothing plays yet. The notes below say why'); return; }
  if (playback.playing) return playback.pause();
  const at = playback.ended ? 0 : playback.time;
  if (await growFrom(at)) { playback.text = text; playback.load(text, at); }
  await playback.play();
}
function newPiece() { open(fresh($('style').value, $('cross').value), {push: true, play: playback.playing}); }
async function copy() {
  try { await navigator.clipboard.writeText(location.origin + root + text); say('Link copied'); }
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
  roll.inset({
    left: phone ? 0 : Math.round(legend.right - box.left + 14),
    right: phone || $('editor').hidden ? 0 : Math.round($('editor').getBoundingClientRect().width),
    bottom: Math.round(box.bottom - (phone ? legend.top : $('now').getBoundingClientRect().top) + 6)
  });
}
function editor(show) {
  $('editor').hidden = !show; $('edit').setAttribute('aria-expanded', String(show));
  if (show) { $('text').value = asLines(text); $('text').focus(); }
  fit();
}

function start() {
  roll = createRoll(canvas);
  const worker = new Worker(new URL('../audio/worker.mjs', import.meta.url), {type: 'module'});
  playback = createPlayback({
    worker,
    onError: error => say(error.message),
    onEnd: () => {
      // Autoplay never leaves silence: when a piece has ended it starts another.
      if ($('autoplay').checked) setTimeout(() => { if (!disposed && !playback.playing) open(fresh(), {push: true, play: true}); }, 1400);
    }
  });
  for (const select of [$('style'), $('cross')]) {
    select.append(new Option(select.id === 'style' ? 'anything' : 'nothing', ''));
    for (const name of styleNames) select.append(new Option(styles[name].name ?? name, name));
  }
  globalThis.vaporMusic = {playback, roll, get text() { return text; }};      // for the console and for tests
  setAuto(store.auto, false);
  new ResizeObserver(fit).observe(document.body);
  const given = scoreFromAddress(location.pathname, location.hash);
  if (!(given && open(given))) open(fresh());
  $('loading-score')?.remove();
  canvas.dataset.graphics = 'ready';

  $('play').onclick = toggle;
  $('newscore').onclick = newPiece;
  $('autoplay').onchange = event => { setAuto(event.target.checked); say(event.target.checked ? 'Autoplay on: the music keeps composing' : 'Autoplay off: the piece ends where it is written to'); };
  $('share').onclick = copy; $('copytext').onclick = copy;
  $('edit').onclick = () => editor($('editor').hidden);
  $('close').onclick = () => editor(false);
  $('apply').onclick = () => { if (open(asScore($('text').value), {push: true, play: true})) { $('text').value = asLines(text); say('Playing your score'); } };
  $('text').oninput = () => { try { showWarnings(check(asScore($('text').value)).warnings); } catch (error) { showWarnings([error.message]); } };
  $('wav').onclick = () => { say('Rendering…'); setTimeout(() => { const mix = render(text); save(fileName() + '.wav', encodeWav(mix.left, mix.right, mix.rate), 'audio/wav'); say('Saved'); }, 30); };
  $('midi').onclick = () => save(fileName() + '.mid', trackMidi(performance_), 'audio/midi');
  $('key').onclick = () => { const box = $('keybox'); box.hidden = !box.hidden; $('key').setAttribute('aria-expanded', String(!box.hidden)); };
  $('timeline').onkeydown = event => {
    const i = Math.max(0, shownSection + (event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0));
    if (event.key.startsWith('Arrow') && performance_.sections[i]) { seek(performance_.sections[i].start); event.preventDefault(); }
  };
  addEventListener('keydown', event => {
    if (event.target.closest?.('textarea, input, select') || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.key === ' ') { toggle(); event.preventDefault(); }
    else if (event.key === 'n') newPiece();
    else if (event.key === 'a') { setAuto(!$('autoplay').checked); }
    else if (event.key === 'e') { editor($('editor').hidden); event.preventDefault(); }
    else if (event.key === 'Escape') editor(false);
    else if (event.key === 'Home') roll.home();
  });
  addEventListener('popstate', () => { const score = scoreFromAddress(location.pathname, location.hash); if (score && score !== text) open(score); });
  let drag = null;
  canvas.onpointerdown = event => { drag = [event.clientX, event.clientY]; canvas.setPointerCapture(event.pointerId); };
  canvas.onpointermove = event => { if (!drag) return; roll.turn((event.clientX - drag[0]) * -.004, (event.clientY - drag[1]) * .006); drag = [event.clientX, event.clientY]; };
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
  canvas.ondblclick = () => roll.home();
  addEventListener('pagehide', event => { if (!event.persisted) { disposed = true; cancelAnimationFrame(raf); playback.dispose(); roll.dispose(); } });
  frame();
}

try { start(); } catch (error) {
  console.error(error);
  $('loading-score')?.remove();
  canvas.hidden = true;
  for (const element of document.querySelectorAll('.hud, .panel')) element.hidden = true;
  $('unavailable').hidden = false;
}
