import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_SCENARIO_ID,
  SCENARIOS,
  getScenarioById,
} from "../src/scenarios.ts";
import {
  DEFAULT_THEME_ID,
  TERMINAL_THEMES,
  getThemeById,
} from "../src/themes.ts";
import {
  clampTime,
  lerpNumber,
  stepIndex,
  typewriterText,
} from "../src/timeline.ts";
import type { TerminalTheme } from "../src/types.ts";

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const THEME_COLOR_KEYS: readonly (keyof TerminalTheme)[] = [
  "chromeBg",
  "chromeBorder",
  "bg",
  "surface",
  "selection",
  "border",
  "fg",
  "muted",
  "cursor",
  "accent",
  "ok",
  "warn",
  "err",
  "info",
  "claude",
  "codex",
  "agy",
  "stageBg",
  "bezel",
];

describe("TERMINAL_THEMES", () => {
  it("contains 12 curated themes with valid hex colors across 6 dark+light families", () => {
    assert.equal(TERMINAL_THEMES.length, 12);

    const ids = new Set<string>();
    const families = new Map<string, Set<string>>();

    for (const theme of TERMINAL_THEMES) {
      assert.ok(!ids.has(theme.id), `duplicate theme id: ${theme.id}`);
      ids.add(theme.id);

      let modes = families.get(theme.family);
      if (!modes) {
        modes = new Set<string>();
        families.set(theme.family, modes);
      }
      modes.add(theme.mode);

      for (const key of THEME_COLOR_KEYS) {
        const value = theme[key];
        assert.equal(typeof value, "string");
        assert.match(
          value,
          HEX_COLOR_RE,
          `${theme.id}.${key} should be a valid 6-digit hex color, got ${value}`,
        );
      }
    }

    assert.equal(families.size, 6);
    for (const [family, modes] of families) {
      assert.ok(modes.has("dark"), `${family} missing dark variant`);
      assert.ok(modes.has("light"), `${family} missing light variant`);
    }
  });

  it("resolves themes by id and falls back to vapor-dark", () => {
    assert.equal(DEFAULT_THEME_ID, "vapor-dark");
    assert.equal(getThemeById("tokyo-day").name, "Tokyo Day");
    assert.equal(getThemeById("rose-pine-dawn").mode, "light");
    assert.equal(getThemeById("nonexistent-theme").id, DEFAULT_THEME_ID);
  });
});

describe("timeline helpers", () => {
  it("handles clampTime edge cases deterministically", () => {
    assert.equal(clampTime(-50, 1000), 0);
    assert.equal(clampTime(0, 1000), 0);
    assert.equal(clampTime(450, 1000), 450);
    assert.equal(clampTime(1000, 1000), 1000);
    assert.equal(clampTime(2500, 1000), 1000);
    assert.equal(clampTime(Number.NaN, 1000), 0);
    assert.equal(clampTime(Number.POSITIVE_INFINITY, 1000), 0);
    assert.equal(clampTime(500, 0), 0);
    assert.equal(clampTime(500, -10), 0);
  });

  it("handles typewriterText edge cases deterministically", () => {
    const text = "Hello, Vaportown!";
    assert.equal(typewriterText(text, 999, 1000, 20), "");
    assert.equal(typewriterText(text, 1000, 1000, 20), "");
    assert.equal(typewriterText(text, 1250, 1000, 20), "Hello");
    assert.equal(typewriterText(text, 5000, 1000, 20), text);
    assert.equal(typewriterText(text, 2000, 1000, 0), "");
    assert.equal(typewriterText(text, 2000, 1000, -5), "");
    assert.equal(typewriterText("", 2000, 1000, 20), "");
  });

  it("computes stepIndex and lerpNumber deterministically", () => {
    const bps = [1000, 3000, 6000];
    assert.equal(stepIndex(0, bps), 0);
    assert.equal(stepIndex(999, bps), 0);
    assert.equal(stepIndex(1000, bps), 1);
    assert.equal(stepIndex(5999, bps), 2);
    assert.equal(stepIndex(6000, bps), 3);
    assert.equal(stepIndex(99999, bps), 3);
    assert.equal(stepIndex(500, []), 0);

    assert.equal(lerpNumber(10, 20, -0.5), 10);
    assert.equal(lerpNumber(10, 20, 0), 10);
    assert.equal(lerpNumber(10, 20, 0.5), 15);
    assert.equal(lerpNumber(10, 20, 1), 20);
    assert.equal(lerpNumber(10, 20, 1.5), 20);
  });
});

