import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import { parseTaskHistoryTarget, validTaskHistoryPage } from "../../packages/contracts/src/task-history.js";

it("preserves the full SQLite clock and search text while forwarding only one selected host's parameters", () => {
  const id = fc.string({ unit: "grapheme", minLength: 1, maxLength: 12 })
    .filter(value => !/\p{Cc}/u.test(value) && new TextEncoder().encode(value).length <= 256);
  fc.assert(fc.property(id, id, fc.string({ maxLength: 30 }), fc.bigInt({ min: 0n, max: 9223372036854775807n }),
    fc.integer({ min: 1, max: 50 }), (host, lastId, q, clock, limit) => {
      const query = new URLSearchParams({ host_id: host, q, before_id: lastId, before_updated_at: String(clock), limit: String(limit) });
      const target = parseTaskHistoryTarget(query);
      assert.equal(target?.hostId, host);
      assert.equal(target?.limit, limit);
      const forwarded = new URL(target!.path, "https://relay.example");
      assert.equal(forwarded.pathname, "/v1/history/tasks");
      assert.deepEqual(Object.fromEntries(forwarded.searchParams), { q, limit: String(limit), before_updated_at: String(clock), before_id: lastId });
      assert.ok(validTaskHistoryPage({ tasks: [{ id: lastId }], next_cursor: { id: lastId, updated_at_secs: String(clock) } }, limit));
      for (const key of query.keys()) {
        const duplicate = new URLSearchParams(query);
        duplicate.append(key, query.get(key)!);
        assert.equal(parseTaskHistoryTarget(duplicate), null);
      }
    }), { numRuns: 200 });
});

it("refuses partial cursors, unknown selectors, unsafe dates, excessive bytes and out-of-contract pages", () => {
  for (const suffix of ["&hostId=host", "&token=secret", "&before_id=id", "&before_updated_at=0", "&limit=0", "&limit=1.5", "&limit=51",
    "&before_id=x&before_updated_at=9223372036854775808", "&before_id=%00&before_updated_at=1", "&q=" + "💧".repeat(65)]) {
    assert.equal(parseTaskHistoryTarget(new URLSearchParams("host_id=host" + suffix)), null);
  }
  assert.equal(parseTaskHistoryTarget(new URLSearchParams("host_id=host"))?.limit, 25);
  const legacyId = "界".repeat(500);
  assert.ok(parseTaskHistoryTarget(new URLSearchParams({ host_id: "host", before_id: legacyId, before_updated_at: "1" })));
  assert.ok(validTaskHistoryPage({ tasks: [{ id: legacyId }], next_cursor: { id: legacyId, updated_at_secs: "1" }, preview_ids: [legacyId] }, 1));
  assert.equal(parseTaskHistoryTarget(new URLSearchParams({ host_id: "host", before_id: "x".repeat(2049), before_updated_at: "1" })), null);
  assert.equal(parseTaskHistoryTarget(new URLSearchParams({ host_id: legacyId })), null);
  assert.equal(validTaskHistoryPage({ tasks: [], next_cursor: { id: "examined", updated_at_secs: "9223372036854775807" } }, 1), true);
  assert.equal(validTaskHistoryPage({ tasks: [{ id: "a" }], next_cursor: null, preview_ids: ["a"] }, 1), true);
  assert.equal(validTaskHistoryPage({ tasks: [{ id: "a" }], next_cursor: null, preview_ids: ["foreign"] }, 1), false);
  assert.equal(validTaskHistoryPage({ tasks: {}, next_cursor: null }, 1), false);
  assert.equal(validTaskHistoryPage({ tasks: [{ id: "a" }, { id: "b" }], next_cursor: null }, 1), false);
  assert.equal(validTaskHistoryPage({ tasks: [{ id: "a" }], next_cursor: { id: "a", updated_at_secs: Number.MAX_SAFE_INTEGER + 1 } }, 1), false);
});
