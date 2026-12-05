import {batch, quad} from './field-batch.mjs';

const names = {wind: 'Reed wind', brook: 'Brook', insects: 'Distant insects', surf: 'Distant surf', shore: 'Shore wash'};
const short = {wind: 'Wind', brook: 'Brook', insects: 'Insects', surf: 'Surf', shore: 'Shore'};
const ink = {wind: '#bed2ac', brook: '#a3d4dd', insects: '#d5cf96', surf: '#98cabc', shore: '#98cabc'};
const base = '#1a2725', line = '#40554f', muted = '#afc1b7';
const round = value => Number(value.toFixed(2));
const stereo = pan => Math.abs(pan) < .015 ? 'centre' : Math.round(Math.abs(pan) * 100) + '% ' + (pan < 0 ? 'left' : 'right');
export const environmentHeight = selected => selected ? 44 : 28;

// Two neighboring measures keep each interval fixed while a clock passes it.
// Regions reaching across a barline remain a single selectable source.
export function environmentWindow(records, current, regions) {
  const index = records.indexOf(current), first = index > 0 && current.bar.position % 2 ? index - 1 : index;
  const bars = records.slice(first, first + 2), start = bars[0].start, end = bars.at(-1).end;
  const clips = regions.filter(region => region.end > start && region.start < end).map(region => {
    const origin = records.find(record => record.bar.number === region.bar) ?? bars[0];
    const beat = Math.max(0, (region.start - origin.start) * origin.bar.qpm / 60);
    const id = `${region.bar}-${region.kind}-${Math.round(beat * 1000)}`;
    const caption = `${names[region.kind]}, bar ${origin.bar.position + 1}, beat ${round(beat + 1)}, ` +
      `${round(region.end - region.start)} seconds, ${region.pan == null ? 'moving stereo pan' : 'pan ' + stereo(region.pan)}.`;
    return {...region, id, caption};
  });
  return {start, end, bars, clips};
}

export function environmentReading(readings) {
  if (!readings.length) return null;
  let power = 0, weightedPan = 0;
  const kinds = [];
  for (const {kind, gain, pan} of readings) {
    if (!(gain > 0)) continue;
    const energy = gain * gain;
    power += energy;
    weightedPan += pan * energy;
    if (!kinds.includes(kind)) kinds.push(kind);
  }
  if (!power) return null;
  const gain = Math.sqrt(power), pan = weightedPan / power, db = Math.round(20 * Math.log10(gain));
  return {kind: kinds[0], name: kinds.map(kind => names[kind]).join(' + '), gain, pan, db,
    caption: `${kinds.map(kind => names[kind]).join(' and ')}. Channel gain ${db} dB. Pan ${stereo(pan)}.`};
}

// The playhead and the gain/pan indicators follow the audio clock without
// uploading the rack's glyphs or changing any accessibility hit rectangles.
const vertex = `precision highp float; attribute vec3 position; attribute vec4 a0, a1;
uniform vec2 viewport; uniform float clock, fieldGain, fieldPan; varying float alpha;
void main(){
  vec2 xy=a0.xy, size=a0.zw; alpha=1.;
  if(a1.x<.5){xy.x+=size.x*clamp((clock-a1.y)/(a1.z-a1.y),0.,1.);size.x=1.6;}
  else if(a1.x<1.5){size.x*=fieldGain;}
  else{xy.x+=size.x*(.5+.5*fieldPan)-1.;size.x=2.;alpha=step(.001,fieldGain);}
  xy+=position.xy*size;gl_Position=vec4(2.*xy.x/viewport.x-1.,1.-2.*xy.y/viewport.y,0.,1.);
}`;
const fragment = `precision highp float;varying float alpha;void main(){gl_FragColor=vec4(.89,.93,.77,alpha);}`;
export const makeFieldIndicators = (T, scene, uniforms) => batch(T, scene, quad, 2, vertex, fragment, uniforms, 1.7);

