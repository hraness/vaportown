import {parts} from './ensemble.mjs';
import {timbres} from './forms.mjs';
import {groupColors} from './production.mjs';

export const editLifetime = 4.5;
export const glyphLift = 7;

// Retain the family colours in the key, with distinct shades for parts sharing
// a family and playing at different heights on the roll.
export function trackInk(voice, group) {
  if (group === 0) return ({1: '#ffd38c', 2: '#df8969', 4: '#f0c7a4'})[voice] ?? groupColors[group];
  if (group === 3 && voice === 1) return '#92eddd';
  if (group === 6 && voice === 9) return parts[voice].color;
  return groupColors[group];
}

const priority = {changed: 0, added: 1, removed: 2, performance: 3, effect: 4};
const sign = kind => kind === 'effect' ? 'performance' : kind;

// Keep one legible attack per part in the ensemble view. A focused family can
// use the remaining places for other edits to that instrument.
export function recentRollEdits(events, now, {group, compact, project, selected, previous = []}) {
  const tracks = new Map(), candidates = [];
  for (const e of events) {
    if (group >= 0 && e.g !== group) continue;
    if (e.writtenAt === undefined || now < e.writtenAt || now >= e.writtenAt + editLifetime) continue;
    const voice = e.n.voice;
    let track = tracks.get(voice);
    if (!track) {
      track = {voice, group: e.g, name: parts[voice].name, instrument: timbres[e.n.tone].name,
        color: trackInk(voice, e.g), count: 0};
      tracks.set(voice, track);
    }
    track.count++;
    if (now <= e.time + .18 && e.time - now < 18) candidates.push(e);
  }
  const prior = new Set(previous.map(e => e.n));
  candidates.sort((a, b) => b.writtenAt - a.writtenAt ||
    Number(prior.has(b.n)) - Number(prior.has(a.n)) ||
    priority[a.edit.kind] - priority[b.edit.kind] || a.time - b.time || a.n.voice - b.n.voice);
  const limit = compact ? 3 : 5, separation = compact ? 19 : 23;
  const heads = [], points = [], voices = new Set(), families = new Set(), signs = new Set();
  function place(e) {
    const point = project(e);
    if (!point || points.some(p => Math.hypot(p.x - point.x, p.y - point.y) < separation)) return;
    points.push(point);
    heads.push(e);
    voices.add(e.n.voice);
    families.add(e.g);
    signs.add(sign(e.edit.kind));
  }
  // A tapped note can keep its own glyph after the fresh-write shading fades.
  if (selected?.edit && (group < 0 || selected.g === group) && now <= selected.time + .18) place(selected);
  // First show distinct changes to distinct families, then other families
  // and parts. A chord retune should never monopolize every sign in a phrase.
  for (let pass = 0; pass < (group >= 0 ? 4 : 3); pass++) {
    for (const e of candidates) {
      if (heads.length >= limit) break;
      if (pass === 0 && signs.has(sign(e.edit.kind))) continue;
      if (pass < 2 && families.has(e.g)) continue;
      if (pass < 3 && voices.has(e.n.voice)) continue;
      if (!heads.includes(e)) place(e);
    }
  }
  candidates.sort((a, b) => b.writtenAt - a.writtenAt || a.time - b.time || a.n.voice - b.n.voice || a.n.pitch - b.n.pitch);
  return {heads, ordered: candidates, tracks: [...tracks.values()].sort((a, b) => a.voice - b.voice)};
}
