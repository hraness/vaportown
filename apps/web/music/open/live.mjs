// A view of the score that shares the roll's transport and part colours.
import {sceneFields, instrument, expandIdiom, lane, lanes, limits, formatTrack} from '../index.mjs';
import {asLines} from './text.mjs';
import {clipBars, scoreEdits, writtenBar, transitionCues} from './live-lines.mjs';

const make = (tag, className, text = '') => Object.assign(document.createElement(tag), {className, textContent: text});
const pitches = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const pitchName = number => pitches[number % 12] + (Math.floor(number / 12) - 1);
const put = (node, text) => { if (node.textContent !== text) node.textContent = text; };

function clipsFor(track, section, parts, focus) {
  const fields = sceneFields(track, section.name), rows = [];
  for (const part of parts) {
    if (part.hidden || (focus !== null && focus !== part.index)) continue;
    const clip = fields.get(part.id), kit = part.kind === 'kit';
    const overrides = new Map();
    if (kit) for (const [key, value] of fields) {
      const [id, sub] = key.split('.');
      if (id === part.id && lane(sub)) overrides.set(lane(sub), {key, value});
    }
    if (clip && clip !== '.') {
      const idiom = clip.startsWith('~');
      const expanded = idiom ? expandIdiom(clip.slice(1), kit ? 'kit' : instrument(part.inst)?.frame) : null;
      rows.push({key: part.id, value: clip, part, pattern: idiom ? (kit ? null : expanded) : clip, kit});
      // Selecting a kit unpacks its named groove into the actual lanes, including the scene's overrides.
      if (kit && focus === part.index && expanded) for (const [id, value] of Object.entries(expanded)) {
        if (!overrides.has(id)) rows.push({key: part.id + '.' + id, value, part, pattern: value, kit, lane: id});
      }
    }
    for (const [id, {key, value}] of overrides) {
      if (value && value !== '.') rows.push({key, value, part, pattern: value, kit, lane: id});
    }
    if (focus === part.index && rows.length === 0) rows.push({key: part.id, value: clip || '', part, pattern: null, kit});
  }
  return rows;
}

function makeRow(clip, colours) {
  const el = make('div', 'live-line');
  el.style.setProperty('--voice', colours[clip.part.index]);
  const key = make('span', 'live-name', clip.key + (clip.value ? ':' : ''));
  const code = make('code', 'live-code'), phrase = make('span', 'live-phrase');
  const prefix = make('span', 'live-prefix'), before = make('span', ''), mark = make('mark', ''), after = make('span', '');
  const heard = make('span', 'live-heard');
  const pattern = clip.pattern ? clipBars(clip.pattern, clip.kit) : null;
  if (clip.value.startsWith('~')) {
    code.classList.toggle('live-expanded', Boolean(pattern));
    prefix.textContent = clip.value + (pattern ? ' → ' : '');
  }
  else if (!pattern) prefix.textContent = clip.value || 'rests';
  phrase.append(before, mark, after);
  code.append(prefix, phrase);
  el.title = clip.value ? clip.key + ':' + clip.value : clip.key + ' rests';
  el.append(key, code, heard);
  return {...clip, el, phrase, before, mark, after, heard, pattern, token: null};
}

