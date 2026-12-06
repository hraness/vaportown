import assert from 'node:assert/strict';

// Finite operational model for the implemented account DO queue. Stripe events
// enqueue work; event payload snapshots are never written. Each serialized read
// retrieves canonical Stripe state, then commits before the next read starts.
function explore(initial, successors, invariant) {
  const pending = [initial], seen = new Set();
  while (pending.length) {
    const state = pending.pop(), key = JSON.stringify(state);
    if (seen.has(key)) continue;
    seen.add(key); invariant(state);
    for (const next of successors(state)) pending.push(next);
  }
  return seen.size;
}
const billing = explore({ canonical: 0, stored: 0, queued: 0, captured: null }, (s) => {
  const next = [];
  if (s.canonical < 2 && s.queued < 2) next.push({ ...s, canonical: s.canonical + 1, queued: s.queued + 1 });
  // Duplicate and out-of-order deliveries have the same effect: a fresh read.
  if (s.queued < 2) next.push({ ...s, queued: s.queued + 1 });
  if (s.queued > 0 && s.captured === null) next.push({ ...s, queued: s.queued - 1, captured: s.canonical });
  if (s.captured !== null) next.push({ ...s, stored: s.captured, captured: null });
  return next;
}, (s) => {
  assert.ok(s.stored <= s.canonical, 'stored truth cannot come from the future');
  if (s.captured !== null) assert.ok(s.captured >= s.stored, 'serialized reads cannot rewind entitlement');
  if (s.queued === 0 && s.captured === null) assert.equal(s.stored, s.canonical, 'drained queue converges to current provider truth');
});
const pairing = explore({ approved: false, consumed: false, issued: 0, revoked: false }, (s) => {
  const next = [];
  if (!s.approved && !s.consumed) next.push({ ...s, approved: true });
  if (s.approved && !s.consumed) next.push({ ...s, consumed: true, issued: 1 });
  if (s.issued && !s.revoked) next.push({ ...s, revoked: true });
  // Failed atomic transactions, duplicate polls and duplicate revokes are stutters.
  return next;
}, (s) => {
  assert.ok(s.issued <= 1, 'one pairing code can issue at most one credential');
  assert.equal(s.consumed, s.issued === 1, 'code consumption and credential insertion commit together');
  assert.ok(!s.revoked || s.issued === 1, 'only issued credentials may be revoked');
});
// A committed projection, change sequence and quota debit share one tenant
// transaction. Losing the acknowledgement permits another delivery. Reserving
// an R2 digest before its PUT leaves a recoverable reservation on interruption.
const sync = explore({ delivered: 0, head: 0, charged: 0, ack: false, reserved: false, stored: false }, (s) => {
  const next = [];
  if (s.delivered < 2) {
    next.push({ ...s, delivered: s.delivered + 1 }); // drop before commit
    next.push({ ...s, delivered: s.delivered + 1, head: 1, charged: 1 }); // lost ack
    next.push({ ...s, delivered: s.delivered + 1, head: 1, charged: 1, ack: true });
  }
  if (!s.reserved) next.push({ ...s, reserved: true });
  if (s.reserved) next.push({ ...s, stored: true });
  return next;
}, s => {
  assert.equal(s.head, s.charged, 'each accepted edit has exactly one quota charge');
  assert.ok(!s.ack || s.head === 1, 'only committed operations may be acknowledged');
  assert.ok(!s.stored || s.reserved, 'object capacity precedes storage');
});
console.log(`Relay admission: ${billing + pairing + sync} states checked.`);
