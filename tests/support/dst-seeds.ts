import assert from "node:assert/strict";

export function parseSeeds(defaultRuns = 200): readonly number[] {
  const explicitSeed = process.env.DST_SEED;
  if (explicitSeed !== undefined && explicitSeed.trim().length > 0) {
    const parsed = Number.parseInt(explicitSeed.trim(), 10);
    assert.equal(Number.isInteger(parsed), true, `Invalid DST_SEED: ${explicitSeed}`);
    return [parsed];
  }

  const totalRuns = Number.parseInt(process.env.DST_RUNS ?? String(defaultRuns), 10);
  assert.equal(Number.isInteger(totalRuns) && totalRuns > 0, true, "DST_RUNS must be positive");

  const allSeeds = Array.from({ length: totalRuns }, (_, idx) => idx + 1);
  const shardSpec = process.env.DST_SHARD;
  if (!shardSpec) {
    return allSeeds;
  }

  const match = /^(\d+)\/(\d+)$/.exec(shardSpec.trim());
  assert.ok(match, `Invalid DST_SHARD format "${shardSpec}" (expected e.g. 1/4)`);
  const shardIndex = Number.parseInt(match[1] ?? "1", 10);
  const shardCount = Number.parseInt(match[2] ?? "1", 10);
  assert.ok(shardIndex >= 1 && shardIndex <= shardCount, "DST_SHARD index out of range");

  return allSeeds.filter((_, idx) => idx % shardCount === shardIndex - 1);
}
