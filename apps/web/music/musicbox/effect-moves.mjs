import {groupOf, releaseFor} from './production.mjs';
import {timbres} from './forms.mjs';
import {droneFilterRange} from './analog-drone.mjs';
import {grainCloud} from './granular-delay.mjs';

const clamp = (value) => Math.max(0, Math.min(1, value));
const percent = (value) => Math.round(value * 100) + '%';
const pickups = ['body', 'neck', 'pair', 'bridge', 'piezo', 'close', 'offset'];

export const parameters = [
  ['Room', 'Room'],
  ['Tape echo', 'Echo'],
  ['Drive', 'Drive'],
  ['Filter', 'Filter'],
  ['Tremolo', 'Trem'],
  ['Ring mod', 'Ring'],
  ['Pickup', 'Pick'],
  ['Pedal', 'Pedal'],
  ['Granular delay', 'Grain']
];
export const parameterCount = edition => edition >= 16 ? parameters.length : parameters.length - 1;
export const tomNames = {41: 'Low floor tom', 43: 'High floor tom', 45: 'Low tom',
  47: 'Low-mid tom', 48: 'High-mid tom', 50: 'High tom'};
export const lanes = [
  [0, 'Melody'],
  [1, 'Reply'],
  [2, 'Left arp'],
  [4, 'Right arp'],
  [5, 'Mallets'],
  [7, 'Piano'],
  [8, 'Tines'],
  [9, 'Cello'],
  [10, 'Viola'],
  [11, 'Choir'],
  [12, 'Pan flute'],
  [3, 'Bass'],
  [13, 'Sub'],
  [36, 'Kick'],
  [38, 'Snare'],
  [37, 'Rim'],
  [39, 'Clap'],
  [45, 'Toms'],
  [42, 'Closed hat'],
  [46, 'Open hat'],
  [70, 'Shaker'],
  [51, 'Ride'],
  [49, 'Crash'],
  [14, 'Drone']
].map(([id, name], row) => ({id, name, row, voice: id >= 36 ? 6 : id}));
const rows = new Map(lanes.map((lane) => [lane.id, lane.row]));
export const visibleLanes = (palette, edition) => lanes.filter(lane => (lane.id !== 45 || edition >= 18) &&
  (typeof palette === 'number' ? lane.voice < palette : palette[lane.voice] != null));

// Values follow the note's performed routing. Several parameters can change on
// one attack, including different settings on simultaneous hits in the kit.
function settings(n, qpm) {
  const room = n.room ?? 0.19,
    drive = n.drive ?? 0.025;
  if (n.droneRole) {
    const [dark, bright] = droneFilterRange(n).map(Math.round);
    return [[room, percent(room)], null, null,
      [clamp(Math.log2(bright / 100) / 7), dark + '–' + bright + ' Hz'], null, null, null, null, null];
  }
  const tape = Math.max(0, ...(n.taps ?? []).map((t) => t[1]));
  const effectCutoff = n.filterHz ?? n.baffleHz;
  const cutoff = n.bassToneHz ? Math.min(n.bassToneHz, effectCutoff ?? Infinity) : effectCutoff;
  const values = [
    [room, percent(room)],
    [tape, percent(tape)],
    [drive, percent(drive)],
    [cutoff ? clamp(Math.log2(cutoff / 100) / 7) : 1, cutoff ? Math.round(cutoff) + ' Hz' : 'Open'],
    [clamp((n.tremolo ?? 0) / 8), n.tremolo ? Number(((n.tremolo * qpm) / 60).toFixed(1)) + ' Hz' : 'Off'],
    [clamp((n.ringRatio ?? 0) / 4), n.ringRatio ? n.ringRatio + 'x' : 'Off']
  ];
  values[6] = n.pickup ? [Math.max(0, pickups.indexOf(n.pickup)) / (pickups.length - 1), n.pickup] : null;
  values[7] =
    n.voice === 7 && n.pedalDepth !== undefined ? [n.pedalDepth / 127, percent(n.pedalDepth / 127)] : null;
  values[8] = n.grain?.amount > 0 ? [clamp(n.grain.amount), n.grain.motion + ' ' + percent(n.grain.amount)] : null;
  return values;
}

export function knobPosition(move, time, still = false) {
  if (still) return move.to;
  const t = clamp((time - move.time) / 0.62);
  return move.from + (move.to - move.from) * t * t * (3 - 2 * t);
}

export function barEffects(bar, start, memory) {
  const columns = parameterCount(bar.edition);
  for (const [slot, move] of memory) {
    if (move.until <= start || move.column >= columns) memory.delete(slot);
  }
  const before = new Map(memory),
    events = [];
  const drone = bar.notes.find(n => n.droneRole === 'pedal') ??
    bar.notes.find(n => n.droneRole === 'fifth') ?? bar.notes.find(n => n.droneRole === 'colour');
  for (const n of [...bar.notes].sort((a, b) => a.at - b.at)) {
    // The shared row follows the lowest sounding layer through exchanges.
    if (n.droneRole && n !== drone) continue;
    const id = n.voice === 6 ? (bar.edition >= 18 && tomNames[n.pitch] ? 45 : n.pitch) : n.voice,
      row = rows.get(id);
    if (row === undefined) continue;
    const time = start + (n.at * 60) / bar.qpm;
    const instrument = n.voice === 6 ? (tomNames[n.pitch] ?? lanes[row].name) : timbres[n.tone].name;
    settings(n, bar.qpm).forEach((setting, column) => {
      if (column >= columns) return;
      const slot = row * parameters.length + column;
      const stored = memory.get(slot);
      const old = stored?.until <= time ? undefined : stored;
      const grain = column === 8;
      if (!setting) {
        // A dry attack can sound while another attack's delay heads are playing.
        if (grain) return;
        if (memory.delete(slot)) events.push({slot, time, removed: true});
        return;
      }
      const [to, label] = setting;
      if (!grain && old && old.to === to && old.label === label && old.instrument === instrument) return;
      const changed = grain || (!!old && (old.to !== to || old.label !== label));
      const move = {
        slot,
        row,
        column,
        instrument,
        group: groupOf(n),
        label,
        time,
        to,
        from: old ? knobPosition(old, time) : grain ? 0 : to,
        changed,
        touched: changed || !!old?.touched
      };
      if (grain) {
        const duration = (n.length + (n.ringBeats ?? 0)) * 60 / bar.qpm + releaseFor(n);
        const heads = grainCloud(n.grain, bar.qpm, duration, n.voice === 6);
        const last = heads.at(-1);
        move.until = time + last.at + last.length + .18;
      }
      events.push(move);
      memory.set(slot, move);
    });
  }
  return {before, events};
}

// Each bar carries its opening state. A suspended renderer or newly restored
// WebGL context can jump directly to the sounding bar without retaining old bars.
export function effectReader() {
  let current,
    next,
    values = new Map(),
    expiring = new Map(),
    time = -Infinity,
    revision = 0;
  return (bar, now) => {
    if (bar !== current || now < time) {
      current = bar;
      values = new Map(bar?.before);
      expiring = new Map([...values].filter(([, move]) => move.until !== undefined));
      next = 0;
      revision++;
    }
    time = now;
    while (current && next < current.events.length && current.events[next].time <= now) {
      const event = current.events[next++];
      if (event.removed) values.delete(event.slot);
      else values.set(event.slot, event);
      if (event.until !== undefined) expiring.set(event.slot, event);
      revision++;
    }
    for (const [slot, move] of expiring) {
      if (now < move.until) continue;
      expiring.delete(slot);
      values.delete(slot);
      revision++;
    }
    return {values, revision};
  };
}
