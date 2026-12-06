import assert from 'node:assert/strict';
import {test} from 'node:test';
import fc from 'fast-check';
import {createDjSession} from '../../apps/web/music/open/dj-session.mjs';

test('only scoped, identified text submissions reach transport discovery', async () => {
  const local = () => Object.assign(new EventTarget(), {navigator: {}, crypto: {}});
  const desk = createDjSession({browser: local(), styleNames: ['ambient', 'lofi']});
  const unit = fc.oneof(fc.string(), fc.constantFrom('a', 'ambient', 'lofi.ambient', 'a'.repeat(129)), fc.integer(), fc.constant(null), fc.constant(undefined));
  const requests = fc.record({sessionId: unit, requestId: unit, score: unit, mix: unit,
    version: fc.oneof(fc.integer(), fc.constant(1), fc.constant(undefined))});
  try {
    for (const [field, limit] of [['score', 16384], ['requestId', 128], ['sessionId', 128]] as const) {
      const request = {sessionId: 'session', requestId: 'agent', score: 'v19.Next', [field]: 'a'.repeat(limit)};
      assert.equal((await desk.submit(request)).status, 'unavailable');
      assert.equal((await desk.submit({...request, [field]: request[field] + 'a'})).status, 'rejected');
    }
    await fc.assert(fc.asyncProperty(requests, async request => {
      const scoped = [request.sessionId, request.requestId].every(field => typeof field === 'string' && /^[A-Za-z0-9._-]{1,128}$/.test(field)) &&
        typeof request.score === 'string' && request.score.length > 0 && request.score.length <= 16384 &&
        (request.mix === undefined || request.mix === '' || typeof request.mix === 'string' &&
          request.mix.split('.').length <= 2 && request.mix.split('.').every(style => ['lofi', 'ambient'].includes(style))) && (request.version === undefined || request.version === 1);
      const receipt = await desk.submit(request);
      assert.equal(receipt.status, scoped ? 'unavailable' : 'rejected');
      if (scoped) {
        assert.equal(receipt.sessionId, request.sessionId);
        assert.equal(receipt.requestId, request.requestId);
      }
    }));
  } finally { desk.close(); }
});
