import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
import { canonicalPath, checkedGuides, firstHearing, portableRow } from "../../apps/web/music/transfer/format.mjs";

const path = "/music/v1.AQAAAAAEAAA." + "a".repeat(43);
const row = fc.record({
  path: fc.constant(path), at: fc.integer({min:0,max:10000}), title: fc.constantFrom("Quiet river","Arches","Etude"),
  key: fc.constantFrom("F","D minor"), section: fc.constantFrom("Chamber","Pulse",""),
}).map(value => ({...value}));
test("merging two representations of the same signed revision is order independent and repeatable", () => {
  fc.assert(fc.property(row,row,row,(a,b,c) => {
    assert.deepEqual(firstHearing(a,b),firstHearing(b,a));
    assert.deepEqual(firstHearing(firstHearing(a,b),c),firstHearing(a,firstHearing(b,c)));
    assert.deepEqual(firstHearing(a,a),a);
    assert.deepEqual(firstHearing({...b,at:0,undated:true},a),a);
    assert.deepEqual(portableRow(a),a);
  }));
});
test("portable score paths are same-site and guide choices stay within the supported range", () => {
  fc.assert(fc.property(fc.webUrl(),fc.integer(),(origin,value) => {
    assert.throws(()=>canonicalPath(origin+path));
    if (value>=0 && value<=4) assert.deepEqual(checkedGuides({density:value}),{density:value});
    else assert.throws(()=>checkedGuides({density:value}));
  }));
});
