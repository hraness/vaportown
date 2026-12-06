import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createDjSession} from '../../apps/web/music/open/dj-session.mjs';

const tick = () => new Promise<void>(done => setImmediate(done));
type Packet = {type: string; [key: string]: unknown};

function profile(seed: number, useStorage = false) {
  let state = seed >>> 0;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0);
  const peers = new Set<Channel>();
  const documents = new Set<ReturnType<typeof tab>>();
  const stored = new Map<string, string>();
  let holder = '', serial = 0, dropReplies = false;
  let now = 0, nextTimer = 0;
  const timers = new Map<number, {at: number; run: () => void}>();
  function advance(ms: number) {
    now += ms;
    for (const [id, timer] of timers) {
      if (timer.at <= now) { timers.delete(id); timer.run(); }
    }
  }

  class Channel {
    onmessage?: (event: {data: Packet}) => void;
    constructor() { peers.add(this); }
    postMessage(message: Packet) {
      if (dropReplies && message.type === 'reply') return;
      for (const peer of peers) {
        if (peer === this) continue;
        const copies = 1 + random() % 3;
        for (let copy = 0; copy < copies; copy++)
          queueMicrotask(() => { if (peers.has(peer)) peer.onmessage?.({data: structuredClone(message)}); });
      }
    }
    close() { peers.delete(this); }
  }

  function tab(name: string) {
    const events = new EventTarget();
    const sendStorage = (key: string, newValue: string | null) => {
      for (const other of documents) {
        if (other === doc) continue;
        queueMicrotask(() => other.dispatchEvent(Object.assign(new Event('storage'), {
          key, newValue, storageArea: other.localStorage,
        })));
      }
    };
    const doc = Object.assign(events, {
      BroadcastChannel: useStorage ? undefined : Channel,
      crypto: {randomUUID: () => 'uuid-' + ++serial},
      setTimeout(run: () => void, delay: number) {
        const id = ++nextTimer;
        timers.set(id, {at: now + delay, run});
        return id;
      },
      clearTimeout(id: number) { timers.delete(id); },
      localStorage: {
        setItem(key: string, value: string) { stored.set(key, value); sendStorage(key, value); },
        removeItem(key: string) { stored.delete(key); sendStorage(key, null); },
      },
      navigator: {locks: {
        async request(lock: string, options: {ifAvailable: boolean}, receive: (lock: object | null) => unknown) {
          assert.equal(lock, 'vapor-music-audio-v1');
          assert.equal(options.ifAvailable, true);
          await Promise.resolve();
          if (holder) return receive(null);
          holder = name;
          try { return await receive({name: lock}); }
          finally { assert.equal(holder, name); holder = ''; }
        },
        async query() { return {held: holder ? [{name: 'vapor-music-audio-v1'}] : []}; },
      }},
    });
    documents.add(doc);
    return doc;
  }
  return {tab, stored, random, advance, dropReplies(on: boolean) { dropReplies = on; }};
}

