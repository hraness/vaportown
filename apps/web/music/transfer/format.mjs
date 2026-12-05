// The two sites use this versioned, local file format. Score identity lives in
// the signed path. Display labels never supply a link or a history grouping.
export const format = 'vapor-music-listening-history';
export const version = 1;
export const maxBytes = 64 * 1024 * 1024;
export const maxRows = 100000;
export const guideNames = ['blend', 'harmony', 'density', 'atmosphere'];
export const guidePrefix = 'musicbox.guide.';
export const journalPrefix = 'musicbox.revision.';
export const sessionKey = 'musicbox.transfer.tab.v1';

export function validGuide(name, value) {
  return name === 'blend' && value === 'auto' || Number.isInteger(value) && value >= 0 && value <= 4;
}
export function savedGuides(store) {
  const result = {};
  if (store) for (const name of guideNames) {
    const raw = store.getItem(guidePrefix + name);
    const value = typeof raw === 'string' && /^[0-4]$/.test(raw) ? Number(raw) : raw;
    if (validGuide(name, value)) result[name] = value;
  }
  return result;
}
export function checkedGuides(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(name => !guideNames.includes(name) || !validGuide(name, value[name])))
    throw Error('The file contains an invalid listening setting.');
  return value;
}

function label(value, optional = false) {
  if (optional && value == null) return '';
  if (typeof value !== 'string' || value.length > 256 || /[\u0000-\u001f\u007f]/.test(value) || !optional && !value.trim())
    throw Error('A saved score has an invalid label.');
  return value;
}
export function canonicalPath(path, allowLegacy = false) {
  if (typeof path !== 'string' || path.length > 7603) throw Error('A score address is invalid.');
  const result = allowLegacy ? path.replace(/^\/musicbox\//, '/music/') : path;
  if (result.length > 7600 || !/^\/music\/v[1-9][0-9]?\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(result))
    throw Error('A score address is invalid.');
  return result;
}
export function portableRow(row, allowLegacy = false) {
  if (!row || !Number.isFinite(row.at) || row.at < 0 || row.at > 8640000000000000 ||
      row.undated !== undefined && (row.undated !== true || row.at !== 0))
    throw Error('A saved revision has an invalid listening time.');
  return {path: canonicalPath(row.path, allowLegacy), at: row.at, title: label(row.title),
    key: label(row.key, true), section: label(row.section, true), ...(row.undated ? {undated: true} : {})};
}
// History keeps a signature's first hearing. Equal times have a stable tie
// break so two copies imported in either order produce the same library.
export function firstHearing(a, b) {
  if (!a) return b;
  if (!b) return a;
  if (!!a.undated !== !!b.undated) return a.undated ? b : a;
  if (a.at !== b.at) return a.at < b.at ? a : b;
  const compare = (x, y) => x < y ? -1 : x > y ? 1 : 0;
  return (compare(a.title, b.title) || compare(a.key, b.key) || compare(a.section, b.section)) <= 0 ? a : b;
}
export function openDatabase(create = true) {
  return new Promise((resolve) => {
    let open;
    try { open = indexedDB.open('musicbox-listening-history', 1); }
    catch { resolve({db: null, available: false}); return; }
    let empty = false, blocked = false;
    open.onupgradeneeded = () => {
      if (!create) { empty = true; open.transaction.abort(); return; }
      const db = open.result;
      db.createObjectStore('pieces', {keyPath:'piece'}).createIndex('at', 'at');
      db.createObjectStore('revisions', {keyPath:'path'}).createIndex('pieceTime', ['piece','at']);
    };
    open.onblocked = () => { blocked = true; resolve({db:null, available:false}); };
    open.onerror = () => resolve({db:null, available:empty});
    open.onsuccess = () => {
      if (blocked) open.result.close();
      else resolve({db:open.result, available:true});
    };
  });
}
