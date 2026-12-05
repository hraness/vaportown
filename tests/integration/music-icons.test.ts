import assert from "node:assert/strict";
import { it } from "node:test";
import { instruments } from "vapor-music/score";
import { INSTRUMENT_ICONS } from "../../apps/web/music/musicbox/dawn-icon-paths.mjs";
import { instrumentIcon } from "../../apps/web/music/musicbox/instrument-icons.mjs";

it("follows the actual patch when a chair changes instruments, including archived patches", () => {
  const arp = { id: 4, voice: 4, name: "Right arp" };
  for (const patch of instruments) {
    const icon = instrumentIcon(patch, arp);
    assert.ok(Object.hasOwn(INSTRUMENT_ICONS, icon.id), patch.name);
    assert.notEqual(icon.id, "generic", patch.name);
    assert.equal(icon.label, patch.name);
    assert.ok(icon.shortLabel.length);
  }
  for (const [name, expected] of [["Celestial harp", "harp"], ["Sine pluck", "pluck"],
    ["Nylon guitar", "guitar"], ["Viola", "strings"], ["Ribbon synth", "lead-synth"]]) {
    assert.equal(instrumentIcon(instruments.find(patch => patch.name === name), arp).id, expected);
  }
  // Earlier palettes supplied only a patch name and family.
  assert.equal(instrumentIcon({ name: "Stopped bamboo pipes", family: "panpipe" }, arp).id, "woodwind");
  assert.equal(instrumentIcon({ name: "New pad", role: "pad" }, arp).id, "pad");
  assert.equal(instrumentIcon({ name: "New instrument" }, arp).label, "New instrument");
});

it("labels each drum with its own sound and distinguishes a sounding field from a rest", () => {
  for (const [id, name, expected] of [
    [36, "Kick", "kick"], [38, "Snare", "snare"], [37, "Rim", "snare"], [39, "Clap", "clap"],
    [42, "Closed hat", "hi-hat"], [46, "Open hat", "hi-hat"], [70, "Shaker", "percussion"],
    [51, "Ride", "cymbal"], [49, "Crash", "cymbal"],
  ]) {
    const icon = instrumentIcon({ name: "Drum kit" }, { id, name, voice: 6 });
    assert.equal(icon.id, expected);
    assert.equal(icon.label, name);
  }
  assert.deepEqual(instrumentIcon(undefined, { id: "environment", kind: "brook" }),
    { id: "noise", label: "Environment · Brook", shortLabel: "Brook" });
  assert.equal(instrumentIcon(undefined, { id: "environment", kind: null }).label, "Environment");
  const circuit = instruments.find(patch => patch.id === "circuit-kit");
  assert.deepEqual(instrumentIcon(circuit, { id: 45, name: "Toms", voice: 6 }),
    { id: "tom", label: "Toms · Circuit kit", shortLabel: "Toms" });
});
