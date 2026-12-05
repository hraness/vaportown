import {batch, quad} from './field-batch.mjs';
import {lanes, parameters, parameterCount} from './effect-moves.mjs';
import {groupOf} from './production.mjs';
import {trackInk} from './roll-edits.mjs';
import {timbres} from './forms.mjs';
import {feedPage} from './edit-feed.mjs';
import {atmosphereStops} from './guide-preferences.mjs';

export const blendOptions = [
  ['auto', 'Auto'],
  [0, 'Chamber'],
  [1, 'Chamber-leaning'],
  [2, 'Blend'],
  [3, 'Club-leaning'],
  [4, 'Club']
];
export const textureGuides = [
  {id: 'harmony', name: 'Harmony', stops: ['Simple', 'Gentle', 'Balanced', 'Colourful', 'Rich']},
  {id: 'density', name: 'Density', stops: ['Sparse', 'Light', 'Balanced', 'Layered', 'Full']},
  {id: 'atmosphere', name: 'Atmosphere', stops: atmosphereStops}
];
const compactHeaders = ['Rm', 'Ec', 'Dr', 'Ft', 'Tr', 'Rg', 'Pk', 'Pd', 'Gr'];
const shortPatch = {
  'sine-sub': 'Sine sub', 'rubber-bass': 'Rubber', 'pulse-lead': 'Pulse', 'sync-lead': 'Sync',
  'drawbar-keys': 'Organ', 'fm-keys': 'FM', 'glass-pluck': 'Glass', 'pwm-strings': 'PWM',
  'air-pad': 'Air pad', 'grain-cloud': 'Grain', 'solo-voice': 'Solo', 'vocal-chop': 'Chops', 'poly-brass': 'Brass',
  'shoegaze-guitar': 'Guitar', 'pulse-pluck': 'P pluck', 'sine-pluck': 'S pluck', 'analog-drone': 'Drone',
  'acoustic-strum': 'Acoustic', 'electric-strum': 'Electric', 'glide-synth': 'Glide'
};
const compactNames = {2: 'L arp', 4: 'R arp', 12: 'Flute', 42: 'Hat', 46: 'Open H'};

export function rackName(bar, lane, compact = false) {
  const patch = lane.voice !== 6 && timbres[bar.palette[lane.voice]];
  if (patch?.id) return compact ? (shortPatch[patch.id] ?? patch.name) : patch.name;
  if (bar.edition >= 13 && lane.voice === 3 && patch?.family === 'bass')
    return compact ? patch.name.replace(' bass', '').replace('Felt-muted', 'Felt') : patch.name;
  return compact ? (compactNames[lane.id] ?? lane.name) : lane.name;
}

// The same rectangle fits the camera and places the rack's text, controls and
// dials. Folding the rack gives its space back to the score.
export function rackBounds(w, h, open, palette = 14, guided = true, texture = false) {
  // On a short landscape phone a bottom rack would cover the second toolbar
  // line (including Copy link) and leave only a few pixels for the keyboard.
  const shortLandscape = h < 350 && w > h;
  const side = w >= 800 || shortLandscape || (w >= 510 && w > h * 1.35);
  const compact = !side || h < 550;
  const banks = compact ? 2 : 1;
  const visible = lanes.filter(lane =>
    typeof palette === 'number' ? lane.voice < palette : palette[lane.voice] != null);
  const rows = Math.ceil(visible.length / banks);
  const edge = side && !compact ? 22 : 8;
  const width = side
    ? compact
      ? Math.min(330, Math.round(w * (w < 510 ? 0.5 : 0.45)))
      : Math.min(355, Math.round(w * 0.31))
    : w - edge * 2;
  const yTop = side ? (h < 350 ? (w < 590 ? 61 : 69) : compact ? 68 : 77) : 0;
  // Short landscape keeps the composition controls beneath the keyboard.
  // The complete effect matrix then keeps its original row height.
  const detached = texture && shortLandscape;
  const hasDrone = typeof palette === 'number' ? palette > 14 : palette[14] != null;
  const guideH = texture ? (hasDrone ? 90 : 45) : 0;
  const top = (guided ? 65 : 37) + (detached ? 0 : guideH);
  const feedRows = h < 390 ? 1 : h < 650 ? 2 : compact ? 3 : 4;
  const feedRowH = h < 390 ? 17 : compact ? 22 : 27;
  const feedHeadH = h < 390 ? 16 : 27;
  const feedH = feedHeadH + feedRows * feedRowH + 3;
  const knobsRoom = side ? h - yTop - top - feedH - 25 : Math.floor(h * .52) - top - feedH - 22;
  const rowH = compact
    ? Math.max(8, Math.min(16, Math.floor(knobsRoom / rows)))
    : Math.max(10, Math.min(23, Math.floor(knobsRoom / rows)));
  const feedY = top + 15 + rowH * rows;
  const height = open ? feedY + feedH + 5 : top - 4;
  return {
    side,
    compact,
    banks,
    rows,
    visible,
    rowH,
    width,
    height,
    top,
    detached, guideH,
    feedY, feedRows, feedRowH, feedHeadH,
    x: side ? w - edge - width : edge,
    y: side ? yTop : h - edge - height,
    scoreW: side && open ? w - width - edge - 8 : w,
    scoreH: side ? h - (detached ? guideH + edge * 2 : 0) : h - height - edge - 3
  };
}

