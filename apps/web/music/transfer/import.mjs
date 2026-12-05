import {addressOf, readAddress} from '../musicbox/address.mjs';
import {checkedGuides, firstHearing, format, guidePrefix, journalPrefix, maxBytes, maxRows, openDatabase, portableRow, savedGuides, version} from './format.mjs';

const guideReceipt = '\u0000music-transfer-guides'; // No "at" field, so this never appears in the listening index.
const legacyPath = path => path.replace('/music/', '/musicbox/');
const storageKey = row => journalPrefix + row.path.split('.').at(-1);

export async function readTransfer(file) {
  if (!file || !file.size || file.size > maxBytes) throw Error('Choose a listening-history JSON file of up to 64 MiB.');
  let data;
  try { data = JSON.parse(await file.text()); }
  catch { throw Error('This file is not valid JSON. Choose the file downloaded from Portal Music.'); }
  if (data?.format !== format || data.version !== version) throw Error('This file is not a supported Portal Music history export.');
  if (!Array.isArray(data.revisions) || data.revisions.length > maxRows) throw Error('The file has too many revisions or no revision list.');
  const guides = checkedGuides(data.guides), unique = new Map();
  for (const source of data.revisions) {
    const row = portableRow(source);
    unique.set(row.path, firstHearing(unique.get(row.path), row));
  }
  const rows = [...unique.values()].sort((a,b) => a.path < b.path ? -1 : 1);
  for (let i = 0; i < rows.length; i += 24) {
    await Promise.all(rows.slice(i,i+24).map(async row => {
      let take;
      try { take = await readAddress(row.path); }
      catch { throw Error('A saved score has an invalid signature or edition. No history was imported.'); }
      row.piece = (await addressOf({...take,titleSlot:0,entries:[]})).split('.').at(-1);
      row.bars = 2 * take.entries.length;
      row.variation = take.variation ?? 0;
    }));
  }
  return {rows, guides};
}

function guideChanges(store, incoming, mode) {
  if (mode === 'none' || !Object.keys(incoming).length) return [];
  if (!store) throw Error('Guide settings cannot be stored in this browser. Choose “History only” to continue.');
  const current = savedGuides(store), changes = [];
  for (const [name,value] of Object.entries(incoming)) {
    if (mode === 'missing' && Object.hasOwn(current,name) || current[name] === value) continue;
    const key = guidePrefix + name;
    changes.push({key, before:store.getItem(key), after:String(value)});
  }
  if (changes.length) {
    // Fail before opening the history transaction on a read-only or full store.
    const probe = 'musicbox.transfer.probe.' + crypto.randomUUID();
    try { store.setItem(probe, '1'); store.removeItem(probe); }
    catch { throw Error('Guide settings cannot be stored. Choose “History only” or free space and retry.'); }
  }
  return changes;
}

function settleGuides(db, store) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('pieces','readwrite'), pieces = tx.objectStore('pieces');
    let failure, applied = 0;
    const pending = pieces.get(guideReceipt);
    pending.onsuccess = () => {
      if (!pending.result) return;
      const changed = [];
      try {
        for (const {key,before,after} of pending.result.changes) {
          const current = store.getItem(key);
          // A subsequent manual selection takes precedence over an interrupted import.
          if (current === before) { store.setItem(key, after); changed.push({key,before,after}); }
          if (current === before || current === after) applied++;
        }
        pieces.delete(guideReceipt);
      } catch {
        for (const {key,before,after} of changed.reverse()) {
          try {
            if (store.getItem(key) === after) {
              if (before === null) store.removeItem(key); else store.setItem(key,before);
            }
          } catch {}
        }
        failure = Error('History is saved. Guide settings are waiting for storage space. Free space and reopen this page to finish.');
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve(applied);
    tx.onabort = () => reject(failure ?? tx.error);
  });
}
export async function finishPendingSettings() {
  const {db} = await openDatabase(false);
  if (db) try { let store; try { store = localStorage; } catch {} await settleGuides(db, store); }
  finally { db.close(); }
}

function writeRevisions(db, rows, changes, store) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['pieces','revisions'],'readwrite');
    const revisions = tx.objectStore('revisions'), pieces = tx.objectStore('pieces');
    const touched = new Set();
    let position = 0, added = 0, failure;
    function abort(error) { failure = error; tx.abort(); }
    function next() {
      if (position === rows.length) {
        // If an older timestamp replaced a group's latest row, choose its
        // new latest directly from the compound index after all writes.
        for (const piece of touched) {
          const range = IDBKeyRange.bound([piece,0],[piece,Number.MAX_VALUE]);
          const index = revisions.index('pieceTime'), count = index.count(range);
          const last = index.openCursor(range,'prev');
          last.onsuccess = () => {
            if (last.result) pieces.put({...last.result.value, count:count.result});
            else pieces.delete(piece);
          };
        }
        if (changes.length) pieces.put({piece:guideReceipt,changes});
        return;
      }
      const row = rows[position++], primary = legacyPath(row.path);
      const prior = revisions.get(primary), alias = revisions.get(row.path);
      alias.onsuccess = () => {
        try {
          let winner = row;
          const existing = [prior.result, alias.result].filter(Boolean);
          const journal = store?.getItem(storageKey(row));
          if (journal) {
            const staged = portableRow(JSON.parse(journal), true);
            if (staged.path !== row.path) throw Error('A local listening journal entry is inconsistent.');
            existing.push(staged);
          }
          for (const saved of existing) {
            winner = firstHearing(winner, portableRow(saved, true));
            if (saved.piece) touched.add(saved.piece);
          }
          if (!existing.length) added++;
          if (alias.result) revisions.delete(row.path);
          revisions.put({...winner,path:primary,piece:row.piece,bars:row.bars,variation:row.variation});
          touched.add(row.piece);
          next();
        } catch (e) { abort(e); }
      };
    }
    const pending = pieces.get(guideReceipt);
    pending.onsuccess = () => {
      if (changes.length && pending.result) abort(Error('Another settings transfer is finishing. Retry the import.'));
      else next();
    };
    tx.oncomplete = () => resolve(added);
    tx.onabort = () => reject(failure ?? tx.error ?? Error('The history could not be saved.'));
  });
}

export async function importTransfer(preview, mode = 'missing') {
  if (!['missing','replace','none'].includes(mode)) throw Error('Choose how to import guide settings.');
  async function commit() {
    const {db} = await openDatabase();
    if (!db) throw Error('This browser could not open its listening database. Allow on-device storage and retry the same file.');
    let store;
    try { localStorage.getItem(guidePrefix+'blend'); store = localStorage; } catch {}
    try {
      const hasGuides = mode !== 'none' && Object.keys(preview.guides).length > 0;
      if (hasGuides) await settleGuides(db,store);
      const changes = guideChanges(store,preview.guides,mode);
      const added = await writeRevisions(db,preview.rows,changes,store);
      const guides = changes.length ? await settleGuides(db,store) : 0;
      try { const channel = new BroadcastChannel('musicbox-history'); channel.postMessage(1); channel.close(); } catch {}
      return {added, existing:preview.rows.length-added, guides};
    } finally { db.close(); }
  }
  return navigator.locks ? navigator.locks.request('vapor-music-listening-import', commit) : commit();
}
