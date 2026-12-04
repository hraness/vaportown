import { clampTime, lerpNumber, stepIndex, typewriterText } from "./timeline.js";
import type {
  AgyStep,
  ClaudeMessage,
  CodexDiffLine,
  EvaluatedScene,
  Osc7501State,
  RexPane,
  RexTab,
  ScenarioDefinition,
  VaporPoolRow,
} from "./types.js";

function evaluateInPlaceRotation(rawTimeMs: number): EvaluatedScene {
  const durationMs = 12000;
  const timeMs = clampTime(rawTimeMs, durationMs);
  const progress = timeMs / durationMs;
  const phase = stepIndex(timeMs, [2800, 5200, 7400, 10200]);
  const cursorVisible = Math.floor(timeMs / 500) % 2 === 0;

  const phaseLabels = [
    "Active Session · claude:pro-1",
    "Confirming Original · NoStaleOriginalStop",
    "In-Place PTY Swap · Epoch 3 → 4",
    "Resumed · claude:pro-2 Streaming",
    "Verified · Zero Scrollback Jump",
  ] as const;
  const phaseLabel = phaseLabels[phase] ?? phaseLabels[0];

  const initialReply = typewriterText(
    "Updated HandoffCoordinator::prepare_swap to drain buffered PTY frames before detaching the child fd.",
    timeMs,
    250,
    58,
  );
  const resumedReply = typewriterText(
    "Continuing from exact cursor row on claude:pro-2 — added regression tests for epoch monotonic guards.",
    timeMs,
    5400,
    54,
  );
  const inputDraft =
    phase >= 4 ? typewriterText("git status -sb", timeMs, 10400, 28) : "";

  const baseMessages: ClaudeMessage[] = [
    {
      role: "user",
      label: "you",
      text: "Wire NoStaleOriginalStop into vapor-pty handoff so in-place rotation never drops scrollback.",
    },
    {
      role: "tool",
      label: "Edit crates/vapor-pty/src/handoff.rs",
      text: "+42 -9 · guard stale original stop before spawning successor",
      tone: "accent",
    },
    {
      role: "assistant",
      label: "claude:pro-1",
      text: initialReply,
    },
  ];

  if (phase >= 1) {
    baseMessages.push({
      role: "system",
      label: "vapor-pty",
      text: "5h quota exhausted on claude:pro-1 · entering confirming_original (NoStaleOriginalStop)",
      tone: "warn",
    });
  }

  if (phase >= 2) {
    baseMessages.push({
      role: "system",
      label: "vapor-pty",
      text: "PTY fd preserved · rotated claude:pro-1 → claude:pro-2 (swapEpoch 3 → 4)",
      tone: "ok",
    });
    baseMessages.push({
      role: "assistant",
      label: "claude:pro-2",
      text: resumedReply,
    });
  }

  if (phase >= 3) {
    baseMessages.push({
      role: "tool",
      label: "Bash cargo test -p vapor-pty",
      text:
        phase >= 4
          ? "test result: ok. 14 passed; 0 failed; 0 ignored"
          : "running 14 tests · test handoff::no_stale_original_stop ...",
      tone: phase >= 4 ? "ok" : "accent",
    });
  }

  const pro1Used5h =
    phase === 0 ? Math.round(lerpNumber(94, 99, timeMs / 2800)) : 100;
  const pro2Used5h =
    phase < 2
      ? 18
      : phase === 2
        ? 19
        : Math.round(lerpNumber(19, 23, (timeMs - 7400) / 4600));
  const pooledUsedPct =
    phase === 0
      ? Math.round(lerpNumber(58, 63, timeMs / 2800))
      : phase === 1
        ? 65
        : phase === 2
          ? 64
          : Math.round(lerpNumber(64, 67, (timeMs - 7400) / 4600));

  const swapEpoch = phase >= 2 ? 4 : 3;
  const activeAccount = phase >= 2 ? "claude:pro-2" : "claude:pro-1";
  const claudeOsc: Osc7501State =
    phase === 1 ? "blocked" : phase === 4 ? "done" : "working";
  const claudeOscDetail =
    phase === 0
      ? "streaming edit"
      : phase === 1
        ? "confirming_original"
        : phase === 2
          ? "swap epoch 4"
          : phase === 3
            ? "cargo test"
            : "14/14 passed";

  const statusBanner =
    phase === 1
      ? ({
          tone: "warn",
          text: "5h cap hit on claude:pro-1 · confirming_original (NoStaleOriginalStop)",
        } as const)
      : phase === 2
        ? ({
            tone: "accent",
            text: "In-place PTY swap claude:pro-1 → claude:pro-2 · epoch 4 · 0 scrollback jump",
          } as const)
        : phase >= 3
          ? ({
              tone: "ok",
              text:
                phase === 4
                  ? "Seamless handoff verified on claude:pro-2 · 14/14 vapor-pty tests passed"
                  : "Active on claude:pro-2 · 5h usage healthy · PTY scrollback intact",
            } as const)
          : undefined;

  const poolRows: readonly VaporPoolRow[] = [
    {
      accountId: "claude:pro-1",
      provider: "claude",
      readiness: phase === 0 ? "ACTIVE" : "LIMITED",
      used5hPct: pro1Used5h,
      used7dPct: 68,
      lease: phase < 2 ? "tty/01" : "—",
      selected: phase === 0,
    },
    {
      accountId: "claude:pro-2",
      provider: "claude",
      readiness: phase < 2 ? "READY" : "ACTIVE",
      used5hPct: pro2Used5h,
      used7dPct: 24,
      lease: phase >= 2 ? "tty/01" : "—",
      selected: phase >= 1,
    },
    {
      accountId: "claude:max-3",
      provider: "claude",
      readiness: "READY",
      used5hPct: 31,
      used7dPct: 41,
      lease: "—",
    },
    {
      accountId: "codex:plus-1",
      provider: "codex",
      readiness: "ACTIVE",
      used5hPct: 44,
      used7dPct: 37,
      lease: "tty/02",
    },
    {
      accountId: "agy:ultra-1",
      provider: "agy",
      readiness: "READY",
      used5hPct: 12,
      used7dPct: 19,
      lease: "—",
    },
  ];

  const vaporLastEvent =
    phase === 0
      ? "probe ok · claude:pro-1 5h nearing cap (rank #1 fallback: claude:pro-2)"
      : phase === 1
        ? "guard NoStaleOriginalStop · confirming_original on tty/01"
        : phase === 2
          ? "swap epoch 3→4 · lease tty/01 transferred claude:pro-1 → claude:pro-2"
          : phase === 3
            ? "kitty gauge synced · claude:pro-2 serving tty/01 at 21% 5h"
            : "osc7501=done · tty/01 completed on claude:pro-2 (epoch 4)";

  const vaporOsc: Osc7501State =
    phase === 1 || phase === 2 ? "working" : "idle";
  const vaporOscDetail =
    phase === 0
      ? "pool 4/5 ready"
      : phase === 1
        ? "verifying lease"
        : phase === 2
          ? "lease transfer"
          : "epoch 4 stable";

  const panes: readonly RexPane[] = [
    {
      id: "pane-claude",
      title: `vapor claude · ${activeAccount}`,
      command: "vapor claude --resume",
      osc7501: claudeOsc,
      oscDetail: claudeOscDetail,
      focused: true,
      tui: {
        kind: "claude",
        account: activeAccount,
        model: "claude-opus-4-6",
        branch: "feat/pty-handoff",
        costUsd: phase < 2 ? "$1.42" : phase === 2 ? "$1.49" : phase === 3 ? "$1.58" : "$1.64",
        contextPct: phase < 2 ? 62 : phase === 2 ? 63 : phase === 3 ? 65 : 66,
        statusBanner,
        messages: baseMessages,
        inputDraft,
        cursorVisible,
      },
    },
    {
      id: "pane-vapor",
      title: "vapor tui · pool & leases",
      command: "vapor tui --kitty-graphics",
      osc7501: vaporOsc,
      oscDetail: vaporOscDetail,
      focused: false,
      tui: {
        kind: "vapor",
        daemonAddr: "unix:///run/vapor/daemon.sock",
        pooledUsedPct,
        activeSessions: 2,
        readyAccounts: phase === 0 ? 4 : 3,
        totalAccounts: 5,
        swapEpoch,
        lastEvent: vaporLastEvent,
        rows: poolRows,
      },
    },
  ];

  const tabs: readonly RexTab[] = [
    {
      id: "tab-main",
      label: "1: vaportown · split",
      osc7501: claudeOsc,
      active: true,
    },
    {
      id: "tab-daemon",
      label: "2: vapor-daemon",
      osc7501: "idle",
    },
    {
      id: "tab-tests",
      label: "3: cargo-watch",
      osc7501: phase >= 4 ? "done" : "working",
    },
  ];

  const callout =
    phase === 1
      ? ({
          tone: "warn",
          title: "confirming_original",
          detail: "NoStaleOriginalStop verifies original turn stopped before swap",
        } as const)
      : phase === 2
        ? ({
            tone: "accent",
            title: "In-Place Swap · Epoch 4",
            detail: "claude:pro-1 → claude:pro-2 · zero scrollback jump",
          } as const)
        : phase === 4
          ? ({
              tone: "ok",
              title: "Continuity Preserved",
              detail: "Lease transferred & 14/14 tests passed without restarting PTY",
            } as const)
          : undefined;

  const revisionKey = [
    "in-place-rotation",
    phase,
    initialReply.length,
    resumedReply.length,
    inputDraft.length,
    pro1Used5h,
    pro2Used5h,
    pooledUsedPct,
    cursorVisible ? 1 : 0,
  ].join(":");

  return {
    scenarioId: "in-place-rotation",
    timeMs,
    durationMs,
    progress,
    phaseLabel,
    hostLabel: "mac-studio · rex 0.9.4",
    layout: "split-v",
    tabs,
    panes,
    callout,
    revisionKey,
  };
}

