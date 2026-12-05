import {editsFor, pitchName} from './score-edits.mjs';
import {parts} from './ensemble.mjs';
import {timbres} from './forms.mjs';
import {groupOf} from './production.mjs';
import {lanes} from './effect-moves.mjs';
import {trackInk} from './roll-edits.mjs';

export const feedLimit = 24;
const drumNames = new Map(lanes.filter(lane => lane.voice === 6).map(lane => [lane.id, lane.name]));
const verbs = {changed: 'rewritten', added: 'added', removed: 'removed', performance: 'touch', effect: 'FX'};
export const environmentNames = {wind: 'Reed wind', brook: 'Brook', insects: 'Distant insects', surf: 'Distant surf'};

export function phraseEdits(pair, saved = false) {
  const counts = new Map(), tracks = new Set();
  let total = 0, best, environment, lowest = Infinity;
  const first = pair[0];
  const seats = first.edition >= 12 ? parts.length : 14;
  function consider(note, edit) {
    const {kind} = edit;
    const tone = timbres[note.tone];
    const part = note.voice === 6 ? drumNames.get(note.pitch) ?? 'Kit' : tone.id ? tone.name : parts[note.voice].name;
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
    tracks.add(part);
    total++;
    // Prefer an intelligible change to a specific note. Rotate among equally
    // informative parts so every row doesn't describe the melody.
    const priority = kind === 'changed' && edit.detail.includes(' to ') ? 0 :
      ({changed: 1, performance: 2, effect: 3, added: 4, removed: 5})[kind];
    const rank = priority * seats + (note.voice - (first.number >> 1) % seats + seats) % seats;
    if (rank >= lowest) return;
    lowest = rank;
    const pitch = note.voice === 6 ? 'hit' : pitchName(note.pitch);
    const detail = kind === 'added' ? 'added ' + pitch : kind === 'removed' ? 'removed ' + pitch :
      edit.detail.split(' · ')[0] || 'changed touch';
    best = {note, edit, part, detail, color: trackInk(note.voice, groupOf(note))};
  }
  for (const bar of pair) {
    const changes = editsFor(bar);
    if (!changes) continue;
    for (const [note, edit] of changes.marks) consider(note, edit);
    for (const note of changes.removed) consider(note, {kind: 'removed', detail: 'Removed from the seeded phrase'});
    if (changes.environment) {
      const {before, after} = changes.environment;
      const part = environmentNames[after ?? before];
      const detail = before === after ? 'texture varied' : after ? 'enters' : 'rests';
      environment = {part, detail, color: trackInk(14, 0)};
      counts.set('effect', (counts.get('effect') ?? 0) + 1);
      tracks.add(part);
      total++;
    }
  }
  best ??= environment;
  if (!best) return null;
  const bars = (first.position + 1) + '–' + (pair.at(-1).position + 1);
  const breakdown = [...counts].map(([kind, count]) => count + ' ' + verbs[kind]).join(', ');
  return {...best, id: first.number, bars, saved, total,
    summary: (saved ? 'Saved edits' : 'Model edits') + ' in bars ' + bars + '. ' +
      breakdown + '. ' + [...tracks].join(', ') + '. ' + best.part + ' · ' + best.detail +
      (environment && best !== environment ? '. ' + environment.part + ' ' + environment.detail : '')};
}

export function feedPage(entries = [], anchor, rows) {
  const start = anchor == null ? 0 : entries.findIndex(e => e.id <= anchor);
  const offset = start < 0 ? Math.max(0, entries.length - rows) : start;
  return {
    rows: entries.slice(offset, offset + rows),
    older: entries[offset + rows]?.id,
    newer: offset > 0 ? entries[Math.max(0, offset - rows)].id : undefined
  };
}
