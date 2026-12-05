// Each URL is immutable. One transaction inserts its first-seen revision and
// updates the movement's latest revision, including when another tab is playing.
const prefix = 'musicbox.revision.';
const memoryLimit = 128;
const keyOf = (path) => prefix + path.slice(path.lastIndexOf('.') + 1);
const newest = (a, b) => b.at - a.at || b.path.localeCompare(a.path);
const req = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
export function timeAgo(at, now = Date.now()) {
  const seconds = Math.max(0, Math.floor((now - at) / 1000));
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return Math.floor(seconds / 60) + 'm ago';
  if (seconds < 86400) return Math.floor(seconds / 3600) + 'h ago';
  if (seconds < 86400 * 30) return Math.floor(seconds / 86400) + 'd ago';
  return new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric', year: 'numeric'}).format(at);
}
function connect() {
  return new Promise((resolve) => {
    const open = indexedDB.open('musicbox-listening-history', 1);
    let blocked = false;
    open.onupgradeneeded = () => {
      const db = open.result;
      db.createObjectStore('pieces', {keyPath: 'piece'}).createIndex('at', 'at');
      db.createObjectStore('revisions', {keyPath: 'path'}).createIndex('pieceTime', ['piece', 'at']);
    };
    open.onerror = () => resolve(null);
    open.onblocked = () => { blocked = true; resolve(null); };
    open.onsuccess = () => {
      if (blocked) open.result.close();
      else resolve(open.result);
    };
  });
}
function* journalRows(store) {
  if (!store) return;
  try {
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const row = JSON.parse(store.getItem(key));
        if (row && typeof row.path === 'string' && key === keyOf(row.path) &&
            typeof row.title === 'string' && Number.isFinite(row.at)) yield row;
      } catch {}
    }
  } catch {}
}
function insert(db, rows) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['pieces', 'revisions'], 'readwrite');
    const revisions = tx.objectStore('revisions'),
      pieces = tx.objectStore('pieces'),
      fresh = new Map();
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error);
    let remaining = rows.length;
    function finishRow() {
      if (--remaining) return;
      for (const [piece, update] of fresh) {
        const prior = pieces.get(piece);
        prior.onsuccess = () => {
          const old = prior.result;
          pieces.put({
            ...(!old || newest(update.row, old) < 0 ? update.row : old),
            count: (old?.count ?? 0) + update.count
          });
        };
      }
    }
    for (const row of rows) {
      const add = revisions.add(row);
      add.onsuccess = () => {
        const group = fresh.get(row.piece);
        if (!group) fresh.set(row.piece, {row, count: 1});
        else {
          group.count++;
          if (newest(row, group.row) < 0) group.row = row;
        }
        finishRow();
      };
      add.onerror = (event) => {
        if (add.error?.name !== 'ConstraintError') return;
        event.preventDefault();
        event.stopPropagation();
        finishRow();
      };
    }
  });
}
function readPage(tx, piece, offset, size) {
  const store = piece ? 'revisions' : 'pieces';
  const index = tx.objectStore(store).index(piece ? 'pieceTime' : 'at');
  const range = piece ? IDBKeyRange.bound([piece, 0], [piece, Number.MAX_VALUE]) : null;
  const cursor = index.openCursor(range, 'prev'),
    rows = [];
  return new Promise((resolve, reject) => {
    let skip = offset;
    cursor.onerror = () => reject(cursor.error);
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c || rows.length === size) return resolve({rows, more: !!c});
      if (skip) {
        c.advance(skip);
        skip = 0;
        return;
      }
      rows.push(c.value);
      c.continue();
    };
  });
}
export class ListeningHistory {
  constructor(change) {
    this.change = change;
    this.pending = new Map();
    this.recent = new Map();
    this.unjournaled = new Set();
    this.readJournal = true;
    this.mode = 'On this device';
    this.db = connect().catch(() => null);
    try {
      this.store = window.localStorage;
    } catch {}
    try {
      this.channel = new BroadcastChannel('musicbox-history');
      this.channel.onmessage = () => this.change();
    } catch {}
    this.onStorage = (event) => {
      if (!event.key?.startsWith(prefix)) return;
      if (event.newValue) {
        try {
          const row = JSON.parse(event.newValue);
          if (!this.readJournal) this.pending.set(row.path, row);
        } catch {}
      } else if (event.oldValue) {
        try {
          this.pending.delete(JSON.parse(event.oldValue).path);
        } catch {}
      }
      this.change();
      this.flush();
    };
    window.addEventListener('storage', this.onStorage);
    this.ready = this.db;
    this.flush();
  }
  flush() {
    if (this.closed) return this.closing;
    return this.writing ??= this.write().finally(() => {
      this.writing = null;
      if (this.pending.size && !this.closed && !this.storageUnavailable) this.flush();
    });
  }
  async write() {
    try {
      const db = await this.db;
      if (!db) return this.useJournal();
      while (true) {
        const batch = new Map();
        for (const row of this.pending.values()) {
          batch.set(row.path, row);
          if (batch.size === 128) break;
        }
        if (this.readJournal && batch.size < 128) {
          for (const row of journalRows(this.store)) {
            batch.set(row.path, row);
            if (batch.size === 128) break;
          }
        }
        if (!batch.size) {
          this.readJournal = false;
          this.storageUnavailable = false;
          break;
        }
        const rows = [...batch.values()];
        await insert(db, rows);
        let journalReadOnly = false;
        for (const row of rows) {
          this.pending.delete(row.path);
          this.unjournaled.delete(row.path);
          try {
            this.store?.removeItem(keyOf(row.path));
          } catch { journalReadOnly = true; }
        }
        this.channel?.postMessage(1);
        this.change();
        if (journalReadOnly) break;
      }
    } catch {
      this.useJournal();
    } finally {
      const mode = this.unjournaled.size ? 'This tab only · latest ' + memoryLimit + ' versions' : 'On this device';
      if (this.mode !== mode) {
        this.mode = mode;
        this.change();
      }
    }
  }
  useJournal() {
    // When IndexedDB is denied or full, the on-disk journal remains the source
    // of truth. Only rows that couldn't be saved anywhere need to stay in RAM.
    this.readJournal = this.storageUnavailable = true;
    for (const path of this.pending.keys()) if (!this.unjournaled.has(path)) this.pending.delete(path);
    while (this.unjournaled.size > memoryLimit) {
      const oldest = this.unjournaled.values().next().value;
      this.unjournaled.delete(oldest);
      this.pending.delete(oldest);
    }
  }
  preview(size) {
    const groups = new Map();
    const recent = [...this.recent.values()].sort(newest);
    for (const row of recent) if (!groups.has(row.piece)) groups.set(row.piece, row);
    return [...groups.values()].slice(0, size);
  }
  remember(row) {
    // Existing tabs use the original path as their IndexedDB primary key.
    // Keep one first-seen row while public links use the shorter address.
    if (row.path.startsWith('/music/')) row = {...row, path: row.path.replace('/music/', '/musicbox/')};
    if (this.pending.has(row.path) || this.recent.has(row.path)) return;
    // Synchronous write-ahead copy survives closing the tab before IDB commits.
    let journaled = false;
    try {
      const key = keyOf(row.path),
        prior = this.store.getItem(key);
      if (prior) row = JSON.parse(prior);
      else this.store.setItem(key, JSON.stringify(row));
      journaled = true;
    } catch {
      if (!this.finished) this.unjournaled.add(row.path);
    }
    // A previously staged signature can finish on pagehide after close(). Its
    // synchronous journal entry will be imported when the owner returns.
    if (this.closed) {
      if (!journaled && !this.finished) this.pending.set(row.path, row);
      return;
    }
    if (!this.readJournal || this.unjournaled.has(row.path)) this.pending.set(row.path, row);
    if (this.storageUnavailable) this.useJournal();
    this.recent.set(row.path, row);
    if (this.recent.size > 64) this.recent.delete(this.recent.keys().next().value);
    this.change();
    this.flush();
  }
  close() {
    if (this.closing) return this.closing;
    this.closed = true;
    this.change = () => {};
    window.removeEventListener('storage', this.onStorage);
    this.closing = (async () => {
      await this.writing;
      // Include any row accepted while the previous transaction was committing,
      // even when localStorage was disabled and IndexedDB is its only copy.
      do { await this.write(); } while (this.pending.size && !this.storageUnavailable);
      this.finished = true;
      (await this.db)?.close();
      this.channel?.close();
      this.channel = null;
      this.pending.clear();
      this.unjournaled.clear();
      this.recent.clear();
    })();
    return this.closing;
  }
  async list(piece, offset, size) {
    await this.ready;
    const db = await this.db;
    if (this.closed) return {rows: [], more: false};
    let source = this.pending;
    if (this.readJournal) {
      source = new Map(source);
      for (const row of journalRows(this.store)) source.set(row.path, row);
    }
    const pending = [...source.values()].filter((row) => !piece || row.piece === piece);
    const tx = db?.transaction(['pieces', 'revisions']);
    if (tx && !pending.length) return readPage(tx, piece, offset, size);
    const field = piece ? 'path' : 'piece';
    const compare = (a, b) => b.at - a.at || (a[field] < b[field] ? 1 : a[field] > b[field] ? -1 : 0);
    const touched = [...new Set(pending.map((r) => r.piece))];
    // At most P pending rows can move P durable groups across a page boundary.
    // Read a bounded window plus the affected keys in one consistent snapshot.
    const skip = tx ? Math.max(0, offset - pending.length - 1) : 0;
    const [page, exists, prior] = tx
      ? await Promise.all([
          readPage(tx, piece, skip, size + 3 * pending.length + 2),
          Promise.all(pending.map((r) => req(tx.objectStore('revisions').getKey(r.path)))),
          piece ? [] : Promise.all(touched.map((id) => req(tx.objectStore('pieces').get(id))))
        ])
      : [{rows: [], more: false}, [], []];
    if (skip && !page.rows.length) return {rows: [], more: false};
    const before = new Map(touched.map((id, i) => [id, prior[i]]));
    const updates = new Map();
    pending.forEach((row, i) => {
      if (exists[i] !== undefined) return;
      if (piece) updates.set(row.path, row);
      else {
        const old = updates.get(row.piece) ?? before.get(row.piece);
        updates.set(row.piece, {...(!old || newest(row, old) < 0 ? row : old), count: (old?.count ?? 0) + 1});
      }
    });
    const rows = new Map(page.rows.map((r) => [r[field], r])),
      first = page.rows[0];
    let preceding = skip;
    for (const [id, row] of updates) {
      const old = !piece && before.get(id);
      if (skip && old && compare(old, first) < 0) preceding--;
      rows.delete(id);
      if (skip && compare(row, first) < 0) preceding++;
      else rows.set(id, row);
    }
    const start = offset - preceding,
      all = [...rows.values()].sort(compare);
    return {rows: all.slice(start, start + size), more: page.more || all.length > start + size};
  }
}
