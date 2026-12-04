import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  CURATED_VAPOR_PRESETS,
  renderVaporIcon,
  type CloudArchetype,
  type VaporIconParams,
} from "../../apps/web/src/lib/vapor-icon.ts";

const ARCHETYPES: readonly CloudArchetype[] = [
  "ruyi-plume",
  "rising-incense",
  "twin-eddy",
  "horizon-mist",
  "spiral-seal",
  "triple-wisp",
];

describe("procedural calligraphy vapor icon PBT", () => {
  it("all curated presets render valid pure SVG paths with finite coordinates", () => {
    assert.ok(CURATED_VAPOR_PRESETS.length >= 12);
    for (const preset of CURATED_VAPOR_PRESETS) {
      const rendered = renderVaporIcon(preset.params);
      assert.ok(
        rendered.paths.length >= 1,
        `preset ${preset.id} produced no paths`,
      );
      assert.ok(rendered.svg.startsWith("<svg "));
      assert.ok(rendered.svg.endsWith("</svg>"));
      assert.ok(!rendered.svg.includes("NaN"), `preset ${preset.id} had NaN`);
      assert.ok(
        !rendered.svg.includes("Infinity"),
        `preset ${preset.id} had Infinity`,
      );
      for (const path of rendered.paths) {
        assert.ok(path.d.startsWith("M "));
        assert.ok(path.d.includes(" C "));
        assert.ok(path.d.endsWith(" Z"));
      }
    }
  });

  it("arbitrary parameters are deterministic and always produce valid finite pure SVG", () => {
    const paramsArb: fc.Arbitrary<VaporIconParams> = fc.record({
      archetype: fc.constantFrom(...ARCHETYPES),
      seed: fc.integer({ min: 1, max: 9999 }),
      thickness: fc.double({ min: 2.5, max: 8.5, noNaN: true }),
      taper: fc.double({ min: 0.6, max: 1.8, noNaN: true }),
      curl: fc.double({ min: 0.5, max: 1.6, noNaN: true }),
      wisps: fc.integer({ min: 1, max: 4 }),
      tilt: fc.double({ min: -0.5, max: 0.5, noNaN: true }),
    });

    fc.assert(
      fc.property(paramsArb, (params) => {
        const first = renderVaporIcon(params);
        const second = renderVaporIcon(params);

        assert.equal(first.svg, second.svg);
        assert.ok(first.paths.length >= 1);
        assert.ok(first.svg.startsWith("<svg "));
        assert.ok(first.svg.endsWith("</svg>"));
        assert.ok(!first.svg.includes("NaN"));
        assert.ok(!first.svg.includes("Infinity"));

        for (const p of first.paths) {
          assert.ok(p.d.startsWith("M "));
          assert.ok(p.d.endsWith(" Z"));
          assert.ok(p.opacity > 0 && p.opacity <= 1);
        }
      }),
      { numRuns: 300 },
    );
  });
});