const vertex = `precision highp float; attribute vec3 position; attribute vec4 a0,a1,a2;
uniform vec2 viewport; uniform float clock; uniform float stillKnobs;
varying vec2 disc; varying vec4 ink; varying float setting, flash, known, aa;
void main() {
  vec2 xy=a0.xy+(position.xy-.5)*a0.z;
  gl_Position=vec4(2.*xy.x/viewport.x-1.,1.-2.*xy.y/viewport.y,0.,1.);
  disc=position.xy*2.-1.; ink=a2; known=a1.w; aa=1.4/a0.z;
  float age=max(0.,clock-a1.z);
  setting=mix(a1.x,a1.y,max(stillKnobs,smoothstep(0.,.62,age)));
  flash=step(.5,known)*(1.-smoothstep(.5,2.8,age));
}`;
const fragment = `precision highp float;
varying vec2 disc; varying vec4 ink; varying float setting, flash, known, aa;
void main() {
  float r=length(disc);
  if (known<-.5) {
    float a=(1.-smoothstep(.10,.10+aa,r))*.40;
    gl_FragColor=vec4(ink.rgb,ink.a*a); return;
  }
  float a=atan(disc.x,-disc.y), end=mix(-2.36,2.36,setting);
  float ring=1.-smoothstep(.075,.075+aa,abs(r-.78));
  float arc=ring*(1.-smoothstep(2.36,2.40,abs(a)));
  vec2 dir=vec2(sin(end),-cos(end));
  float tick=1.-smoothstep(.075,.075+aa,length(disc-dir*clamp(dot(disc,dir),.12,.71)));
  float face=1.-smoothstep(.99-aa,.99,r);
  vec3 c=mix(vec3(.12,.16,.145),ink.rgb,arc*mix(.25,.85,1.-smoothstep(end-.08,end+.08,a)));
  c=mix(c,ink.rgb,tick);
  gl_FragColor=vec4(c,ink.a*face*(known<.5?.48:.77+.23*flash));
}`;

