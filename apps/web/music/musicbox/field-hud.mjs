import {batch, quad} from './field-batch.mjs';
import {groupsFor, groupColors} from './production.mjs';
import {rowNames, sustainedRows} from './phrase-dialogue.mjs';
import {makeRack, rackBounds} from './effect-rack.mjs';
import {drawEnvironmentLane, makeFieldIndicators, environmentHeight} from './environment-lane.mjs';
const drumLabels = ['K', 'R', 'S', 'H', 'C', 'T'];
const base = `precision highp float;attribute vec3 position;attribute vec4 a0,a1,a2;uniform vec2 viewport;varying vec2 uv;varying vec4 ink;varying vec4 src;varying vec2 px;
void main(){vec2 xy=a0.xy+position.xy*a0.zw;gl_Position=vec4(2.*xy.x/viewport.x-1.,1.-2.*xy.y/viewport.y,0.,1.);uv=position.xy;px=a0.zw;ink=a2;src=a1;}`;
const solids = `precision highp float;varying vec2 uv,px;varying vec4 ink,src;
void main(){vec2 p=(uv-.5)*px;float r=min(src.x,min(px.x,px.y)*.5);vec2 q=abs(p)-px*.5+r;
float d=length(max(q,0.))+min(max(q.x,q.y),0.)-r;
float a=1.-smoothstep(-.5,.5,d);
if(src.y>0.5) a*=1.-smoothstep(-.5,.5,(abs(uv.y-.5)-.5*(1.-uv.x))*px.y);
gl_FragColor=vec4(ink.rgb,ink.a*a);}`;
const letters = `precision highp float;uniform sampler2D atlas;varying vec2 uv;varying vec4 ink,src;
void main(){vec2 st=(src.xy+uv*src.zw)/1024.;float a=texture2D(atlas,vec2(st.x,1.-st.y)).a;gl_FragColor=vec4(ink.rgb,ink.a*a);}`;
const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);
const white = '#eee6d7',
  muted = '#b3b4a8',
  amber = '#f1ac70',
  field = '#1e2421';