function drawRow(row, pos, notes, playing) {
  const bar = row.pattern?.bars[pos.bar % row.pattern.bars.length];
  if (bar) {
    const token = bar.tokens.find(step => pos.phase >= step.at && pos.phase < step.end);
    const raw = bar.raw;
    const frame = !row.kit && !row.value.startsWith('~') && pos.bar % row.pattern.bars.length === 0 ? row.pattern.frame : '';
    put(row.before, frame + (token ? raw.slice(0, token.from) : raw));
    put(row.mark, token ? raw.slice(token.from, token.to) : '');
    put(row.after, token ? raw.slice(token.to) : '');
    // Keep long phrases legible when the cursor crosses the edge of a narrow phone.
    if (token !== row.token && token && raw.length > 12) {
      const offset = row.mark.offsetLeft, visible = row.phrase.clientWidth;
      if (visible && (offset < row.phrase.scrollLeft || offset + row.mark.offsetWidth > row.phrase.scrollLeft + visible)) {
        row.phrase.scrollLeft = Math.max(0, offset - visible / 3);
      }
    }
    row.token = token;
  }
  const labels = new Set();
  if (playing) for (const event of notes) {
    if (event.part !== row.part.index || (row.lane && row.lane !== event.lane)) continue;
    labels.add(event.lane ? (lanes[event.lane]?.name ?? event.lane) : pitchName(event.pitch));
  }
  const names = [...labels];
  put(row.heard, names.slice(0, 3).join('·') + (names.length > 3 ? '…' : ''));
  row.el.classList.toggle('live-sounding', names.length > 0);
}