// One instanced draw for the whole matrix. The audio clock moves the needles
// between attacks without rebuilding the labels or uploading knob geometry.
export function makeRack(T, scene, uniforms) {
  const upload = batch(T, scene, quad, 3, vertex, fragment, uniforms, 1.5);
  return function draw(state, tools) {
    if (state.legend || state.library || state.conductorOpen) {
      upload([]);
      return;
    }
    const {panel, label, width, fit, target, rgb} = tools;
    const {w, h, bar, group, rack, selectedSlot, rackOpen} = state;
    const guided = state.blend !== undefined;
    const bounds = rackBounds(w, h, rackOpen, bar.palette, guided, state.harmony !== undefined);
    const {x, y, width: ww, height: hh, banks, compact, rows, rowH, top} = bounds;
    const paper = '#171f1b',
      line = '#344139',
      soft = '#a8b5a8',
      text = '#eee6d7',
      warm = '#e6bc85';
    panel(x, y, ww, hh, 7, paper, 0.97);
    let headY = y;
    if (guided) {
      const auto = state.blend === 'auto';
      const autoW = 45,
        left = x + autoW + 14,
        right = x + ww - 18,
        step = (right - left) / 5;
      panel(x + 5, y + 4, autoW - 3, 25, 5, auto ? '#3b4537' : '#202a23');
      label('Auto', x + 5 + (autoW - 3) / 2, y + 20, 11, auto ? warm : soft, 0, 0, 'center');
      target('blend-auto', x + 3, y + 1, autoW + 2, 31);
      // Each stop owns a hit area; the small marker under the line follows
      // the *sounding* bar while the ring above it marks the listener's target.
      const cy = y + 16;
      panel(left + step * 0.5, cy - 1, step * 4, 2, 1, line);
      for (let i = 0; i < 5; i++) {
        const cx = left + (i + 0.5) * step,
          active = state.blend === i;
        if (active) panel(cx - 5, cy - 5, 10, 10, 5, warm);
        panel(cx - 2, cy - 2, 4, 4, 2, active ? paper : soft);
        target('blend-' + i, left + i * step, y, step, 35);
      }
      if (Number.isFinite(bar.pulseBlend)) {
        const actual = left + step * (0.5 + 4 * bar.pulseBlend);
        panel(actual - 2, cy + 5, 4, 2, 1, '#9bb7aa');
      }
      label('Chamber', left + step * 0.5, y + 31, 9, soft, 0, 0, 'center');
      label('Blend', left + step * 2.5, y + 31, 9, soft, 0, 0, 'center');
      label('Club', left + step * 4.5, y + 31, 9, soft, 0, 0, 'center');
      panel(x + 8, y + 37, ww - 16, 1, 0, line);
      headY += 36;
    }
    if (bounds.guideH) {
      const gx = bounds.detached ? 8 : x, gy = bounds.detached ? h - 8 - bounds.guideH : headY;
      const available = bounds.detached ? Math.min(ww, x - 16) : ww;
      if (bounds.detached) panel(gx, gy, available, bounds.guideH, 7, paper, .97);
      const col = available / 2;
      panel(gx + col, gy + 7, 1, 31, 0, line);
      for (const [i, guide] of textureGuides.entries()) {
        const value = state[guide.id];
        if (value === undefined) continue;
        const wide = guide.id === 'atmosphere';
        const rowY = gy + (wide ? 45 : 0);
        const left = gx + (wide ? 0 : i * col) + 6, span = (wide ? available : col) - 12;
        const x0 = left + 8, x1 = left + span - 8, cy = rowY + 24;
        if (wide) panel(left + 2, rowY + 1, span - 4, 1, 0, line);
        label(guide.name, x0, rowY + 13, 11, text, 1);
        const current = guide.stops[value];
        if (width(guide.name, 11) + width(current, 9) + 9 < x1 - x0)
          label(current, x1, rowY + 13, 9, warm, 0, 0, 'right');
        panel(x0, cy - 1, x1 - x0, 2, 1, line);
        for (let j = 0; j < guide.stops.length; j++) {
          const cx = x0 + j / 4 * (x1 - x0);
          if (j === value) panel(cx - 4.5, cy - 4.5, 9, 9, 4.5, warm);
          panel(cx - 1.5, cy - 1.5, 3, 3, 1.5, j === value ? paper : soft);
          if (wide && j > 0 && j < 4 && (j === 2 || x1 - x0 >= 205))
            label(guide.stops[j], cx, rowY + 39, 9, soft, 0, 0, 'center');
        }
        const heard = guide.id === 'harmony' ? bar.harmonyLevel : bar[guide.id];
        if (Number.isInteger(heard) && heard !== value)
          panel(x0 + heard / 4 * (x1 - x0) - 2, cy + 5, 4, 2, 1, '#9bb7aa');
        label(guide.stops[0], x0, rowY + 39, 9, soft);
        label(guide.stops[4], x1, rowY + 39, 9, soft, 0, 0, 'right');
        target(guide.id, left, rowY + 1, span, 43);
      }
      if (!bounds.detached) {
        headY += bounds.guideH;
        panel(x + 8, headY + 1, ww - 16, 1, 0, line);
      }
    }
    const cy = headY + 16;
    label('Effects', x + 12, cy + 4, 13, text, 1);
    const selected = rack?.values.get(selectedSlot);
    if (selected && rackOpen) {
      const detail = selected.instrument + ' / ' + parameters[selected.column][0] + ' ' + selected.label;
      label(fit(detail, ww - 80, 10), x + ww - 23, cy + 3, 10, soft, 0, 0, 'right');
    }
    panel(x + ww - 17, cy, 8, 1.5, 1, soft);
    if (!rackOpen) panel(x + ww - 13.75, cy - 3.25, 1.5, 8, 1, soft);
    target('rack', x + 1, headY + 1, ww - 2, 27);
    const dials = [];
    if (rackOpen) {
      const visible = bounds.visible;
      const inset = compact ? 6 : 10,
        bankW = (ww - inset * 2) / banks;
      const labelW = compact ? Math.min(59, bankW * 0.3) : Math.min(92, bankW * 0.29);
      const columns = parameterCount(bar.edition);
      const colW = (bankW - labelW - 3) / columns;
      const radius = Math.min(rowH * 0.83, colW * 0.86, 20);
      const matrixY = y + top;
      for (let b = 0; b < banks; b++) {
        const left = x + inset + b * bankW;
        if (b) panel(left - 2, matrixY, 1, rows * rowH + 8, 0, line);
        parameters.forEach(([, short], col) => {
          if (col >= columns) return;
          const cx = left + labelW + (col + 0.5) * colW;
          // Short phone headers are expanded in the selected knob's readout.
          const size = compact ? 8 : 9;
          const name = width(short, size) + 4 <= colW ? short : compactHeaders[col];
          label(name, cx, matrixY + 4, size, soft, 0, 0, 'center');
        });
      }
      visible.forEach((lane, index) => {
        const bank = Math.floor(index / rows),
          left = x + inset + bank * bankW;
        const yy = matrixY + 10 + ((index % rows) + 0.5) * rowH;
        const g = groupOf({voice: lane.voice, tone: bar.palette[lane.voice]});
        const color = trackInk(lane.voice, g),
          opacity = group < 0 || g === group ? 1 : 0.34;
        const edited = state.recentEdits?.some((e) => e.voice === lane.voice);
        if (edited && lane.voice !== 6) panel(left, yy - 3, 2, 6, 1, color, 0.9);
        const name = rackName(bar, lane, compact);
        label(
          fit(name, labelW - 4, compact ? 8.5 : 10),
          left + 4,
          yy + 3,
          compact ? 8.5 : 10,
          color,
          0,
          0,
          'left',
          opacity
        );
        for (let col = 0; col < columns; col++) {
          const cx = left + labelW + (col + 0.5) * colW,
            slot = lane.row * parameters.length + col;
          const f = rack?.values.get(slot);
          if (slot === selectedSlot)
            panel(cx - radius * 0.6, yy - radius * 0.6, radius * 1.2, radius * 1.2, 3, '#506151');
          dials.push([
            cx,
            yy,
            radius,
            0,
            f?.from ?? 0,
            f?.to ?? 0,
            f?.time ?? 0,
            f ? (f.changed ? 1 : 0) : -1,
            ...rgb(color),
            opacity
          ]);
          if (f) target('knob-' + slot, cx - colW / 2, yy - rowH / 2, colW, rowH);
        }
      });
      const fy = y + bounds.feedY;
      const page = feedPage(state.editFeed, state.feedAnchor, bounds.feedRows);
      panel(x + 8, fy, ww - 16, 1, 0, line);
      label('Recent edits', x + 11, fy + bounds.feedHeadH * .68, compact ? 11 : 13, text, 1);
      for (const [id, word, shift] of [['newer', 'Newer', 91], ['older', 'Older', 46]]) {
        if (page[id] === undefined) continue;
        label(word, x + ww - shift + 18, fy + bounds.feedHeadH * .68, 10, warm, 0, 0, 'center');
        target('feed-' + id, x + ww - shift - 2, fy, 43, bounds.feedHeadH, word + ' edit entries', page[id]);
      }
      if (!page.rows.length)
        label('Waiting for the first edit', x + 11, fy + bounds.feedHeadH + 13, 10, soft);
      for (const [i, row] of page.rows.entries()) {
        const yy = fy + bounds.feedHeadH + i * bounds.feedRowH;
        const baseline = yy + Math.round(bounds.feedRowH * .66);
        const size = compact ? 10 : 11;
        const bars = 'Bars ' + row.bars;
        const barWidth = Math.max(53, width(bars, size) + 10);
        label(bars, x + 11, baseline, size, soft);
        const left = x + 11 + barWidth;
        const name = fit(row.part, (ww - barWidth - 22) * .40, size);
        label(name, left, baseline, size, row.color);
        const detailX = left + width(name, size) + 9;
        label(fit(row.detail, x + ww - detailX - 8, size), detailX, baseline, size, text);
        target('feed-row-' + i, x + 5, yy, ww - 10, bounds.feedRowH, row.summary, row.id);
      }
    }
    target('rack-surface', x, y, ww, hh);
    upload(dials);
  };
}