export async function headsUp(T, scene, uniforms) {
  const [atlas, fonts] = await Promise.all([
    new T.TextureLoader().loadAsync(new URL('./type.png', import.meta.url).href),
    fetch(new URL('./type.json', import.meta.url)).then((r) => r.json())
  ]);
  uniforms.atlas = {value: atlas};
  const drawSolids = batch(T, scene, quad, 3, base, solids, uniforms, 1),
    drawType = batch(T, scene, quad, 3, base, letters, uniforms, 2);
  const drawRack = makeRack(T, scene, uniforms);
  const drawIndicators = makeFieldIndicators(T, scene, uniforms);
  let boxes = [],
    glyphs = [],
    targets = [];
  const panel = (x, y, w, h, r, color, opacity = 1, kind = 0) =>
    boxes.push([x, y, w, h, r, kind, 0, 0, ...rgb(color), opacity]);
  function width(string, size, face = 0, track = 0) {
    const f = fonts[face];
    return [...string].reduce((w, c) => w + ((f.glyphs[c] ?? f.glyphs['?'])[6] * size) / f.size + track, 0);
  }
  function label(string, x, baseline, size, color = white, face = 0, track = 0, align = 'left', opacity = 1) {
    const f = fonts[face],
      scale = size / f.size;
    if (align === 'right') x -= width(string, size, face, track);
    else if (align === 'center') x -= width(string, size, face, track) / 2;
    for (const c of string) {
      const [u, v, w, h, l, t, advance] = f.glyphs[c] ?? f.glyphs['?'];
      if (c !== ' ')
        glyphs.push([
          x - l * scale,
          baseline - t * scale,
          w * scale,
          h * scale,
          u,
          v,
          w,
          h,
          ...rgb(color),
          opacity
        ]);
      x += advance * scale + track;
    }
  }
  function fit(value, max, size, face = 0) {
    if (width(value, size, face) <= max) return value;
    let s = value;
    while (s && width(s + '...', size, face) > max) s = s.slice(0, -1);
    return s.trimEnd() + '...';
  }
  function rhythmLines(score, x, y, w) {
    const inset = 39,
      gutter = 11,
      plot = score.next ? (w - inset - gutter) / 2 : w - inset;
    const colours = score.sustained ? [groupColors[7], groupColors[7], groupColors[7], groupColors[0]]
      : [groupColors[4], groupColors[5], groupColors[1], groupColors[0]];
    const parts = score.next
      ? [
          [score.now, score.number, score.meter],
          [score.next, score.nextNumber, score.nextMeter]
        ]
      : [[score.now, score.number, score.meter]];
    for (const [j, [rows, no, meter]] of parts.entries()) {
      const left = x + inset + j * (plot + gutter),
        top = y + 13;
      label((j ? 'Queued · ' : 'Now · ') + no, left, y + 6, 9, j ? muted : amber);
      for (let k = 0; k <= meter[0]; k++) panel(left + (k * plot) / meter[0], top, 1, 47, 0, '#465049', 0.74);
      rows.forEach((notes, i) => {
        const base = top + i * 12 + 7;
        if (j === 0) label((score.sustained ? sustainedRows : rowNames)[i], x, base + 1, 9, muted);
        panel(left, base, plot, 1, 0, '#354138');
        for (const n of notes) {
          const xx = left + n.at * plot,
            body = score.sustained ? Math.max(1.7, n.length * plot)
              : i === 0 ? 1.9 : Math.min(6.3, Math.max(1.7, n.length * plot * 0.6));
          const tall = 1.6 + 4.3 * n.strength;
          panel(
            xx,
            base - tall,
            Math.min(body, Math.max(1, left + plot - xx)),
            tall,
            1,
            colours[i],
            0.46 + 0.51 * n.strength
          );
        }
      });
      if (!j) panel(left + score.time * (plot - 1), top - 1, 1.5, 49, 0, white, 0.9);
    }
  }
  let lastTargets = [];
  function layout(state) {
    boxes = [];
    glyphs = [];
    targets = [];
    const {w, h, bar, playing, model, group, focus, axes, error, detail, legend, canShare, feedback} = state;
    const rack = rackBounds(w, h, state.rackOpen, bar.palette, state.blend !== undefined, state.harmony !== undefined, !!state.environment, bar.edition);
    const small = w < 590,
      margin = small ? 13 : 27,
      top = small ? 14 : 23,
      center = top + 22;
    function target(id, x, y, w, h, caption, entryId) {
      targets.push({id, x, y, w, h, caption, entryId});
      if (focus === id) panel(x + 3, y + h - 2, w - 6, 2, 1, amber);
    }
    function mark(i, x, y, c) {
      if (i === 4) {
        panel(x, y - 3, 6, 6, 3, c);
        return;
      }
      if (i === 0 || i === 5) {
        panel(x, y - 2, 10, i === 5 ? 3 : 1.6, 1, c);
        panel(x + 2, y + 2, 6, 1, 1, c);
        return;
      }
      for (let k = 0; k < 3; k++)
        panel(x + k * 3, y - 3 - (i === 6 ? k : 0), 1.5, 4 + ((k + i) % 3) * 2, 1, c);
    }
    const conduct = state.conduct;
    const sideScore =
      state.conductorOpen &&
      !legend &&
      !state.library &&
      conduct?.name &&
      (!canShare || playing) &&
      h < 450 &&
      w >= 525;
    const sideWidth = Math.min(345, Math.floor((w - 3 * margin) * 0.53));
    panel(margin + 2, center - 16, 32, 32, 8, playing ? field : amber);
    if (playing) {
      for (const dx of [13, 19]) panel(margin + dx, center - 5.5, 3, 11, 1, amber);
    } else panel(margin + 13, center - 6, 10, 12, 0, '#272921', 1, 1);
    target('play', margin - 3, top - 1, 44, 45);
    const titleX = margin + 50,
      keyX = w - margin - 39;
    const historyX = keyX - 46;
    const refreshW = small ? 42 : 97;
    const refreshX = historyX - refreshW - 7;
    const available = refreshX - titleX - 8;
    const gold = '#ffcf69';
    panel(refreshX, center - 16, refreshW, 32, 7, '#343d32');
    const rx = refreshX + (small ? 21 : 17), ry = center;
    for (let i = 0; i <= 18; i++) {
      const a = -0.45 + i / 18 * 5.03;
      panel(rx + Math.cos(a)*6.6 - 1.2, ry + Math.sin(a)*6.6 - 1.2, 2.4, 2.4, 1.2, gold);
    }
    panel(rx - 1.8, ry - 9.5, 5.5, 6.8, 0, gold, 1, 1);
    if (!small) label('New score', rx + 14, ry + 4, 11, white);
    target('newscore', refreshX - 1, top - 1, refreshW + 2, 45);
    const wrapTitle = small && width(bar.title, 21, 1) > available;
    if (wrapTitle) {
      const words = bar.title.split(' ');
      let line = words.shift();
      while (words.length && width(line + ' ' + words[0], 16, 1) <= available) line += ' ' + words.shift();
      label(fit(line, available, 16, 1), titleX, center - 7, 16, white, 1);
      label(fit(words.join(' '), available, 16, 1), titleX, center + 9, 16, white, 1);
    } else
      label(fit(bar.title, available, small ? 21 : 25, 1), titleX, center + 1, small ? 21 : 25, white, 1);
    const clockInk = state.library ? amber : muted;
    panel(historyX + 9, center - 8, 16, 16, 8, clockInk);
    panel(historyX + 10.5, center - 6.5, 13, 13, 7, field);
    panel(historyX + 16, center - 5, 1.5, 6, 1, clockInk);
    panel(historyX + 16, center, 5, 1.5, 1, clockInk);
    target('history', historyX - 3, top - 1, 44, 45);
    const meta =
      bar.keyLabel + '  /  ' + bar.meter.join('/') + '  /  ' + (playing ? 'Playing bar ' : 'Bar ') + (bar.position + 1);
    label(meta, titleX, center + (wrapTitle ? 22 : 16), small ? 9 : 10, muted);
    for (let k = 0; k < 3; k++) {
      panel(keyX + 7, center - 6 + k * 6, 3, 2, 1, group >= 0 ? groupColors[group] : amber);
      panel(keyX + 14, center - 6 + k * 6, 13 - k * 3, 2, 1, legend ? white : muted);
    }
    target('legend', keyX - 3, top - 1, 44, 45);
    if (!legend && !state.library) {
      const statusX = titleX,
        yy = top + (wrapTitle ? 63 : 55);
      const now = conduct?.name ?? '';
      if (now && (!canShare || playing)) {
        const statusRight = rack.side && !state.conductorOpen ? rack.x : w;
        const statusRoom = statusRight - statusX - margin - (sideScore ? sideWidth + margin : 0);
        const line = fit(conduct.activity, statusRoom - 18, 11);
        const maxWidth = Math.min(statusRoom, Math.max(width(line, 11) + 24, 123));
        if (state.conductorOpen) panel(statusX - 6, yy - 14, maxWidth + 4, 22, 4, field, 0.92);
        panel(statusX, yy - 6, 4, 4, 2, conduct.recentlyWritten ? gold : conduct.working ? '#f4b570' : '#89b5a4');
        label(line, statusX + 9, yy, 11, conduct.recentlyWritten ? gold : white);
        target('direction', statusX - 6, yy - 16, maxWidth + 4, 27);
        if (state.conductorOpen) {
          const dx = sideScore ? w - margin - sideWidth : Math.max(margin, statusX - 6),
            dy = sideScore ? top + 52 : yy + 13,
            cw = sideScore ? sideWidth : Math.min(365, w - dx - margin);
          const rows = [
            ['Sounding', conduct.heard],
            ...conduct.performed.map(i => [i.label, i.value]),
            ...(bar.harmony ? [[bar.harmony.language, bar.harmony.function]] : []),
            ...(conduct.at ? [['Bar ' + conduct.at + ' · ' + conduct.later, conduct.next]] : []),
            ...conduct.instructions.slice(0, 3).map((i) => [i.label, i.value])
          ];
          const room = h - dy - margin - 6;
          const print = conduct.scoreView && room >= 108 && cw >= 160;
          const explanation =
            conduct.rehearsal && room >= 199
              ? conduct.rehearsal.changed
                ? conduct.rehearsal.aim
                : 'First reading kept'
              : '';
          const extra = (print ? 74 : 0) + (explanation ? 20 : 0);
          const lines = Math.min(rows.length, Math.max(print ? 0 : 1, Math.floor((room - 33 - extra) / 24)));
          panel(dx, dy, cw, 33 + lines * 24 + extra, 6, field, 0.97);
          label(fit(conduct.source + '  /  ' + now, cw - 20, 11), dx + 10, dy + 20, 11, amber);
          for (let j = 0; j < lines; j++) {
            const [what, value] = rows[j],
              by = dy + 43 + j * 24;
            panel(dx + 10, by - 15, cw - 20, 1, 0, '#38443d');
            label(fit(what, cw * 0.44 - 9, 10), dx + 10, by, 10, muted);
            label(fit(value, cw * 0.56 - 14, 10), dx + cw - 10, by, 10, white, 0, 0, 'right');
          }
          const by = dy + 31 + lines * 24;
          if (print) rhythmLines(conduct.scoreView, dx + 10, by, cw - 20);
          if (explanation)
            label(
              fit(conduct.rehearsal.tried + ' readings · ' + explanation, cw - 20, 9),
              dx + 10,
              by + (print ? 83 : 9),
              9,
              muted
            );
        }
      }
    }
    if (canShare && !legend && !state.library) {
      const caption = feedback || 'Copy link',
        x = margin + 47,
        y = top + 46,
        sw = width(caption, 11) + 22;
      panel(x, y + 5, sw, 25, 5, field, 0.95);
      label(caption, x + 11, y + 22, 11, amber);
      target('share', x, y, sw, 37);
    }
    if (legend) {
      const names = ['All', ...groupsFor(bar).slice(0, bar.palette.length > 12 ? 10 : 8)]
        .map((name, i) => ({name, groupId: i - 1})).filter(entry => entry.name),
        cell = h < 370 ? 57 : small ? 75 : 83,
        row = h < 370 ? 25 : small ? 34 : 36,
        availableRows = Math.max(1, Math.floor((h - top - 48 - 104) / row)),
        cols = Math.min(
          Math.max(1, Math.floor((w - 2 * margin - 20) / cell)),
          Math.max(2, Math.ceil(names.length / availableRows))
        );
      const cardW = cell * cols + 20,
        left = w - margin - cardW,
        y = top + 48,
        rows = Math.ceil(names.length / cols);
      const band = rows * row,
        showStatus =
          model === 'offline' ? 'Retry model' : model === 'ready' ? 'Local model' : 'Loading model';
      panel(left, y, cardW, band + (canShare ? 96 : 71), 7, field, 0.98);
      label(
        fit(bar.writing ? bar.arrangement : (bar.rhythm?.name ?? bar.groove?.style ?? bar.arrangement), cardW - 65, 11),
        left + 12,
        y + 20,
        11,
        white
      );
      label(String(bar.pulse) + ' bpm', left + cardW - 12, y + 20, 9, muted, 0, 0, 'right');
      for (const [i, {name, groupId: g}] of names.entries()) {
        const x = left + 10 + (i % cols) * cell,
          yy = y + 27 + Math.floor(i / cols) * row;
        if (group === g) panel(x, yy + 4, cell - 3, row - 8, 3, '#374239');
        if (i) mark(g, x + 6, yy + row * 0.5, groupColors[g]);
        label(fit(name, cell - (i ? 22 : 7), 11), x + (i ? 21 : 6), yy + row * 0.5 + 4, 11, group === g ? white : muted);
        target('group' + g, x, yy, cell, row, name);
      }
      const sy = y + band + 30;
      panel(left + 15, sy + 11, 4, 4, 2, model === 'offline' ? amber : '#88a68d');
      label(showStatus, left + 26, sy + 16, 10, muted);
      if (model === 'offline') target('retry', left + 5, sy - 2, canShare ? cardW / 2 : cardW - 10, 33);
      if (canShare) {
        label(
          fit(feedback || 'Copy link', cardW / 2 - 6, 10),
          left + cardW - 9,
          sy + 16,
          10,
          amber,
          0,
          0,
          'right'
        );
        target('share', left + cardW / 2 + 6, sy - 2, cardW / 2 - 10, 33);
      }
      const menu = (id, text, x, yy, ww) => {
        label(fit(text, ww - 10, 10), x + 5, yy + 18, 10, amber);
        target(id, x, yy, ww, 31);
        targets.at(-1).caption = text;
      };
      panel(left + 10, sy + 29, cardW - 20, 1, 0, '#435047');
      if (canShare) {
        menu('midi', 'Save MIDI', left + 7, sy + 31, cardW - 14);
        label('Written bars', left + cardW - 12, sy + 49, 9, muted, 0, 0, 'right');
      }
    }
    if (state.library) {
      const lib = state.library,
        cardW = Math.min(440, w - 2 * margin),
        x = w - margin - cardW,
        y = top + 47;
      const rowH = 48,
        rows = Math.max(1, lib.rows.length);
      const footer = y + 36,
        controlsH = 41,
        height = 50 + controlsH + rows * rowH;
      panel(x, y, cardW, height, 9, field, 0.99);
      const header = lib.piece ? 'Versions' : 'History';
      label(header, x + 15, y + 26, 21, white, 1);
      label(lib.mode, x + cardW - 15, y + 23, 10, muted, 0, 0, 'right');
      if (!lib.rows.length)
        label(lib.loading ? 'Loading...' : 'No saved scores yet', x + 15, y + 64 + controlsH, 12, muted);
      for (const [i, row] of lib.rows.entries()) {
        const yy = y + 42 + controlsH + i * rowH,
          right = lib.piece ? 0 : 61;
        panel(x + 13, yy, cardW - 26, 1, 0, '#384038');
        const titleWidth = cardW - right - 35,
          titleSize = Math.max(14, Math.min(16, titleWidth / Math.max(1, width(row.title, 1, 1))));
        label(fit(row.title, titleWidth, titleSize, 1), x + 15, yy + 20, titleSize, white, 1);
        label(fit(row.meta, cardW - right - 35, 10), x + 16, yy + 36, 10, muted);
        target('entry' + i, x + 4, yy, cardW - right - 8, rowH);
        if (!lib.piece) {
          label((row.count ? row.count + '  ' : '') + '>', x + cardW - 15, yy + 28, 12, amber, 0, 0, 'right');
          target('versions' + i, x + cardW - right, yy, right - 4, rowH);
        }
      }
      panel(x + 13, footer, cardW - 26, 1, 0, '#51554a');
      const action = (id, txt, left, ww, color = amber) => {
        label(txt, left + ww / 2, footer + 29, 11, color, 0, 0, 'center');
        target(id, left, footer + 2, ww, 44);
      };
      if (lib.piece) action('allpieces', '<  History', x + 5, 80);
      else action('transfer', 'Import history', x + 6, 108);
      if (lib.offset) action('newer', '<', x + cardW - 92, 44);
      if (lib.more) action('older', '>', x + cardW - 48, 44);
    }
    const indicators = [];
    const tools = {panel, label, width, fit, target, rgb, indicators};
    drawEnvironmentLane(state, rack, tools);
    drawRack(state, tools);
    drawIndicators(indicators);
    const caption = error || detail || '';
    const captionLines = [];
    const captionSize = small ? 12 : 13;
    const captionWidth = Math.max(110, Math.min(625, rack.scoreW - 2 * margin - 18));
    for (const word of caption.split(' ')) {
      const last = captionLines.length - 1;
      if (last >= 0 && width(captionLines[last] + ' ' + word, captionSize) <= captionWidth)
        captionLines[last] += ' ' + word;
      else if (word) captionLines.push(word);
    }
    const captionHeight = captionLines.length ? captionLines.length * 16 + 12 : 0;
    if (focus === 'score') {
      for (const x of [2, w - 14]) for (const y of [2, h - 4]) panel(x, y, 12, 2, 1, amber);
      for (const x of [2, w - 4]) for (const y of [2, h - 14]) panel(x, y, 2, 12, 1, amber);
    }
    if (captionHeight) {
      const y = rack.scoreH - (state.environment ? environmentHeight(state.fieldSelection) : 0) - margin - captionHeight;
      const cw = Math.max(...captionLines.map(line => width(line, captionSize))) + 16;
      panel(margin - 1, y, cw, captionHeight, 4, field, .96);
      captionLines.forEach((line, i) => label(line, margin + 7, y + 17 + i * 16, captionSize, error ? amber : white));
    }
    const octaveCount = axes.length - (bar.edition >= 18 ? drumLabels.length : 5);
    for (const [i, a] of axes.entries()) {
      const kit = i >= octaveCount;
      if (
        state.library &&
        a.y < top + 47 + 42 + Math.max(1, state.library.rows.length) * 48 + 49 &&
        a.y > top + 47 &&
        a.x > w - margin - Math.min(440, w - 2 * margin)
      )
        continue;
      if (captionHeight && a.x < margin + captionWidth + 12 && a.y >= h - margin - captionHeight) continue;
      if (a.x < 7 || a.x > w - 7 || a.y > h - 5 || a.y < 0 || (small && kit && (i - octaveCount) % 2 === 0)) continue;
      label(
        kit ? drumLabels[i - octaveCount] : 'C' + (i + 2),
        a.x,
        a.y,
        small ? 8 : 10,
        kit ? '#d1c3a8' : '#38382f',
        0,
        0,
        'center'
      );
    }
    drawSolids(boxes);
    drawType(glyphs);
    // Animated ink changes each frame. The accessibility hit regions normally
    // remain still, so only notify the DOM when a control actually moved.
    if (targets.length !== lastTargets.length || targets.some((t, i) => {
      const old = lastTargets[i];
      return t.id !== old.id || t.x !== old.x || t.y !== old.y || t.w !== old.w || t.h !== old.h || t.caption !== old.caption || t.entryId !== old.entryId;
    })) lastTargets = targets;
    return lastTargets;
  }
  return {layout};
}