describe("SCENARIOS", () => {
  it("exposes the four scenarios and falls back to DEFAULT_SCENARIO_ID", () => {
    assert.equal(SCENARIOS.length, 4);
    assert.equal(DEFAULT_SCENARIO_ID, "in-place-rotation");
    assert.deepEqual(
      SCENARIOS.map((s) => s.id),
      ["in-place-rotation", "codex-reset-claim", "multi-agent-fleet", "coastal-handoff"],
    );
    assert.equal(getScenarioById("codex-reset-claim").durationMs, 10000);
    assert.equal(getScenarioById("unknown").id, DEFAULT_SCENARIO_ID);
  });

  it("is 100% deterministic across sampled timestamps for all scenarios", () => {
    for (const scenario of SCENARIOS) {
      const timestamps = [0, 1500, 4500, 8000, scenario.durationMs];
      for (const t of timestamps) {
        const first = scenario.evaluate(t);
        const second = scenario.evaluate(t);
        assert.deepEqual(first, second);
        assert.equal(first.scenarioId, scenario.id);
        assert.equal(first.durationMs, scenario.durationMs);
        assert.ok(first.revisionKey.length > 0);
        assert.ok(first.panes.length >= 2);
        assert.ok(first.tabs.length >= 2);
      }
    }
  });

  it("captures key state transitions for each scenario", () => {
    const rotation = getScenarioById("in-place-rotation");
    const rotEarly = rotation.evaluate(1000);
    const rotConfirm = rotation.evaluate(3500);
    const rotSwapped = rotation.evaluate(6000);
    assert.equal(rotEarly.layout, "split-v");
    assert.equal(rotConfirm.callout?.title, "Limit reached");
    assert.equal(rotSwapped.panes[0]?.tui.kind, "claude");
    if (rotSwapped.panes[0]?.tui.kind === "claude") {
      assert.equal(rotSwapped.panes[0].tui.account, "claude:pro-2");
    }
    if (rotSwapped.panes[1]?.tui.kind === "vapor") {
      assert.equal(rotSwapped.panes[1].tui.swapEpoch, 4);
    }

    const codexReset = getScenarioById("codex-reset-claim");
    const resetClaiming = codexReset.evaluate(3500);
    const resetReady = codexReset.evaluate(6000);
    assert.equal(resetClaiming.layout, "split-v");
    if (resetClaiming.panes[1]?.tui.kind === "vapor") {
      assert.equal(resetClaiming.panes[1].tui.rows[0]?.readiness, "RESETTING");
    }
    if (resetReady.panes[1]?.tui.kind === "vapor") {
      assert.equal(resetReady.panes[1].tui.rows[0]?.readiness, "ACTIVE");
    }

    const fleet = getScenarioById("multi-agent-fleet");
    const fleetTypingClaude = fleet.evaluate(1500);
    const fleetDispatchedClaude = fleet.evaluate(3200);
    const fleetDispatchedCodex = fleet.evaluate(8200);
    const fleetDispatchedAgy = fleet.evaluate(13200);
    assert.equal(fleetTypingClaude.layout, "split-3");
    assert.equal(fleetTypingClaude.panes.length, 3);
    assert.equal(fleetTypingClaude.menubar?.provider, "claude");
    assert.ok((fleetTypingClaude.menubar?.promptDraft.length ?? 0) > 0);
    assert.equal(fleetDispatchedClaude.menubar?.promptDraft, "");
    assert.equal(fleetDispatchedClaude.panes[0]?.osc7501, "working");
    assert.equal(fleetDispatchedClaude.panes[1]?.osc7501, "blocked");
    assert.equal(fleetDispatchedCodex.menubar?.provider, "codex");
    assert.equal(fleetDispatchedCodex.panes[1]?.osc7501, "working");
    assert.equal(fleetDispatchedAgy.menubar?.provider, "agy");
    assert.equal(fleetDispatchedAgy.panes[2]?.osc7501, "working");
  });
});
