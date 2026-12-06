import {Player} from './player.mjs';
import {addressOf, currentEdition, readAddress} from './address.mjs';
import {ListeningHistory, timeAgo} from './history.mjs';
import {tunings} from './tuning.mjs';
import {groupNames, groupsFor} from './production.mjs';
import {blendOptions, textureGuides, rackName} from './effect-rack.mjs';
import {freshGuides, rememberGuide} from './guide-storage.mjs';
import {visibleLanes} from './effect-moves.mjs';
const $ = (id) => document.getElementById(id),
  canvas = $('field');
// Canonicalize links read from the original on-device archive.
const viewURL = (path) => path.replace(/^\/musicbox(?=\/|$)/, '/music');
// Signed scores from editions 1 to 18 keep this desk. A new one starts at /music/legacy; /music is the text-score player.
const desk = '/music/legacy', desks = ['/music', '/music/index.html', desk, desk + '/index.html'];
async function openTake() {
  const path = location.pathname.replace(/\/$/, '');
  if (!desks.includes(path)) {
    const take = await readAddress(path);
    if (location.pathname !== path || location.search) history.replaceState(history.state, '', viewURL(path));
    return take;
  }
  const query = new URLSearchParams(location.search),
    given = query.get('seed'),
    tuning = query.get('tuning');
  const seed =
    given !== null && /^\d{1,10}$/.test(given)
      ? Number(given) >>> 0
      : crypto.getRandomValues(new Uint32Array(1))[0];
  const take = {
    edition: currentEdition,
    ...freshGuides(query),
    titleSlot: 0,
    variation: 0,
    seed,
    mood: 'Wandering',
    tuning: Object.hasOwn(tunings, tuning) ? tuning : 'auto',
    origin: null,
    entries: []
  };
  history.replaceState(null, '', viewURL(await addressOf(take)));
  return take;
}
let field,
  player,
  raf = 0,
  released = false,
  group = -1,
  focus = '',
  error = '',
  lost = false,
  busy = false,
  desiredPlaying = false,
  started = false,
  legend = false,
  rackOpen = true,
  selectedSlot = -1,
  fieldChoice, rosterBar,
  feedAnchor = null,
  drawnEdits = [],
  focusedEdits = null,
  pagedFrom = null,
  conductorOpen = false,
  canShare = false,
  feedback = '',
  noticeTimer,
  drag,
  inspect;
const fresh = desks.includes(location.pathname.replace(/\/$/, ''));
let previousTargets,
  library,
  drawerOpen = false,
  selectedPiece = '',
  offset = 0,
  libraryJob,
  revision = 0,
  captureId = 0,
  openingScore = false;
const archive = new ListeningHistory(() => {
  if (drawerOpen) refreshLibrary();
});
const ids = new WeakMap();
const signing = new Set();
function stage(take, count, bar) {
  const snapshot = {...take, entries: take.entries.slice(0, count)};
  if (!ids.has(take))
    ids.set(
      take,
      addressOf({...take, titleSlot: 0, entries: []}).then((path) => path.split('.').at(-1))
    );
  const ticket = {variation: snapshot.variation ?? 0};
  const details = {
    title: bar.title,
    bars: count * 2,
    key: bar.keyLabel,
    section: bar.writing ? bar.arrangement : (bar.groove?.style ?? bar.arrangement),
    variation: snapshot.variation ?? 0
  };
  ticket.ready = Promise.all([addressOf(snapshot), ids.get(take)])
    .then(
      ([path, piece]) =>
        (ticket.row = {
          path,
          piece,
          ...details
        })
    )
    .catch(() => null);
  return ticket;
}
function capture(ticket, update = true) {
  const id = update ? ++captureId : 0,
    at = performance.timeOrigin + performance.now();
  function save(row) {
    if (!row) {
      error = 'Could not save this replay link.';
      invalidate();
      return;
    }
    archive.remember({...row, at});
    if (
      update &&
      !released && id === captureId &&
      (update !== 'audible' || row.variation === player.variation) &&
      location.pathname !== row.path
    )
      history.replaceState(history.state, '', viewURL(row.path));
    return row;
  }
  if (ticket.row) return save(ticket.row);
  const pending = ticket.ready.then(save);
  signing.add(pending);
  pending.then(() => signing.delete(pending), () => signing.delete(pending));
  return pending;
}
const pageSize = () =>
  Math.max(1, Math.min(6, Math.floor((canvas.clientHeight - (canvas.clientWidth < 590 ? 14 : 23) - 194) / 48)));