async function simulate(seed: number, storage: boolean) {
  const world = profile(seed, storage);
  const browsers = [world.tab('a'), world.tab('b'), world.tab('c')];
  const accepted = new Set<string>();
  const desks = browsers.map((browser, index) => createDjSession({
    browser, timeout: 40, getContext: () => ({score: 'source-' + index}),
    async accept(request: {sessionId: string; requestId: string}) {
      await tick();
      const key = request.sessionId + '/' + request.requestId;
      assert.ok(!accepted.has(key), 'A request reaches the deck once, even when messages are duplicated.');
      accepted.add(key);
      return {status: 'queued', queuePosition: accepted.size};
    },
  }));
  const trace: string[] = [];
  try {
    assert.equal((await desks[0].context()).status, 'idle');
    for (let turn = 0; turn < 8; turn++) {
      const first = world.random() % 3;
      const order = [first, (first + 1) % 3, (first + 2) % 3];
      const claims = await Promise.all(order.map(index => desks[index].claim()));
      assert.deepEqual(claims.map(value => value.status), ['owner', 'busy', 'busy']);
      const owner = desks[first], guest = desks[order[1]];
      assert.equal(desks.filter(desk => desk.sessionId).length, 1);
      const id = owner.sessionId;
      browsers[first].dispatchEvent(new Event('blur'));
      const discovery = await guest.context();
      assert.deepEqual(discovery.context, {score: 'source-' + first, sessionId: id});
      const request = {version: 1, sessionId: id, requestId: 'agent-1', score: 'v19.Next/tempo=120'};
      const [one, duplicate] = await Promise.all([guest.submit(request), desks[order[2]].submit(request)]);
      assert.equal(one.status, 'queued');
      assert.deepEqual(duplicate, one);
      assert.equal((await guest.submit({...request, score: 'another'})).reason, 'request-id-conflict');
      assert.equal(accepted.size, turn + 1);
      if (turn % 2) {
        browsers[first].dispatchEvent(new Event('pagehide'));
        assert.equal((await owner.claim()).status, 'unavailable');
        browsers[first].dispatchEvent(new Event('pageshow'));
        assert.equal(owner.sessionId, null);
      } else owner.release();
      await tick();
      assert.equal((await guest.submit(request)).status, 'stale');
      assert.equal(world.stored.size, 0, 'The storage fallback leaves no score or context on disk.');
      trace.push(first + '/' + id + '/' + one.queuePosition);
    }
  } finally { for (const desk of desks) desk.close(); }
  return trace;
}

test('contended players survive duplication, focus loss, freeze and stale submissions', async () => {
  const seed = Number(process.env.DST_SEED ?? 175);
  for (const storage of [false, true]) {
    assert.deepEqual(await simulate(seed, storage), await simulate(seed, storage));
  }
});

test('unconfirmed submissions use the same receipt after retry, and idle pending claims cannot revive', async () => {
  const world = profile(77);
  const owner = createDjSession({browser: world.tab('a'), accept: () => ({status: 'queued', count: ++calls})});
  const remote = createDjSession({browser: world.tab('b'), timeout: 20});
  let calls = 0;
  try {
    const cancelled = owner.claim();
    owner.release();
    const claimed = owner.claim();
    assert.equal((await cancelled).reason, 'claim-cancelled');
    const {sessionId} = await claimed;
    const request = {version: 1, sessionId, requestId: 'request', score: 'v19.Test'};
    assert.equal((await remote.submit({...request, version: undefined})).reason, 'invalid-request');
    assert.equal((await remote.submit({...request, version: 2})).reason, 'invalid-request');
    world.dropReplies(true);
    const lostReceipt = remote.submit(request);
    await tick();
    world.advance(21);
    assert.equal((await lostReceipt).reason, 'receipt-timeout');
    world.dropReplies(false);
    assert.equal((await remote.submit(request)).count, 1);
    assert.equal(calls, 1);
    assert.equal((await remote.submit({...request, sessionId: 'retired'})).status, 'stale');
    assert.equal((await remote.submit({...request, sessionId: ''})).status, 'rejected');
    owner.release();
    assert.equal((await owner.claim()).status, 'owner');
    assert.notEqual(owner.sessionId, sessionId);
  } finally { owner.close(); remote.close(); }
});

test('without a wire local locked playback works, and an unavailable lock never grants output', async () => {
  const browser = profile(1).tab('solo');
  Object.assign(browser, {BroadcastChannel: undefined, localStorage: undefined});
  const local = createDjSession({browser, getContext: () => ({score: 'solo'})});
  try {
    const {sessionId} = await local.claim();
    assert.ok(sessionId);
    assert.equal((await local.context()).context.score, 'solo');
    assert.equal((await local.submit({version: 1, sessionId, requestId: 'r', score: 'x'})).reason, 'no-transition-deck');
  } finally { local.close(); }
  Object.assign(browser, {navigator: {}});
  const unavailable = createDjSession({browser});
  try {
    assert.equal((await unavailable.claim()).status, 'unavailable');
    assert.equal((await unavailable.context()).status, 'unavailable');
  } finally { unavailable.close(); }
});
