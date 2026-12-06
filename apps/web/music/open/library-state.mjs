// Each heard piece gets its own localStorage entry. A tab can update one piece
// without writing an older copy of another tab's listening history.
const prefix = 'vapor-music.heard.v1.';
const titlePrefix = 'vapor-music.name.v1.';
const timePrefix = 'vapor-music.last-play.v1.';
export const historyLimit = 40;
const header = /^v(?:19|[2-9]\d|\d{3,})(?:\.[^/]*)?(?=\/|$)/;

export function linkTitle(input) {
  return input.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, ' ').trim();
}

export function renameScore(score, title) {
  const match = header.exec(score), name = linkTitle(title);
  if (!match || !name) throw new RangeError('Use a name with a letter A–Z or a number.');
  const version = match[0].split('.')[0];
  return version + '.' + name.replaceAll(' ', '-') + score.slice(match[0].length);
}

// The starting music, including its seed, identifies a generation. Renaming
// preserves that identity. Autoplay keeps it while revising the saved score.
function musicOf(score) {
  return score.replace(header, word => word.split('.')[0]);
}

function fingerprint(music) {
  let hash = 2166136261;
  for (let i = 0; i < music.length; i++) hash = Math.imul(hash ^ music.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(36).toUpperCase().padStart(7, '0').slice(-5);
}

// Two bars, measured from the first sounding note, compressed into 24 columns
// of twelve pitch bands. Held notes and rests survive the reduction.
export function scoreSketch({events, sections}) {
  const columns = Array(24).fill(0), first = events[0];
  if (!first) return columns;
  const section = sections[first.section];
  const window = 2 * section.beatsPerBar * 60 / section.tempo;
  const notes = [];
  let low = 127, high = 0;
  for (const note of events) {
    if (note.t >= first.t + window) break;
    low = Math.min(low, note.pitch);
    high = Math.max(high, note.pitch);
    notes.push(note);
  }
  for (const note of notes) {
    const column = Math.floor((note.t - first.t) * 24 / window);
    const end = Math.min(24, Math.ceil((note.t + note.d - first.t) * 24 / window));
    const band = high === low ? 5 : Math.round(11 * (note.pitch - low) / (high - low));
    for (let x = column; x < Math.max(column + 1, end); x++) columns[x] |= 1 << band;
  }
  return columns;
}

const newest = (a, b) => b.at - a.at || a.id.localeCompare(b.id);
function validRow(row) {
  return row && typeof row.text === 'string' && header.test(row.text) &&
    typeof row.title === 'string' && typeof row.recipe === 'string' && typeof row.key === 'string' &&
    Number.isFinite(row.at) && Math.abs(row.at) <= 8.64e15 && Number.isFinite(row.seconds) && Number.isFinite(row.tempo) &&
    Array.isArray(row.sketch) && row.sketch.length === 24 && row.sketch.every(n => Number.isInteger(n) && n >= 0 && n < 4096);
}

/** Writes begin only after heard(). A previously heard row may also be renamed while paused. */
export function listeningHistory(store, clock = Date.now) {
  const memory = new Map();
  let current, alreadyHeard = false, saved = false, persistent = !!store;

  function read(key) {
    if (memory.has(key)) return memory.get(key);
    try { return store?.getItem(key); } catch { persistent = false; }
  }
  function write(key, value) {
    try {
      store.setItem(key, value);
      memory.delete(key);
    } catch {
      memory.set(key, value);
      persistent = false;
    }
  }
  function entry(id) {
    try {
      const row = JSON.parse(read(prefix + id) ?? 'null');
      if (!validRow(row)) return null;
      // A tab extending an old score must not undo a name or listen from another tab.
      const title = read(titlePrefix + id), at = Number(read(timePrefix + id));
      if (title && title === linkTitle(title)) {
        row.title = title;
        row.text = renameScore(row.text, title);
      }
      if (Number.isFinite(at) && at > row.at && at <= 8.64e15) row.at = at;
      return {...row, id};
    } catch { return null; }
  }
  function rows() {
    const keys = new Set(memory.keys());
    try {
      for (let i = 0; store && i < store.length; i++) keys.add(store.key(i));
    } catch { persistent = false; }
    const found = [];
    for (const key of keys) {
      if (!key?.startsWith(prefix)) continue;
      const id = key.slice(prefix.length);
      const row = header.test(id) && entry(id);
      if (row) found.push(row);
    }
    return found.sort(newest);
  }
  function writeScore() {
    const {id, ...row} = current;
    write(prefix + id, JSON.stringify(row));
  }
  function trim() {
    for (const old of rows().slice(historyLimit)) {
      for (const namespace of [prefix, titlePrefix, timePrefix]) {
        const key = namespace + old.id;
        memory.delete(key);
        try { store?.removeItem(key); } catch { /* read-only storage */ }
      }
    }
  }

  function select(text, track, performance, recipe = '') {
    const music = musicOf(text);
    const prior = rows().find(row => musicOf(row.text) === music || row.id === music);
    current = {
      id: prior?.id ?? music, text, title: track.title || 'Untitled', recipe: recipe || prior?.recipe || '',
      tempo: performance.sections[0]?.tempo ?? track.tempo, key: performance.sections[0]?.keyLabel ?? '',
      seconds: performance.seconds, sketch: prior?.sketch ?? scoreSketch(performance), at: prior?.at ?? 0,
    };
    alreadyHeard = false;
    saved = !!prior;
    return current.recipe;
  }

  return {
    select,
    get current() { return current; },
    get persistent() { return persistent; },
    rows: () => rows().slice(0, historyLimit).map(row => ({...row, code: fingerprint(row.id)})),
    heard() {
      if (!current || alreadyHeard) return false;
      alreadyHeard = true;
      current.at = clock();
      if (entry(current.id)) write(timePrefix + current.id, String(current.at));
      else writeScore();
      saved = true;
      trim();
      return true;
    },
    revise(text, track, performance) {
      current.text = text;
      current.title = track.title || 'Untitled';
      current.seconds = performance.seconds;
      if (saved && entry(current.id)) writeScore();
    },
    rename(name) {
      const title = linkTitle(name);
      current.text = renameScore(current.text, title);
      current.title = title;
      if (saved && entry(current.id)) write(titlePrefix + current.id, title);
      return {score: current.text, title};
    },
  };
}
