import {asLines} from './text.mjs';

// Preserve the spelling of each step so that one moving mark can follow the written rhythm.
// Unknown notation stays visible in full and simply has no step cursor.
const pitchedToken = /[.\-]|[udbsagpnq]*(?:[A-G][bs]?-?\d|[1-9xXoDU])(?:\+[udbsagpnq]*(?:[A-G][bs]?-?\d|[1-9xXoDU]))*/gy;
const drumToken = /[.\-xXo1-9rtf]/gy;

export function clipBars(text, kit) {
  const frame = !kit && /^[KRV]/.test(text) ? text[0] : '';
  const bars = text.slice(frame.length).split(',').map(raw => {
    const groups = raw.split('_');
    const tokens = [];
    let offset = 0;
    for (const [g, group] of groups.entries()) {
      const matcher = kit ? drumToken : pitchedToken;
      matcher.lastIndex = 0;
      const steps = [...group.matchAll(matcher)];
      if (steps.reduce((count, match) => count + match[0].length, 0) !== group.length) return {raw, tokens: []};
      for (const [s, match] of steps.entries()) {
        tokens.push({from: offset + match.index, to: offset + match.index + match[0].length,
          at: (g + s / steps.length) / groups.length, end: (g + (s + 1) / steps.length) / groups.length});
      }
      offset += group.length + 1;
    }
    return {raw, tokens};
  });
  return {frame, bars};
}

// Swing displaces the midpoint of each pair. Undo it to read the printed grid under the transport.
export function writtenBar(now, section, track) {
  const beat = Math.max(0, (now - section.start) * section.tempo / 60);
  const swing = track.swing.amount / 100;
  const unit = track.swing.grid === 8 ? 1 : .5;
  const pair = Math.floor(beat / unit), phase = beat / unit - pair;
  const straight = swing === .5 || track.meter[1] === 8 ? beat
    : (pair + (phase < swing ? .5 * phase / swing : .5 + .5 * (phase - swing) / (1 - swing))) * unit;
  const bars = Math.min(section.bars - 1e-8, straight / section.beatsPerBar);
  return {bar: Math.floor(bars), phase: bars % 1};
}

// Diff individual clauses in a scene so changing a single part doesn't paint every line as edited.
export function scoreEdits(before, after) {
  const stanzas = text => new Map(text.split('/').filter(Boolean).map(line => {
    const key = /^v\d+(?:\.|$)/.test(line) ? '$title' : line.split(/[:=]/, 1)[0];
    return [key, line];
  }));
  const old = stanzas(before), next = stanzas(after), edits = [];
  for (const key of new Set([...next.keys(), ...old.keys()])) {
    const a = old.get(key), b = next.get(key);
    if (a === b) continue;
    const left = a ? asLines(a).split('\n') : [], right = b ? asLines(b).split('\n') : [];
    let start = 0, end = 0;
    while (start < left.length && start < right.length && left[start] === right[start]) start++;
    while (end < left.length - start && end < right.length - start && left[left.length - 1 - end] === right[right.length - 1 - end]) end++;
    for (const [sign, lines] of [['−', left], ['+', right]]) {
      for (const line of lines.slice(start, lines.length - end)) edits.push({sign, line, scope: key});
    }
  }
  return edits;
}

// Hidden kit events are emitted solely by the written transition. Ordinary kits also
// perform the fill/build; label their actual hits as kit activity during that cue.
export function transitionCues(performance, index, sounding) {
  const cues = new Map();
  const ensure = i => {
    if (!cues.has(i)) cues.set(i, {index: i, value: performance.sections[i].into, effects: new Set(), kit: new Set()});
    return cues.get(i);
  };
  const current = performance.sections[index];
  if (current.into && current.into !== 'none') ensure(index);
  for (const event of sounding) {
    const section = performance.sections[event.section], part = performance.parts[event.part];
    if (!event.lane || !section?.into || section.into === 'none') continue;
    if (part.hidden) {
      ensure(event.section).effects.add(event.lane);
      continue;
    }
    if (part.kind !== 'kit') continue;
    const beat = 60 / section.tempo;
    const onDownbeat = event.t === section.end;
    const during = section.into.split('.').some(word => {
      if (onDownbeat) return /^(?:fill|build\d*|crash|drop)$/.test(word);
      if (word === 'fill') return event.t >= section.end - 2 * beat - .003;
      if (!/^build\d*$/.test(word)) return false;
      const bars = Math.min(section.bars, 8, Math.max(1, Number(word.slice(5)) || 1));
      return event.t >= section.end - bars * section.beatsPerBar * beat;
    });
    if (during) ensure(event.section).kit.add(event.lane);
  }
  return [...cues.values()];
}