function evaluateCodexResetClaim(rawTimeMs: number): EvaluatedScene {
  const durationMs = 10000;
  const timeMs = clampTime(rawTimeMs, durationMs);
  const progress = timeMs / durationMs;
  const phase = stepIndex(timeMs, [2400, 4800, 7200]);

  const phaseLabels = [
    "5h Cap Reached · Reset Credit Available",
    "Inline Claim · account/rateLimitResetCredit",
    "Immediate Re-Probe · Ready In-Place",
    "Patch Applied · Zero Rotation",
  ] as const;
  const phaseLabel = phaseLabels[phase] ?? phaseLabels[0];

  const diffLines: CodexDiffLine[] = [
    { kind: "hunk", text: "@@ -84,11 +84,19 @@ impl ResetCoordinator {" },
    { kind: "ctx", text: "    pub async fn handle_rate_limit(&self, id: &AccountId) -> Result<Action> {" },
    { kind: "del", text: "        return Ok(Action::RotateAway(id.clone()));" },
    { kind: "add", text: "        if self.probe.has_reset_credit(id).await? {" },
    { kind: "add", text: "            self.rpc.call(\"account/rateLimitResetCredit\", id).await?;" },
    { kind: "add", text: "            let fresh = self.probe.reprobe_immediate(id).await?;" },
    { kind: "add", text: "            if fresh.is_ready() {" },
    { kind: "add", text: "                return Ok(Action::KeepActive(id.clone()));" },
    { kind: "add", text: "            }" },
    { kind: "add", text: "        }" },
    { kind: "ctx", text: "        Ok(Action::RotateAway(id.clone()))" },
    { kind: "ctx", text: "    }" },
  ];

  const prompt =
    phase === 0
      ? "Paused at 5h cap — 1 reset credit detected on codex:plus-1"
      : phase === 1
        ? typewriterText(
            "rpc -> account/rateLimitResetCredit { account: \"codex:plus-1\" }",
            timeMs,
            2500,
            46,
          )
        : phase === 2
          ? typewriterText(
              "reprobe_immediate -> 200 OK · used_5h=0% · resuming turn 07",
              timeMs,
              4950,
              48,
            )
          : typewriterText(
              "cargo test -p vapor-daemon reset_credit -- 6 passed",
              timeMs,
              7350,
              44,
            );

  const codexQuota5h = phase < 2 ? 100 : phase === 2 ? 0 : 3;
  const resetCreditAvailable = phase < 2;
  const codexReadiness: VaporPoolRow["readiness"] =
    phase === 0 ? "LIMITED" : phase === 1 ? "RESETTING" : "ACTIVE";
  const pooledUsedPct =
    phase < 2 ? 68 : phase === 2 ? 41 : 42;

  const resetBanner =
    phase === 0
      ? ({
          tone: "warn",
          text: "5h rate limit reached (100%) · 1 reset credit eligible on codex:plus-1",
        } as const)
      : phase === 1
        ? ({
            tone: "accent",
            text: "Invoking account/rateLimitResetCredit inline · holding codex:plus-1 lease",
          } as const)
        : phase === 2
          ? ({
              tone: "ok",
              text: "Immediate re-probe OK · 5h quota 100% → 0% · ready without rotating",
            } as const)
          : ({
              tone: "ok",
              text: "Turn 07 finished on codex:plus-1 · 0 rotations · reset credit consumed",
            } as const);

  const codexOsc: Osc7501State =
    phase === 0 ? "blocked" : phase === 3 ? "done" : "working";
  const codexOscDetail =
    phase === 0
      ? "5h limit 100%"
      : phase === 1
        ? "claiming reset"
        : phase === 2
          ? "re-probing 0%"
          : "patch applied";

  const vaporOsc: Osc7501State = phase === 3 ? "idle" : "working";
  const vaporOscDetail =
    phase === 0
      ? "credit eligible"
      : phase === 1
        ? "RESETTING"
        : phase === 2
          ? "ACTIVE (0%)"
          : "pool synced";

  const poolRows: readonly VaporPoolRow[] = [
    {
      accountId: "codex:plus-1",
      provider: "codex",
      readiness: codexReadiness,
      used5hPct: codexQuota5h,
      used7dPct: 49,
      lease: "tty/03",
      selected: true,
    },
    {
      accountId: "codex:pro-2",
      provider: "codex",
      readiness: "READY",
      used5hPct: 26,
      used7dPct: 31,
      lease: "—",
    },
    {
      accountId: "claude:pro-2",
      provider: "claude",
      readiness: "ACTIVE",
      used5hPct: 22,
      used7dPct: 29,
      lease: "tty/01",
    },
    {
      accountId: "agy:ultra-1",
      provider: "agy",
      readiness: "READY",
      used5hPct: 14,
      used7dPct: 18,
      lease: "—",
    },
  ];

  const vaporLastEvent =
    phase === 0
      ? "codex:plus-1 5h=100% · reset_credit=1 available · holding lease tty/03"
      : phase === 1
        ? "account/rateLimitResetCredit dispatched · codex:plus-1 → RESETTING"
        : phase === 2
          ? "immediate re-probe 200 OK · codex:plus-1 RESETTING → ACTIVE (0% 5h)"
          : "turn 07 complete · codex:plus-1 kept active (swapEpoch unchanged: 2)";

  const panes: readonly RexPane[] = [
    {
      id: "pane-codex",
      title: "vapor codex · codex:plus-1",
      command: "vapor codex --auto-reset",
      osc7501: codexOsc,
      oscDetail: codexOscDetail,
      focused: true,
      tui: {
        kind: "codex",
        account: "codex:plus-1",
        model: "gpt-5.3-codex",
        turnLabel:
          phase === 3
            ? "turn 07 · applied reset_credit.rs"
            : "turn 07 · patching reset_credit.rs",
        quota5hPct: codexQuota5h,
        resetCreditAvailable,
        resetBanner,
        filePath: "crates/vapor-daemon/src/reset_credit.rs",
        diff: diffLines,
        prompt,
      },
    },
    {
      id: "pane-vapor-codex",
      title: "vapor tui · reset controller",
      command: "vapor tui --filter codex",
      osc7501: vaporOsc,
      oscDetail: vaporOscDetail,
      focused: false,
      tui: {
        kind: "vapor",
        daemonAddr: "unix:///run/vapor/daemon.sock",
        pooledUsedPct,
        activeSessions: 2,
        readyAccounts: phase < 2 ? 2 : 3,
        totalAccounts: 4,
        swapEpoch: 2,
        lastEvent: vaporLastEvent,
        rows: poolRows,
      },
    },
  ];

  const tabs: readonly RexTab[] = [
    {
      id: "tab-codex",
      label: "1: codex · reset-claim",
      osc7501: codexOsc,
      active: true,
    },
    {
      id: "tab-rpc",
      label: "2: rpc-trace",
      osc7501: phase === 1 ? "working" : "idle",
    },
  ];

  const callout =
    phase === 1
      ? ({
          tone: "accent",
          title: "account/rateLimitResetCredit",
          detail: "Claiming inline reset credit while codex:plus-1 stays in RESETTING",
        } as const)
      : phase === 2
        ? ({
            tone: "ok",
            title: "RESETTING → ACTIVE",
            detail: "Immediate re-probe restored 5h quota to 0% without rotating away",
          } as const)
        : undefined;

  const revisionKey = [
    "codex-reset-claim",
    phase,
    prompt.length,
    codexQuota5h,
    pooledUsedPct,
  ].join(":");

  return {
    scenarioId: "codex-reset-claim",
    timeMs,
    durationMs,
    progress,
    phaseLabel,
    hostLabel: "mac-studio · rex 0.9.4",
    layout: "split-v",
    tabs,
    panes,
    callout,
    revisionKey,
  };
}