export function createLiveScore(root) {
  const toggle = make('button', 'live-toggle');
  toggle.type = 'button';
  toggle.title = 'Follow the written rhythm and sounding notes. Select a part to isolate its line.';
  toggle.setAttribute('aria-expanded', 'true');
  toggle.setAttribute('aria-controls', 'live-body');
  const name = make('strong', 'live-label', 'Live score'), meter = make('span', 'live-meter');
  toggle.append(name, meter);
  const body = make('div', 'live-body');
  body.id = 'live-body';
  const scene = make('div', 'live-scene');
  const declaration = make('b', ''), harmony = make('span', 'live-harmony'), barNumber = make('span', 'live-bar');
  harmony.title = 'Written chord and sounding harmony';
  scene.append(declaration, harmony, barNumber);
  const lines = make('div', 'live-lines'), cues = make('div', 'live-cues');
  let lastCues = '';
  const receipt = make('details', 'live-write'), headline = make('summary', ''), author = make('span', ''), excerpt = make('code', '');
  headline.append(author, excerpt);
  const about = make('p', ''), choices = make('p', 'live-choices'), diff = make('div', 'live-diff');
  receipt.append(headline, about, choices, diff);
  receipt.hidden = true;
  body.append(scene, cues, lines, receipt);
  root.replaceChildren(toggle, body);
  toggle.onclick = () => {
    body.hidden = !body.hidden;
    toggle.setAttribute('aria-expanded', String(!body.hidden));
    lastPlay = null;
  };

  let score, colours, sectionIndex, currentFocus, rows, cursor = 0, active = [], last = -Infinity, lastPlay = null;
  function load(performance, inks) {
    score = performance; colours = inks; sectionIndex = -1;
    last = -Infinity; cursor = 0; active = []; lastPlay = null;
    root.hidden = !performance.events.length;
  }
  function paint(now, index, playing, focus) {
    if (!score || root.hidden) return;
    if (index !== sectionIndex || currentFocus !== focus) {
      sectionIndex = index; currentFocus = focus; lastPlay = null;
      const section = score.sections[index];
      const base = score.track.scenes.find(s => s.name === section.name)?.base;
      put(declaration, section.name + '=' + (base ? base + ';' : ''));
      rows = clipsFor(score.track, section, score.parts, focus).map(clip => makeRow(clip, colours));
      lines.style.setProperty('--live-name-width', Math.min(12, Math.max(1, ...rows.map(row => row.key.length + 1))) + 'ch');
      lines.replaceChildren(...rows.map(row => row.el));
    }
    // The trace shares the audio clock; pausing holds the cursor, seeking rebuilds the sounding set.
    if (playing === lastPlay && now >= last && now - last < 1 / 30) return;
    lastPlay = playing;
    const section = score.sections[index], pos = writtenBar(now, section, score.track);
    put(barNumber, 'bar ' + (pos.bar + 1) + '/' + section.bars);
    const beat = 1 + Math.floor(pos.phase * score.track.meter[0]);
    put(meter, body.hidden ? section.name + ' · ' + (pos.bar + 1) + '.' + beat : 'beat ' + beat);
    const chord = section.chords.find(span => now < span.end) ?? section.chords.at(-1);
    put(harmony, !chord ? '' : chord.symbol === chord.name ? chord.name : chord.symbol + ' → ' + chord.name);
    if (root.dataset.playing !== String(playing)) root.dataset.playing = String(playing);
    if (now < last || now - last > .5) {
      // Look only as far back as the longest possibly-held event.
      active = [];
      let lo = 0, hi = score.events.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (score.events[mid].t < now - limits.held) lo = mid + 1; else hi = mid;
      }
      cursor = lo;
    }
    last = now;
    while (cursor < score.events.length && score.events[cursor].t <= now) {
      const event = score.events[cursor++];
      if (event.t + event.d > now) active.push(event);
    }
    active = active.filter(event => event.t + event.d > now);
    if (!body.hidden) {
      for (const row of rows) drawRow(row, pos, active, playing);
      const names = ids => [...ids].map(id => lanes[id]?.name ?? id).join(' · ');
      const liveCues = transitionCues(score, index, playing ? active : []).map(cue => ({
        code: (cue.index === index ? '' : score.sections[cue.index].name + ' · ') + 'into:' + cue.value,
        heard: [names(cue.effects), cue.kit.size ? 'Kit · ' + names(cue.kit) : ''].filter(Boolean).join(' / ')
      }));
      const signature = JSON.stringify(liveCues);
      if (signature !== lastCues) {
        cues.replaceChildren(...liveCues.map(cue => {
          const line = make('div', 'live-cue');
          line.append(make('code', '', cue.code), make('span', '', cue.heard));
          return line;
        }));
        lastCues = signature;
      }
    }
  }
  function write(title, description, edits, candidates = []) {
    if (!edits.length) return;
    put(author, title);
    put(excerpt, edits[0].sign + ' ' + edits[0].line.trim());
    put(about, description); about.hidden = !description;
    choices.hidden = !candidates.length;
    put(choices, candidates.length ? 'Considered ' + candidates.map(option => option.move).join(' · ') : '');
    diff.replaceChildren(...edits.map(({line, sign, scope}) => {
      const block = make('div', sign === '+' ? 'live-added' : 'live-removed');
      block.title = scope;
      block.append(make('span', 'live-sign', sign), make('code', '', line));
      return block;
    }));
    receipt.hidden = false;
  }
  return {load, paint,
    generated(track, performance, recipeLabel) {
      const opening = performance.sections[0];
      if (!opening) return;
      const source = formatTrack(track).split('/');
      const scene = source.find(line => line.startsWith(opening.name + '='));
      if (!scene) return;
      const sounding = new Set(performance.events.filter(event => event.section === 0).map(event => performance.parts[event.part].id));
      const instruments = source.filter(line => sounding.has(line.split(':', 1)[0])).slice(0, 4);
      const settings = source.filter(line => /^(tempo|key|meter|swing|shuffle)=/.test(line));
      const form = source.find(line => line.startsWith('form='));
      const lines = [asLines(scene).split('\n')[0], ...settings, ...instruments, ...(form ? [form] : [])];
      write('Engine wrote ' + recipeLabel, 'Opens in ' + opening.keyLabel + ' at ' + opening.tempo + ' bpm.',
        lines.map(line => ({line, sign: '+', scope: opening.name})));
    },
    wrote(step, who, candidates) {
      const source = step.text.split('/').find(line => line.startsWith(step.scene + '='));
      if (!source) return;
      const edits = asLines(source).split('\n').map(line => ({line, sign: '+', scope: step.scene}));
      write((who === 'model' ? 'Browser model chose ' : 'Engine wrote ') + step.scene, step.about, edits, who === 'model' ? candidates : []);
    },
    edited(before, after) { write('Your edit', '', scoreEdits(before, after)); },
    clearWrite() { receipt.hidden = true; receipt.open = false; }
  };
}