function setControl(id, caption, path) {
  let b = buttons.get(id);
  if (!b) {
    b = document.createElement(path ? 'a' : 'button');
    b.id = 'library-' + id;
    if (!path) {
      b.type = 'button';
      b.onclick = () => act(id);
    }
    b.onfocus = () => {
      focus = id;
      invalidate();
    };
    b.onblur = () => {
      focus = '';
      invalidate();
    };
    buttons.set(id, b);
  }
  b.setAttribute('aria-label', caption);
  b.textContent = caption;
  if (path) b.href = viewURL(path);
  return b;
}
function syncLibrary() {
  const nav = $('library'),
    controls = [];
  nav.dataset.revision = String(library.revision);
  $('history-summary').textContent =
    (library.piece ? 'Saved versions. ' : 'Listening history. ') + library.mode;
  for (const [i, row] of library.rows.entries()) {
    controls.push(setControl('entry' + i, 'Replay ' + row.title + ', ' + row.meta, row.path));
    if (!library.piece)
      controls.push(
        setControl(
          'versions' + i,
          (row.count ? 'View ' + row.count + ' versions of ' : 'View versions of ') + row.title
        )
      );
  }
  if (library.piece) controls.push(setControl('allpieces', 'Back to history'));
  else controls.push(setControl('transfer', 'Import history', '/music/transfer'));
  if (library.offset) controls.push(setControl('newer', 'Newer entries'));
  if (library.more) controls.push(setControl('older', 'Older entries'));
  // Retain focus on the same real control when another phrase is archived.
  for (const b of [...nav.children]) if (!controls.includes(b)) b.remove();
  controls.forEach((b, i) => {
    if (nav.children[i] !== b) nav.insertBefore(b, nav.children[i] ?? null);
  });
}
function historyRow(row) {
  return {
    ...row,
    meta: [
      row.undated ? 'Saved bookmark' : timeAgo(row.at),
      row.bars ? row.bars + ' bars' : 'Opening',
      row.variation ? 'Variation' : row.key,
      row.section
    ]
      .filter(Boolean)
      .join(' · ')
  };
}
function refreshLibrary() {
  if (!drawerOpen) return;
  const size = pageSize(),
    key = selectedPiece + '/' + offset + '/' + size;
  if (libraryJob?.key === key) {
    libraryJob.dirty = true;
    return libraryJob.promise;
  }
  const job = {key, dirty: false};
  libraryJob = job;
  job.promise = readLibrary(job, selectedPiece, offset, size).finally(() => {
    if (libraryJob !== job) return;
    libraryJob = null;
    if (job.dirty) refreshLibrary();
  });
  return job.promise;
}
async function readLibrary(job, piece, offset, size) {
  try {
    const page = await archive.list(piece, offset, size);
    if (libraryJob !== job) return;
    const rows = page.rows.map(historyRow);
    library = {
      rows,
      piece,
      more: page.more,
      offset,
      mode: archive.mode,
      revision: ++revision
    };
  } catch {
    if (libraryJob !== job) return;
    library = {rows: [], piece, offset, mode: 'History unavailable', revision: ++revision};
  }
  invalidate();
}
function drawer(open) {
  drawerOpen = open;
  selectedPiece = '';
  offset = 0;
  $('library').replaceChildren();
  $('library').hidden = !open;
  $('history').setAttribute('aria-expanded', String(open));
  if (open) {
    legend = false;
    conductorOpen = false;
    library = {
      rows: archive.preview(pageSize()).map(historyRow),
      mode: archive.mode,
      loading: true,
      revision: ++revision
    };
    refreshLibrary();
  } else {
    library = null;
    libraryJob = null;
  }
  invalidate();
}