function evaluateMultiAgentFleet(rawTimeMs: number): EvaluatedScene {
  const durationMs = 11000;
  const timeMs = clampTime(rawTimeMs, durationMs);
  const progress = timeMs / durationMs;
  const phase = stepIndex(timeMs, [2800, 5800, 8400]);
  const cursorVisible = Math.floor(timeMs / 500) % 2 === 0;

  const phaseLabels = [
    "Fleet Boot · Codex Blocked, Claude & Agy Working",
    "OSC 7501 Live · Codex Unblocking, Agy Verifying",
    "Fleet Converging · Codex Working, Agy Done",
    "Steady Fleet · All Agents Green",
  ] as const;
  const phaseLabel = phaseLabels[phase] ?? phaseLabels[0];

  const claudeDraft = typewriterText(
    "Wiring dirty-rect WebGL texture upload keyed by revisionKey so idle frames upload 0 bytes.",
    timeMs,
    400,
    40,
  );
  const codexOsc: Osc7501State = phase < 2 ? "blocked" : "working";
  const agyOsc: Osc7501State = phase < 2 ? "working" : "done";
  const fleetTabOsc: Osc7501State = phase < 2 ? "blocked" : "working";

  const claudeMessages: readonly ClaudeMessage[] = [
    {
      role: "user",
      label: "you",
      text: "Ensure the 3D Rex terminal stage only uploads CanvasTexture when revisionKey changes.",
    },
    {
      role: "tool",
      label: "Edit packages/mockups/src/stage3d.ts",
      text: "+28 -6 · gate texture.needsUpdate on scene.revisionKey",
      tone: "accent",
    },
    {
      role: "assistant",
      label: "claude:max-3",
      text: claudeDraft,
    },
  ];

  const codexDiff: readonly CodexDiffLine[] = [
    { kind: "hunk", text: "@@ -31,6 +31,10 @@ pub fn parse_osc_7501(seq: &str) -> Option<PaneStatus> {" },
    { kind: "ctx", text: "    match seq.trim() {" },
    { kind: "add", text: "        \"state=working\" => Some(PaneStatus::Working)," },
    { kind: "add", text: "        \"state=blocked\" => Some(PaneStatus::Blocked)," },
    { kind: "add", text: "        \"state=done\" => Some(PaneStatus::Done)," },
    { kind: "ctx", text: "        _ => None," },
    { kind: "ctx", text: "    }" },
  ];

  const codexPrompt =
    phase < 2
      ? "Waiting for OSC 7501 approval gate on rex-term/src/osc.rs..."
      : typewriterText(
          "Approved · applying OSC 7501 parser patch & running cargo test",
          timeMs,
          5900,
          44,
        );

  const agySteps: readonly AgyStep[] = [
    { title: "Validate 12 terminal themes", status: "done" },
    {
      title: "Replay deterministic timeline fixtures",
      status: phase === 0 ? "active" : "done",
    },
    {
      title: "Assert OSC 7501 tab transitions",
      status: phase < 1 ? "pending" : phase === 1 ? "active" : "done",
    },
    {
      title: "Publish verification report",
      status: phase < 2 ? "pending" : "done",
    },
  ];

  const agyLogs: string[] = [
    "[00:01] themes: 12/12 hex palettes valid (6 dark, 6 light)",
  ];
  if (phase >= 1) {
    agyLogs.push("[00:03] scenarios: 3/3 deterministic across sampled frames");
  }
  if (phase >= 2) {
    agyLogs.push("[00:06] osc7501: claude=working codex=working agy=done");
    agyLogs.push("[00:07] suite passed · 24/24 assertions green");
  }

  const agyQuotaPct =
    phase === 0 ? 18 : phase === 1 ? 21 : 23;
  const codexQuotaPct =
    phase < 2 ? 54 : phase === 2 ? 56 : 58;

  const panes: readonly RexPane[] = [
    {
      id: "pane-fleet-claude",
      title: "claude · claude:max-3",
      command: "vapor claude",
      osc7501: "working",
      oscDetail: phase < 2 ? "editing stage3d" : "verifying fps",
      focused: phase < 2,
      tui: {
        kind: "claude",
        account: "claude:max-3",
        model: "claude-opus-4-6",
        branch: "feat/mockups-3d",
        costUsd: phase < 2 ? "$0.84" : "$0.96",
        contextPct: phase < 2 ? 41 : 45,
        statusBanner: {
          tone: "accent",
          text: "OSC 7501: working · streaming WebGL stage patch",
        },
        messages: claudeMessages,
        inputDraft: "",
        cursorVisible,
      },
    },
    {
      id: "pane-fleet-codex",
      title: "codex · codex:pro-2",
      command: "vapor codex",
      osc7501: codexOsc,
      oscDetail: phase < 2 ? "awaiting approval" : "applying diff",
      focused: phase === 2,
      tui: {
        kind: "codex",
        account: "codex:pro-2",
        model: "gpt-5.3-codex",
        turnLabel: phase < 2 ? "turn 04 · blocked" : "turn 04 · applying",
        quota5hPct: codexQuotaPct,
        resetCreditAvailable: true,
        resetBanner:
          phase < 2
            ? {
                tone: "warn",
                text: "OSC 7501: blocked · awaiting approval on osc.rs patch",
              }
            : {
                tone: "ok",
                text: "OSC 7501: working · approval granted, running tests",
              },
        filePath: "crates/rex-term/src/osc.rs",
        diff: codexDiff,
        prompt: codexPrompt,
      },
    },
    {
      id: "pane-fleet-agy",
      title: "agy · agy:ultra-1",
      command: "vapor agy",
      osc7501: agyOsc,
      oscDetail: phase < 2 ? "running checks" : "24/24 passed",
      focused: phase >= 3,
      tui: {
        kind: "agy",
        account: "agy:ultra-1",
        model: "gemini-3-pro",
        quotaPct: agyQuotaPct,
        steps: agySteps,
        activeTool:
          phase === 0
            ? "node --test timeline.test.ts"
            : phase === 1
              ? "osc7501-assert --fleet"
              : "idle · verified",
        logLines: agyLogs,
      },
    },
  ];

  const tabs: readonly RexTab[] = [
    {
      id: "tab-fleet",
      label: "1: fleet · split-3",
      osc7501: fleetTabOsc,
      active: true,
    },
    {
      id: "tab-codex-bg",
      label: "2: codex-worker",
      osc7501: codexOsc,
    },
    {
      id: "tab-agy-bg",
      label: "3: agy-verify",
      osc7501: agyOsc,
    },
  ];

  const callout =
    phase === 0
      ? ({
          tone: "warn",
          title: "OSC 7501 · Codex Blocked",
          detail: "Rex tab & pane badges surface blocked state immediately",
        } as const)
      : phase === 2
        ? ({
            tone: "ok",
            title: "OSC 7501 · Live Transitions",
            detail: "Codex blocked → working · Agy working → done",
          } as const)
        : undefined;

  const revisionKey = [
    "multi-agent-fleet",
    phase,
    claudeDraft.length,
    codexPrompt.length,
    cursorVisible ? 1 : 0,
  ].join(":");

  return {
    scenarioId: "multi-agent-fleet",
    timeMs,
    durationMs,
    progress,
    phaseLabel,
    hostLabel: "mac-studio · rex 0.9.4 · 3 panes",
    layout: "split-3",
    tabs,
    panes,
    callout,
    revisionKey,
  };
}

