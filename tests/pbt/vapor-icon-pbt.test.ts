import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  CURATED_VAPOR_PRESETS,
  renderVaporIcon,
  type CradleStyle,
  type VaporIconParams,
} from "../../apps/web/src/lib/vapor-icon.ts";

const STYLES: readonly CradleStyle[] = [
  "cradle-mirror",
  "cradle-unison",
  "cradle-chalice",
  "cradle-nested",
  "cradle-soar",
  "cradle-emblem",
];

describe("monochrome unified 3-wisp calligraphy cradle SVG PBT", () => {
  it("all curated presets are strictly single-color 3-wisp SVGs with knockout masks", () => {
    assert.equal(CURATED_VAPOR_PRESETS.length, 6);
    for (const preset of CURATED_VAPOR_PRESETS) {
      const rendered = renderVaporIcon(preset.params);
      assert.equal(
        rendered.wisps.length,
        3,
        `preset ${preset.id} must have exactly 3 wisps`,
      );
      assert.ok(rendered.svg.startsWith("<svg "));
      assert.ok(rendered.svg.endsWith("</svg>"));
      assert.ok(
        !rendered.svg.includes("opacity="),
        `preset ${preset.id} must be strictly 1-color without opacity/duotone`,
      );
      assert.ok(
        rendered.svg.includes("<mask "),
        `preset ${preset.id} should include negative-space knockout masks`,
      );
      assert.ok(!rendered.svg.includes("NaN"), `preset ${preset.id} had NaN`);
      assert.ok(
        !rendered.svg.includes("Infinity"),
        `preset ${preset.id} had Infinity`,
      );
      for (const wisp of rendered.wisps) {
        assert.ok(wisp.d.startsWith("M "));
        assert.ok(wisp.d.includes(" C "));
        assert.ok(wisp.d.endsWith(" Z"));
      }
    }
  });

  it("arbitrary parameters are deterministic, monochrome, finite, and respect cutout=0", () => {
    const paramsArb: fc.Arbitrary<VaporIconParams> = fc.record({
      style: fc.constantFrom(...STYLES),
      seed: fc.integer({ min: 1, max: 9999 }),
      flankScale: fc.double({ min: 0.55, max: 0.95, noNaN: true }),
      thickness: fc.double({ min: 3.0, max: 7.5, noNaN: true }),
      cutout: fc.double({ min: 0, max: 6.5, noNaN: true }),
      sweep: fc.double({ min: 0.55, max: 1.5, noNaN: true }),
      spread: fc.double({ min: 0.65, max: 1.45, noNaN: true }),
      organic: fc.double({ min: 0, max: 0.45, noNaN: true }),
      taper: fc.double({ min: 0.75, max: 1.75, noNaN: true }),
    });

    fc.assert(
      fc.property(paramsArb, (params) => {
        const first = renderVaporIcon(params);
        const second = renderVaporIcon(params);

        assert.equal(first.svg, second.svg);
        assert.equal(first.wisps.length, 3);
        assert.ok(first.svg.startsWith("<svg "));
        assert.ok(first.svg.endsWith("</svg>"));
        assert.ok(!first.svg.includes("opacity="));
        assert.ok(!first.svg.includes("NaN"));
        assert.ok(!first.svg.includes("Infinity"));

        if (params.cutout <= 0.05) {
          assert.ok(!first.svg.includes("<mask "));
        } else {
          assert.ok(first.svg.includes("<mask "));
        }

        for (const w of first.wisps) {
          assert.ok(w.d.startsWith("M "));
          assert.ok(w.d.endsWith(" Z"));
        }
      }),
      { numRuns: 300 },
    );
  });
});