export function drawEnvironmentLane(state, bounds, tools) {
  const {environment: env} = state;
  if (!env || state.library || state.legend || state.conductorOpen) return;
  const {panel, label, width, fit, target, indicators} = tools;
  const left = state.w < 590 ? 8 : 22, total = environmentHeight(state.fieldSelection), y = bounds.scoreH - total;
  const w = bounds.scoreW - left * 2, height = 25;
  const titleW = w < 255 ? 49 : 83, x = left + titleW, right = left + w - 7;
  const project = time => x + Math.max(0, Math.min(1, (time - env.start) / (env.end - env.start))) * (right - x);
  panel(left, y, w, total - 3, 4, base, .96);
  if (state.fieldCaption) label(fit(state.fieldCaption, w - 14, 9), left + 7, y + 37, 9, muted);
  label(w < 255 ? 'Field' : 'Field sounds', left + 7, y + 11, 10, '#c7d9c8');
  const first = env.bars[0].bar.position + 1, last = env.bars.at(-1).bar.position + 1;
  label((w < 255 ? '' : 'Bars ') + first + (first !== last ? '–' + last : ''), left + 7, y + 21, 8, muted);
  panel(x, y + 11, right - x, 1, 0, line);
  for (const r of env.bars) {
    for (let beat = 0; beat < r.bar.beats; beat++) {
      const xx = project(r.start + beat * 60 / r.bar.qpm);
      panel(xx, y + (beat ? 10 : 5), 1, beat ? 4 : 15, 0, line);
    }
  }
  for (const [index, region] of env.clips.entries()) {
    const xx = project(region.start), end = project(region.end), size = end - xx;
    const selected = state.fieldSelection === region.id;
    const active = env.live?.kind === region.kind && state.time >= region.start && state.time < region.end;
    const color = ink[region.kind];
    if (selected) panel(xx - 1, y + 2, size + 2, height - 4, 3, '#f0d5a0');
    panel(xx, y + 3, Math.max(1, size), height - 6, 2, active ? '#47635b' : '#31453f');
    panel(xx, y + 4, Math.min(2, size), height - 8, 1, color);
    if (size > 18) {
      const full = names[region.kind];
      label(fit(width(full, 10) + 10 <= size ? full : short[region.kind], size - 7, 10), xx + 5, y + 16, 10, color);
    }
    // Quiet pixels on either side enlarge a short event's touch target. The
    // drawn region retains its real length and neighboring events keep priority.
    const pad = Math.max(0, (30 - size) / 2);
    const lo = Math.max(x, xx - pad, index ? (project(env.clips[index - 1].end) + xx) / 2 : x);
    const hi = Math.min(right, end + pad, index + 1 < env.clips.length ? (end + project(env.clips[index + 1].start)) / 2 : right);
    target('environment-event-' + region.id, Math.min(xx, lo), y, Math.max(1, Math.max(hi, end) - Math.min(xx, lo)),
      height, region.caption, region.id);
  }
  indicators.push([x, y + 1, right - x, height - 2, 0, env.start, env.end, 0]);
  target('field-surface', left, y, w, total - 3);
}

export function drawEnvironmentChannel(state, bounds, tools) {
  const {environment: env} = state;
  if (!env) return;
  const {panel, label, width, fit, target, indicators, icons, rgb, instrumentIcon} = tools;
  const {x, y, width: w, fieldH} = bounds;
  const top = y + bounds.feedY - fieldH, center = top + fieldH / 2;
  const color = env.live ? ink[env.live.kind] : muted, name = env.live?.name ?? (state.started && !state.playing ? 'Paused' : 'Quiet');
  const inset = x + 8, icon = bounds.compact ? 12 : 15;
  const titleX = inset + icon + 6, meterX = x + w * .50, panX = x + w * .79;
  const meterW = panX - meterX - 9, panW = x + w - 12 - panX;
  panel(x + 8, top, w - 16, 1, 0, line);
  if (state.fieldSelection === 'channel') panel(x + 4, top + 2, w - 8, fieldH - 4, 3, '#2c3e35');
  const mark = instrumentIcon(undefined, {id: 'environment', kind: env.live?.kind});
  icons.push([mark.id, inset, center - icon / 2, icon, rgb(color), 1]);
  label('Environment', titleX, center - 1, 10, color);
  label(fit(name, meterX - titleX - 5, 9), titleX, center + 9, 9, muted);
  label('Gain', meterX, center - 2, 9, muted);
  if (meterW > width('Gain', 9) + 28) label('0 dB', meterX + meterW, center - 2, 8, muted, 0, 0, 'right');
  panel(meterX, center + 4, meterW, 3, 1, line);
  label('Pan', panX, center - 2, 9, muted);
  panel(panX, center + 5, panW, 1, 0, line);
  panel(panX + panW / 2, center + 3, 1, 5, 0, muted);
  indicators.push([meterX, center + 4, meterW, 3, 1, 0, 0, 0], [panX, center + 2, panW, 7, 2, 0, 0, 0]);
  target('environment-channel', x + 3, top, w - 6, fieldH, 'Environment mixer, ' + name);
}