export const SCENARIOS: readonly ScenarioDefinition[] = [
  {
    id: "in-place-rotation",
    title: "In-Place PTY Rotation",
    subtitle:
      "5h quota cap → confirming_original (NoStaleOriginalStop) → seamless epoch 3→4 swap",
    durationMs: 12000,
    evaluate: evaluateInPlaceRotation,
  },
  {
    id: "codex-reset-claim",
    title: "Codex Auto-Reset Claim",
    subtitle:
      "Inline account/rateLimitResetCredit claim & immediate re-probe without rotating away",
    durationMs: 10000,
    evaluate: evaluateCodexResetClaim,
  },
  {
    id: "multi-agent-fleet",
    title: "Multi-Agent Rex Fleet",
    subtitle:
      "3-pane Claude, Codex & Agy fleet with live OSC 7501 tab and pane status transitions",
    durationMs: 11000,
    evaluate: evaluateMultiAgentFleet,
  },
];

export const DEFAULT_SCENARIO_ID = "in-place-rotation";

const DEFAULT_SCENARIO: ScenarioDefinition = SCENARIOS[0]!;

export function getScenarioById(id: string): ScenarioDefinition {
  for (const scenario of SCENARIOS) {
    if (scenario.id === id) {
      return scenario;
    }
  }
  return DEFAULT_SCENARIO;
}
