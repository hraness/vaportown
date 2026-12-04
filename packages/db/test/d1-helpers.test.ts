import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { D1_MAX_BOUND_PARAMS, chunkRowsForD1 } from "../src/helpers/d1.js";

describe("chunkRowsForD1", () => {
  it("exports D1_MAX_BOUND_PARAMS as 100", () => {
    assert.equal(D1_MAX_BOUND_PARAMS, 100);
  });

  it("returns an empty array for 0 rows", () => {
    assert.deepEqual(chunkRowsForD1([], 1), []);
    assert.deepEqual(chunkRowsForD1([], 5), []);
    assert.deepEqual(chunkRowsForD1([], 100), []);
  });

  it("handles 1 row across valid column counts", () => {
    for (const cols of [1, 2, 5, 10, 50, 99, 100]) {
      const chunks = chunkRowsForD1(["row-0"], cols);
      assert.deepEqual(chunks, [["row-0"]]);
    }
  });

  it("chunks 99, 100, 101, and 500 rows without exceeding 100 bound params", () => {
    const rowCounts = [99, 100, 101, 500];
    const columnCounts = [1, 2, 3, 4, 5, 7, 10, 16, 33, 50, 99, 100];

    for (const rowCount of rowCounts) {
      const rows = Array.from({ length: rowCount }, (_, i) => i);

      for (const cols of columnCounts) {
        const chunks = chunkRowsForD1(rows, cols);
        const maxRowsPerChunk = Math.floor(D1_MAX_BOUND_PARAMS / cols);

        assert.equal(chunks.length, Math.ceil(rowCount / maxRowsPerChunk));

        for (const chunk of chunks) {
          assert.ok(chunk.length > 0);
          assert.ok(chunk.length <= maxRowsPerChunk);
          assert.ok(chunk.length * cols <= D1_MAX_BOUND_PARAMS);
        }

        assert.deepEqual(chunks.flat(), rows);
      }
    }
  });

  it("splits exact boundary cases as expected", () => {
    const rows100 = Array.from({ length: 100 }, (_, i) => i);
    const rows101 = Array.from({ length: 101 }, (_, i) => i);

    assert.equal(chunkRowsForD1(rows100, 1).length, 1);
    assert.equal(chunkRowsForD1(rows101, 1).length, 2);
    assert.equal(chunkRowsForD1(rows101, 1)[0]?.length, 100);
    assert.equal(chunkRowsForD1(rows101, 1)[1]?.length, 1);

    // 7 columns -> floor(100 / 7) = 14 rows per chunk (98 bound params)
    const chunks500By7 = chunkRowsForD1(
      Array.from({ length: 500 }, (_, i) => i),
      7,
    );
    assert.equal(chunks500By7.length, Math.ceil(500 / 14));
    assert.equal(chunks500By7[0]?.length, 14);
    assert.equal(chunks500By7.at(-1)?.length, 500 % 14);
  });

  it("throws RangeError when columnsPerRow is invalid", () => {
    for (const invalid of [0, -1, -100, 101, 1000, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.throws(() => chunkRowsForD1([1, 2, 3], invalid), RangeError);
    }
  });
});
