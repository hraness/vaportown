import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
// @ts-expect-error The score package publishes this entry as plain JavaScript.
import { readClip, check } from "vapor-music";
import { clipBars, scoreEdits, writtenBar, transitionCues } from "../../apps/web/music/open/live-lines.mjs";

const tokens = (kit: boolean) => kit
  ? fc.constantFrom("x", "X", ".", "-", "r", "t", "f", "o", "4", "6", "2")
  : fc.constantFrom("x", ".", "-", "C4", "Db3", "u3", "g3+5", "7", "aqd1", "b2", "D", "U", "p1+u3+5");
const group = (kit: boolean) => fc.array(tokens(kit), { minLength: 1, maxLength: 8 }).map(steps => steps.join(""));
const bar = (kit: boolean) => fc.array(group(kit), { minLength: 1, maxLength: 4 }).map(groups => groups.join("_"));

for (const kit of [true, false]) {
  test("the live " + (kit ? "drum" : "pitched") + " cursor follows the score reader and preserves each written step", () => {
    fc.assert(fc.property(
      fc.array(bar(kit), { minLength: 1, maxLength: 4 }), fc.constantFrom("", "K", "V", "R"),
      (bars, frame) => {
        const text = (kit ? "" : frame) + bars.join(",");
        const { bars: marked, frame: prefix } = clipBars(text, kit);
        const { bars: played } = readClip(text, kit ? "drum" : "pitched");
        assert.equal(prefix + marked.map(b => b.raw).join(","), text);
        for (const [i, m] of marked.entries()) {
          assert.deepEqual(m.tokens.map(token => token.at), played[i].map((step: { at: number }) => step.at));
          assert.equal(m.tokens.map(token => m.raw.slice(token.from, token.to)).join(""), m.raw.replaceAll("_", ""));
        }
      },
    ));
  });
}

test("the live grid follows swing and section tempo, including after a seek", () => {
  fc.assert(fc.property(fc.integer({ min: 20, max: 300 }), fc.integer({ min: 50, max: 75 }),
    fc.boolean(), fc.integer({ min: 0, max: 63 }), (tempo, amount, eighth, step) => {
      const grid = eighth ? 8 : 16;
      const section = { tempo, start: 2.5, bars: 8, beatsPerBar: 4 };
      const track = { swing: { amount, grid }, meter: [4, 4] };
      const unit = eighth ? 1 : .5;
      const beat = step * unit / 2 + unit / 16;
      const pair = Math.floor(beat / unit), phase = beat / unit - pair, middle = amount / 100;
      const at = (pair + (phase < .5 ? phase * 2 * middle : middle + (phase - .5) * 2 * (1 - middle))) * unit;
      const pos = writtenBar(section.start + at * 60 / tempo, section, track);
      assert.ok(Math.abs(pos.bar + pos.phase - beat / 4) < 1e-8);
    }));
});

test("the inline receipt retains the old and new clauses and leaves other scenes alone", () => {
  fc.assert(fc.property(fc.constantFrom("1", "5", "7"), fc.integer({ min: 10, max: 90 }), (degree, volume) => {
    const before = "v19.Test/b:bass/A=chords:C;b:" + degree + ";b.vol:" + volume + "/B=A;into:fill";
    const after = before.replace("b:" + degree + ";", "b:K..1.;");
    assert.deepEqual(scoreEdits(before, after), [
      {sign: "−", line: "  b:" + degree + ";", scope: "A"},
      {sign: "+", line: "  b:K..1.;", scope: "A"},
    ]);
    assert.deepEqual(scoreEdits(before, before), []);
  }));
});

test("written transition cues include their performed hidden strokes and keep their originating scene at a downbeat", () => {
  const { performance } = check("v19.T/tempo=120/keys:piano/A=chords:C;keys:x;into:build/B=chords:F;keys:x");
  const activeAt = (now: number) => performance.events.filter((e: {t: number; d: number}) => e.t <= now && now < e.t + e.d);
  const [cue] = transitionCues(performance, 0, activeAt(.05));
  assert.equal(cue.value, "build");
  assert.deepEqual([...cue.effects].sort(), ["rise", "s"]);
  assert.deepEqual([...cue.kit], []);
  const [tail] = transitionCues(performance, 1, activeAt(2.02));
  assert.equal(tail.index, 0);
  assert.deepEqual([...tail.effects], ["cr"]);
});

test("an inherited fill reports the real kit lanes during the fill", () => {
  const { performance } = check("v19.T/tempo=100/drums:k909/A=chords:C;drums:~four;into:fill/B=A;chords:F");
  const i = 1, sec = performance.sections[i];
  const stroke = performance.events.find((e: {section: number; lane: string; t: number}) => e.section === i && e.lane !== "k" && e.t >= sec.end - 1.19 && e.t < sec.end);
  assert.ok(stroke);
  const [cue] = transitionCues(performance, i, [stroke]);
  assert.equal(cue.value, "fill");
  assert.deepEqual([...cue.kit], [stroke.lane]);
});