const buttons = new Map([
  ['play', $('play')],
  ['legend', $('legend')],
  ['history', $('history')],
  ['share', $('share')],
  ['midi', $('midi')],
  ...['newscore', 'direction', 'retry', 'rack', 'environment-channel'].map((id) => [id, $(id)])
]);
const feedButtons = ['feed-newer', 'feed-older', ...Array.from({length: 4}, (_, i) => 'feed-row-' + i)];
const guidePreviews = {};
for (const guide of textureGuides) {
  const input = $(guide.id);
  buttons.set(guide.id, input);
  input.oninput = () => {
    guidePreviews[guide.id] = input.valueAsNumber;
    input.setAttribute('aria-valuetext', guide.stops[input.valueAsNumber]);
    invalidate();
  };
  const commit = () => {
    delete guidePreviews[guide.id];
    selectGuide(guide.id, input.valueAsNumber, guide.name + ' · ' + guide.stops[input.valueAsNumber]);
  };
  input.onchange = commit;
  // WebKit can finish a touch with input and pointerup, without a change event.
  input.onpointerup = () => {
    if (Object.hasOwn(guidePreviews, guide.id)) commit();
  };
  input.onpointercancel = () => {
    delete guidePreviews[guide.id];
    if (player) {
      const value = player.guide(guide.id);
      input.value = value;
      input.setAttribute('aria-valuetext', guide.stops[value]);
    }
    invalidate();
  };
}
for (const id of feedButtons) {
  const button = document.createElement('button');
  button.id = id;
  button.type = 'button';
  button.hidden = true;
  $('edit-feed').append(button);
  buttons.set(id, button);
}
for (const [value, name] of blendOptions) {
  const button = document.createElement('button');
  button.type = 'button';
  button.hidden = true;
  button.textContent = 'Style: ' + name;
  $('styles').append(button);
  buttons.set('blend-' + value, button);
}
['All', ...groupNames].forEach((label, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  b.setAttribute('aria-pressed', String(i === 0));
  $('parts').append(b);
  buttons.set('group' + (i - 1), b);
});
function status(text) {
  if ($('status').textContent !== text) $('status').textContent = text;
}
function selectNote(event) {
  fieldChoice = null;
  inspect = event;
  const caption = event ? field.describe(event) : '';
  $('note').textContent = caption;
  status(caption || 'Selection cleared');
  invalidate();
}
function draw() {
  raf = 0;
  if (!field || !player || lost || released) return;
  const frame = player.frame(),
    playing = !!player.playing,
    model = player.model;
  if (player.audioError && !playing) status(player.audioError);
  const transportPlaying = busy ? desiredPlaying : playing;
  const label = transportPlaying ? 'Pause' : 'Play';
  if ($('play').textContent !== label) $('play').textContent = label;
  $('parts').hidden = !legend;
  $('legend').setAttribute('aria-expanded', String(legend));
  $('rack').setAttribute('aria-expanded', String(rackOpen));
  $('retry').hidden = !legend || model !== 'offline';

  const data = canvas.dataset;
  if (data.model !== model) data.model = model;
  if (+data.applied !== player.stats.used) data.applied = player.stats.used;
  if (+data.compared !== player.stats.compared) data.compared = player.stats.compared;
  if (+data.revised !== player.stats.revised) data.revised = player.stats.revised;
  if (canvas.dataset.late !== String(player.stats.late)) {
    canvas.dataset.late = player.stats.late;
    if (player.stats.lastGap) canvas.dataset.lastAudioGap = JSON.stringify(player.stats.lastGap);
    else delete canvas.dataset.lastAudioGap;
  }
  if (playing && canvas.dataset.audioBar !== String(frame.bar.number)) {
    const dsp = player.instrument?.diagnostics();
    canvas.dataset.audioBar = String(frame.bar.number);
    canvas.dataset.audioReserve = Math.max(0, (player.nextAt ?? frame.time) - frame.time).toFixed(2);
    if (dsp) {
      canvas.dataset.workerZones = String(dsp.workerZones);
      canvas.dataset.fallbackZones = String(dsp.fallbackZones);
    }
  }
  if (data.group !== String(group)) data.group = String(group);
  if (frame.bar.writing && data.arrangement !== frame.bar.writing) data.arrangement = frame.bar.writing;
  if (data.playing !== String(playing)) data.playing = String(playing);
  const description =
    frame.bar.title +
    ', ' +
    frame.bar.dance +
    ', ' +
    frame.bar.keyLabel +
    '. ' +
    (frame.bar.arrangement + ', ' + frame.bar.layer) +
    ', bar ' +
    (frame.bar.position + 1) +
    ' of ' +
    frame.bar.totalBars +
    '.';
  if ($('description').textContent !== description) $('description').textContent = description;
  const conduct = player.direction(frame, conductorOpen);
  const blend = player.guide('blend');
  const texture = {};
  if (player.score.edition >= 8) {
    for (const guide of textureGuides) {
      const value = guidePreviews[guide.id] ?? player.guide(guide.id);
      if (value === undefined) continue;
      texture[guide.id] = value;
      const input = $(guide.id);
      if (input.valueAsNumber !== value) input.value = value;
      if (data[guide.id] !== String(value)) {
        data[guide.id] = String(value);
        input.setAttribute('aria-valuetext', guide.stops[value]);
      }
    }
  }
  if (data.blend !== String(blend)) {
    data.blend = String(blend);
    for (const [value] of blendOptions)
      buttons.get('blend-' + value).setAttribute('aria-pressed', String(value === blend));
  }
  if (data.conductor !== conduct.name) data.conductor = conduct.name;
  if (data.writing !== conduct.activity) data.writing = conduct.activity;
  const request = conduct.instructions.map((i) => i.label + ' ' + i.value).join(', ');
  const report =
    conduct.activity + '. ' + conduct.name +
    '. Sounding from ' +
    conduct.source +
    ' · ' +
    conduct.heard +
    (conduct.performed.length ? '. ' + conduct.performed.map(i => i.value).join('. ') : '') +
    (conduct.at
      ? '. Bar ' +
        conduct.at +
        ' from ' +
        conduct.later +
        ' · ' +
        conduct.next +
        (request ? '. Cue words: ' + request : '')
      : '') +
    (conduct.scoreView
      ? (conduct.scoreView.sustained ? '. Notes in bar ' : '. Attacks in bar ') +
        conduct.scoreView.number +
        (conduct.scoreView.sustained ? ' for pedal, upper tone, colour and figure: ' : ' for kit, bass, piano and reply: ') +
        conduct.scoreView.now.map((row) => row.length).join(', ') +
        (conduct.scoreView.next
          ? '. Queued bar ' +
            conduct.scoreView.nextNumber +
            ': ' +
            conduct.scoreView.next.map((row) => row.length).join(', ')
          : '')
      : '') +
    (conduct.rehearsal
      ? '. Compared ' +
        conduct.rehearsal.tried +
        ' phrase settings. ' +
        (conduct.rehearsal.changed ? conduct.rehearsal.aim : 'Kept the first reading') +
        '.'
      : '');
  $('direction').setAttribute('aria-expanded', String(conductorOpen));
  const harmony = frame.bar.harmony;
  const details = harmony ? report + '. ' + harmony.language + '. ' + harmony.function + '. ' + frame.bar.chord : report;
  if ($('conductor').textContent !== details) $('conductor').textContent = details;
  const env = frame.environment;
  const fieldStatus = env?.live?.caption ?? (started && !playing ? 'Playback paused.' : 'Quiet.');
  const fieldText = env ? 'Environment mixer. ' + fieldStatus : '';
  if ($('environment-readout').textContent !== fieldText) $('environment-readout').textContent = fieldText;
  const kind = env?.live?.kind ?? '';
  if (data.environment !== kind) data.environment = kind;
  if (rosterBar !== frame.bar) {
    rosterBar = frame.bar;
    const names = visibleLanes(frame.bar.palette, frame.bar.edition).map(lane => {
      const name = rackName(frame.bar, lane);
      return lane.name === name || name.startsWith(lane.name + ' · ') ? name : lane.name + ' · ' + name;
    });
    if (env) names.push('Environment');
    $('mixer-roster').textContent = 'Mixer channels. ' + names.join('. ') + '.';
  }
  const presentChoice = fieldChoice && env?.clips.find(clip => clip.id === fieldChoice.id);
  if (presentChoice) fieldChoice = presentChoice;
  const fieldCaption = fieldChoice?.id === 'channel' ? fieldText : fieldChoice?.caption;
  if (fieldCaption && $('note').textContent !== fieldCaption) $('note').textContent = fieldCaption;
  drawnEdits = focusedEdits ?? player.editFeed;
  const targets = field.paint(frame, {
    conduct,
    conductorOpen,
    playing: transportPlaying,
    model,
    group,
    focus,
    error: error || player.audioError,
    started,
    inspect,
    legend,
    rackOpen,
    selectedSlot, fieldSelection: fieldChoice?.id, fieldCaption,
    blend: drag?.guide ?? blend,
    ...texture,
    editFeed: drawnEdits, feedAnchor,
    library,
    canShare,
    feedback
  });
  // Install semantic links and their GPU hit rectangles in the same frame.
  if (library && $('library').dataset.drawn !== String(library.revision)) syncLibrary();
  if (targets !== previousTargets) {
    previousTargets = targets;
    const eventNav = $('environment-events');
    const visible = targets.filter(t => t.id.startsWith('environment-event-'));
    for (const b of [...eventNav.children]) if (!visible.some(t => t.id === b.id)) {
      if (b === document.activeElement) canvas.focus({preventScroll: true});
      buttons.delete(b.id);
      b.remove();
    }
    for (const t of visible) {
      let b = buttons.get(t.id);
      if (!b) {
        b = document.createElement('button');
        b.id = t.id;
        b.type = 'button';
        b.onclick = () => act(t.id);
        b.onfocus = () => { focus = t.id; invalidate(); };
        b.onblur = () => { focus = ''; invalidate(); };
        eventNav.append(b);
        buttons.set(t.id, b);
      }
      b.textContent = t.caption;
    }
    for (const id of [
      'share',
      'midi',
      'direction',
      ...feedButtons,
      'rack', 'environment-channel',
      ...blendOptions.map(([v]) => 'blend-' + v),
      ...textureGuides.map(({id}) => id),
      'group7',
      'group8',
      'group9'
    ]) {
      const el = buttons.get(id),
        target = targets.find((t) => t.id === id);
      el.hidden = !target;
      if (target?.caption) el.setAttribute('aria-label', target.caption);
    }
    for (const t of targets) {
      const b = buttons.get(t.id);
      if (!b) continue;
      if (t.caption) b.setAttribute('aria-label', t.caption);
      Object.assign(b.style, {left: t.x + 'px', top: t.y + 'px', width: t.w + 'px', height: t.h + 'px'});
    }
  }
  for (const b of [$('environment-channel'), ...$('environment-events').children]) {
    const pressed = String(b.id === (fieldChoice?.id === 'channel' ? 'environment-channel' : 'environment-event-' + fieldChoice?.id));
    if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed);
  }
  if (pagedFrom) {
    const pager = pagedFrom;
    pagedFrom = null;
    const first = buttons.get('feed-row-0');
    if (pager.hidden && !first.hidden) first.focus({preventScroll: true});
  }
  if (library) $('library').dataset.drawn = String(library.revision);
  if (playing) invalidate();
}
function invalidate() {
  if (!raf && !released && !document.hidden) raf = requestAnimationFrame(draw);
}
async function selectGuide(id, value, caption) {
  if (!player || released) return;
  const changed = player.setGuide(id, value);
  if (player.guide(id) !== value) return;
  rememberGuide(id, value);
  saveGuideSelection();
  if (!changed) return;
  if (!player.take && !player.initial.entries.length)
    await capture(stage(player.initial, 0, player.preview[0]));
  status(caption + ' selected for the next unwritten phrase.');
  invalidate();
}
function saveGuideSelection() {
  if (!player) return;
  try { history.replaceState({...history.state, musicGuides: player.guideSelection()}, ''); } catch {}
}
async function act(id, entryId = previousTargets?.find(t => t.id === id)?.entryId) {
  if (!player || !id || released) return;
  if (id === 'play') {
    desiredPlaying = busy ? !desiredPlaying : !player.playing;
    invalidate();
    if (busy) return;
    busy = true;
    error = '';
    try {
      do {
        if (desiredPlaying) {
          feedback = '';
          await player.play();
          if (released) return;
          canShare = false;
          started = true;
        } else {
          await player.pause();
          if (released) return;
          try {
            const take = player.shareTake();
            const heard = stage(take, take.entries.length, player.frame().bar);
            await capture(heard);
            canShare = true;
          } catch {
            error = 'Could not create this replay link.';
          }
        }
      } while (!released && desiredPlaying !== !!player.playing);
      status(error || (player.playing ? 'Playing' : 'Paused. Replay link in address bar.'));
    } catch {
      desiredPlaying = !!player.playing;
      error = player.audioError || 'Audio unavailable. Press Play to retry.';
      status(error);
    } finally {
      busy = false;
    }
  } else if (id === 'midi' && canShare) {
    try {
      const [{Score, midiFile}, take] = await Promise.all([
        import('../../score.mjs'),
        readAddress(location.pathname)
      ]);
      const score = Score.fromAddress(take),
        bars = take.entries.length ? take.entries.flatMap((e) => score.playEntry(e)) : score.pair();
      const file = new Blob([midiFile(bars)], {type: 'audio/midi'}),
        url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = bars[0].title.replace(/[^\p{L}\p{N} -]+/gu, '').trim() + '.mid';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      status('MIDI saved');
    } catch {
      error = 'Could not export this score.';
      status(error);
    }
  } else if (id === 'feed-older' || id === 'feed-newer') {
    if (entryId === undefined) return;
    feedAnchor = entryId === player.editFeed[0]?.id ? null : entryId;
    if (document.activeElement === buttons.get(id)) pagedFrom = buttons.get(id);
  } else if (id.startsWith('feed-row-')) {
    const entry = (focusedEdits ?? player.editFeed).find(row => row.id === entryId);
    if (entry?.note) selectNote(field.feedNote(entry));
    else if (entry) status(entry.summary);
  } else if (id === 'environment-channel' || id.startsWith('environment-event-')) {
    const env = player.frame().environment;
    const choice = id === 'environment-channel' ? {id: 'channel', caption: $('environment-readout').textContent}
      : env?.clips.find(region => 'environment-event-' + region.id === id);
    if (!choice) return;
    fieldChoice = fieldChoice?.id === choice.id ? null : choice;
    inspect = null;
    $('note').textContent = fieldChoice?.caption ?? '';
    status(fieldChoice?.caption ?? 'Selection cleared');
  } else if (id === 'rack') {
    rackOpen = !rackOpen;
  } else if (id.startsWith('knob-')) {
    const slot = Number(id.slice(5));
    selectedSlot = selectedSlot === slot ? -1 : slot;
  } else if (id.startsWith('blend-')) {
    const option = blendOptions.find(([v]) => id === 'blend-' + v);
    if (option) await selectGuide('blend', option[0], option[1]);
  } else if (id === 'direction') {
    conductorOpen = !conductorOpen;
  } else if (id === 'history') {
    drawer(!drawerOpen);
  } else if (id === 'transfer') {
    location.assign('/music/transfer');
  } else if (id === 'newscore') {
    if (openingScore) return;
    openingScore = true;
    // Finish the audible revision before the next document takes over.
    player.heard();
    const take = player.shareTake();
    await capture(stage(take, take.entries.length, player.frame().bar), false);
    const next = new URLSearchParams(player.guideSelection());
    release();
    location.assign(desk + '?' + next);
  } else if (id.startsWith('entry') && library) {
    const row = library.rows[Number(id.slice(5))];
    if (row) {
      release();
      location.assign(viewURL(row.path));
    }
  } else if (id.startsWith('versions') && library) {
    selectedPiece = library.rows[Number(id.slice(8))].piece;
    offset = 0;
    await refreshLibrary();
    requestAnimationFrame(() => buttons.get('allpieces')?.focus({preventScroll: true}));
  } else if (id === 'allpieces' || id === 'older' || id === 'newer') {
    if (id === 'allpieces') {
      selectedPiece = '';
      offset = 0;
    } else offset = Math.max(0, offset + (id === 'older' ? 1 : -1) * pageSize());
    await refreshLibrary();
    requestAnimationFrame(() =>
      (buttons.get('entry0')?.isConnected ? buttons.get('entry0') : $('history')).focus({preventScroll: true})
    );
  } else if (id === 'legend') {
    if (drawerOpen) drawer(false);
    legend = !legend;
    conductorOpen = false;
  } else if (id === 'share' && canShare) {
    try {
      await navigator.clipboard.writeText(location.href);
      feedback = 'Copied';
    } catch {
      feedback = 'Link in address bar';
    }
    status(feedback);
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
      feedback = '';
      invalidate();
    }, 2600);
  } else if (id === 'retry') {
    status('Loading local model');
    player.loadModel();
  } else if (id.startsWith('group')) {
    inspect = null;
    $('note').textContent = '';
    const selected = Number(id.slice(5));
    group = group === selected ? -1 : selected;
    for (const [key, b] of buttons)
      if (key.startsWith('group')) b.setAttribute('aria-pressed', String(Number(key.slice(5)) === group));
    status(group < 0 ? 'Showing all instruments' : 'Highlighting ' + groupsFor(player.frame().bar)[group]);
  }
  invalidate();
}
for (const [id, b] of buttons) {
  if (b.tagName !== 'INPUT') b.onclick = () => act(id);
  b.onfocus = () => {
    focus = id;
    if (id.startsWith('feed-row-')) focusedEdits ??= drawnEdits;
    invalidate();
  };
  b.onblur = (event) => {
    if (id.startsWith('feed-row-') && !event.relatedTarget?.id?.startsWith('feed-row-')) focusedEdits = null;
    focus = '';
    invalidate();
  };
}
canvas.addEventListener('pointerdown', (e) => {
  if (!field) return;
  canvas.focus({preventScroll: true});
  focus = '';
  invalidate();
  const id = field.hit(e.offsetX, e.offsetY);
  drag = {id, entryId: previousTargets?.find(t => t.id === id)?.entryId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY};
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!field) return;
  const hit = field.hit(e.offsetX, e.offsetY);
  canvas.style.cursor = hit ? 'pointer' : drag ? 'grabbing' : 'grab';
  if (drag?.id?.startsWith('blend-')) {
    const option = blendOptions.find(([v]) => hit === 'blend-' + v);
    if (drag.guide !== option?.[0]) {
      drag.guide = option?.[0];
      invalidate();
    }
  }
  if (drag && !drag.id) {
    const dx = (e.clientX - drag.x) / canvas.clientWidth,
      dy = (e.clientY - drag.y) / canvas.clientHeight;
    field.move(dx, dy);
    drag.x = e.clientX;
    drag.y = e.clientY;
    invalidate();
  }
});
canvas.addEventListener('pointerup', (e) => {
  const hit = field?.hit(e.offsetX, e.offsetY);
  if (drag?.id?.startsWith('blend-') && hit?.startsWith('blend-')) {
    act(hit);
  } else if (
    drag?.id &&
    drag.id === field.hit(e.offsetX, e.offsetY) &&
    Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 14
  ) {
    focus = '';
    act(drag.id, drag.entryId);
  } else if (drag && !drag.id && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 10) {
    const note = field.pick(e.offsetX, e.offsetY);
    selectNote(note);
  }
  drag = null;
  invalidate();
});
canvas.addEventListener('pointercancel', () => { drag = null; invalidate(); });
canvas.addEventListener('focus', () => {
  focus = canvas.matches(':focus-visible') ? 'score' : '';
  invalidate();
});
canvas.addEventListener('blur', () => {
  focus = '';
  invalidate();
});
canvas.addEventListener('keydown', (e) => {
  if (!field) return;
  const delta = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1}[e.key];
  if (delta) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') field.move(0, delta * 0.12);
    else if (e.shiftKey) field.move(delta * 0.12, 0);
    else return;
  } else if (e.key === 'Home') {
    field.home();
    selectNote(null);
  } else if (e.key === 'Escape') selectNote(null);
  else return;
  focus = 'score';
  e.preventDefault();
  invalidate();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && conductorOpen) {
    conductorOpen = false;
    invalidate();
    return;
  }
  if (e.key === 'Escape' && drawerOpen) {
    drawer(false);
    $('history').focus({preventScroll: true});
    return;
  }
  if (e.key === 'Escape' && legend) {
    legend = false;
    $('legend').focus({preventScroll: true});
    invalidate();
  }
  if (e.code === 'Space' && !e.repeat && !['INPUT', 'BUTTON'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    act('play');
  }
});
window.addEventListener('resize', () => {
  if (drawerOpen) refreshLibrary();
  invalidate();
});
const libraryTimer = setInterval(() => {
  if (drawerOpen && !document.hidden) refreshLibrary();
}, 30000);
document.addEventListener('visibilitychange', () => {
  player?.heard();
  invalidate();
});
function release(event) {
  if (released) return;
  player?.heard();
  // Guide selections are already saved when committed. A history write during
  // pagehide can clear the entry WebKit is restoring on Back.
  if (event?.type !== 'pagehide') saveGuideSelection();
  released = true;
  cancelAnimationFrame(raf);
  clearTimeout(noticeTimer);
  clearInterval(libraryTimer);
  player?.dispose();
  field?.dispose();
  // An audible checkpoint may still be signing when the document leaves.
  // Keep its IndexedDB handle open until that write has been handed to history.
  if (signing.size) Promise.allSettled([...signing]).then(() => archive.close());
  else archive.close();
  inspect = null;
  previousTargets = null;
  field = null;
}
// A cached document can otherwise keep its audio graph, workers and GPU
// allocations for every earlier score. Its signed URL can reopen it exactly.
window.addEventListener('pagehide', release);
window.addEventListener('pageshow', (event) => {
  if (event.persisted && released) location.reload();
});
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  if (released) return;
  lost = true;
  canvas.dataset.graphics = 'lost';
  status('Restoring score graphics');
});
canvas.addEventListener('webglcontextrestored', () => {
  if (released) return;
  lost = false;
  field?.restore();
  canvas.dataset.graphics = 'ready';
  status('Score graphics restored');
  invalidate();
});
function invalidTake() {
  const link = document.createElement('a');
  link.href = desk;
  link.textContent = 'Open a new score';
  $('loading-score')?.remove();
  $('unavailable').replaceChildren('This score link could not be verified. ', link);
  $('unavailable').hidden = false;
  document.querySelector('.semantics').hidden = true;
  canvas.hidden = true;
}
let initial;
try {
  initial = await openTake();
} catch {
  invalidTake();
}
if (initial && !released) {
  try {
    const reloading = performance.getEntriesByType('navigation')[0]?.type === 'reload';
    const restored = !fresh && (history.state?.musicGuides ?? (reloading ? initial.entries.at(-1) : null));
    player = new Player(initial.seed, invalidate, initial.tuning, initial, fresh, restored);
    player.stage = stage;
    player.onPass = (ticket) => capture(ticket, 'audible');
    player.onName = () => {
      const bar = player.frame().bar,
        take = player.shareTake();
      if ((take.variation ?? 0) === player.variation) capture(stage(take, take.entries.length, bar));
    };
    capture(stage(player.initial, initial.entries.length, player.preview[0]));
  } catch {
    invalidTake();
  }
  if (player) {
    try {
      const {createField} = await import('./roll.mjs');
      const view = await createField(canvas, initial.edition);
      if (released) view.dispose();
      else {
        field = view;
        $('loading-score')?.remove();
        canvas.dataset.mode = 'pianoroll';
        canvas.dataset.graphics = 'ready';
        invalidate();
      }
    } catch (err) {
      console.error(err);
      $('loading-score')?.remove();
      player.dispose();
      document.querySelector('.semantics').hidden = true;
      canvas.hidden = true;
      $('unavailable').hidden = false;
      status('Graphics unavailable');
    }
  }
}
