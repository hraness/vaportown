import {
  COASTAL_ACTIVE_WINDOWS,
  COASTAL_DURATION,
  COASTAL_PROMPT,
  coastalStepAt,
  isCoastalAnimatingAt,
} from "./coastal-story.js";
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
  VaporMenubarAccount,
  VaporMenubarState,
  VaporMenubarTask,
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
    "Limit Reached · Checking Before Switching",
    "Switching Accounts · Same Pane",
    "New Session · claude:pro-2 Streaming",
    "Work Continued · claude:pro-2",
  ] as const;
  const phaseLabel = phaseLabels[phase] ?? phaseLabels[0];

  const initialReply = typewriterText(
    "Updated HandoffCoordinator::prepare_swap to re-check the original session before it is stopped.",
    timeMs,
    250,
    58,
  );
  const resumedReply = typewriterText(
    "Read the handoff. Continuing on claude:pro-2 — added regression tests for the epoch guards.",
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
      text: "Make the handoff re-check the original session before stopping it, and add tests.",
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
      text: "5-hour limit reached on claude:pro-1 · checking it is still limited",
      tone: "warn",
    });
  }

  if (phase >= 2) {
    baseMessages.push({
      role: "system",
      label: "vapor-pty",
      text: "Same pane · new session on claude:pro-2 with the last 20 turns",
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
          text: "5-hour limit on claude:pro-1 · confirming before switching",
        } as const)
      : phase === 2
        ? ({
            tone: "accent",
            text: "Switched claude:pro-1 → claude:pro-2 · same pane · handoff: last 20 turns",
          } as const)
        : phase >= 3
          ? ({
              tone: "ok",
              text:
                phase === 4
                  ? "Seamless handoff verified on claude:pro-2 · 14/14 vapor-pty tests passed"
                  : "Active on claude:pro-2 · 5-hour usage 19%",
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
        ? "checking claude:pro-1 is still limited · tty/01"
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
          title: "Limit reached",
          detail: "Checking the session is still limited before switching",
        } as const)
      : phase === 2
        ? ({
            tone: "accent",
            title: "Switched accounts",
            detail: "claude:pro-1 → claude:pro-2 · same pane, handoff attached",
          } as const)
        : phase === 4
          ? ({
              tone: "ok",
              title: "Continuity Preserved",
              detail: "Work continued on claude:pro-2 · 14/14 tests passed",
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
  const durationMs = 20000;
  const timeMs = clampTime(rawTimeMs, durationMs);
  const progress = timeMs / durationMs;
  // 4 comedic dispatch beats, 5s each, seamlessly looping
  const beat = stepIndex(timeMs, [5000, 10000, 15000]);
  const beatMs = timeMs - beat * 5000;
  const dispatched = beatMs >= 2650;
  const sendPressed = beatMs >= 2550 && beatMs < 2900;
  const cursorVisible = Math.floor(timeMs / 460) % 2 === 0;

  const dispatches = [
    {
      repo: "web",
      provider: "claude" as const,
      model: "Opus",
      slug: "button-pop-14pct",
      prompt: "make the button pop 14% more, no further questions",
      phaseLabel: "Dispatch → Claude · Calibrating Button Pop",
    },
    {
      repo: "api",
      provider: "codex" as const,
      model: "GPT-5.3",
      slug: "unflake-before-ci",
      prompt: "fix the flaky test before CI notices we're scared",
      phaseLabel: "Dispatch → Codex · Removing load-bearing sleep()",
    },
    {
      repo: "island",
      provider: "agy" as const,
      model: "Gemini 4",
      slug: "seagull-airspace",
      prompt: "teach the seagulls to respect the horizon",
      phaseLabel: "Dispatch → Agy · Filing Coastal Gull NOTAM",
    },
    {
      repo: "prod",
      provider: "claude" as const,
      model: "Opus",
      slug: "friday-stealth-ship",
      prompt: "ship it on a Friday, tell nobody",
      phaseLabel: "Dispatch → Claude · Friday Stealth Deploy",
    },
  ] as const;

  const activeDispatch = dispatches[beat] ?? dispatches[0];
  const phaseLabel = activeDispatch.phaseLabel;

  const promptDraft = dispatched
    ? ""
    : typewriterText(activeDispatch.prompt, beatMs, 260, 28);

  // Build the active WORKING list in the Vapor menubar popover
  const baseWorking: VaporMenubarTask[] = [
    {
      slug: "button-pop-14pct",
      repo: "web",
      provider: "claude",
      model: "Opus",
      age: beat === 0 ? "now" : `${beat * 5}s`,
      justArrived: beat === 0 && dispatched,
    },
    {
      slug: "unflake-before-ci",
      repo: "api",
      provider: "codex",
      model: "GPT-5.3",
      age: beat === 1 ? "now" : beat > 1 ? `${(beat - 1) * 5}s` : "18s",
      justArrived: beat === 1 && dispatched,
    },
    {
      slug: "seagull-airspace",
      repo: "island",
      provider: "agy",
      model: "Gemini 4",
      age: beat === 2 ? "now" : beat > 2 ? "5s" : "34s",
      justArrived: beat === 2 && dispatched,
    },
  ];
  const working: VaporMenubarTask[] =
    beat === 3 && dispatched
      ? [
          {
            slug: "friday-stealth-ship",
            repo: "prod",
            provider: "claude",
            model: "Opus",
            age: "now",
            justArrived: true,
          },
          baseWorking[0]!,
          baseWorking[1]!,
        ]
      : beat === 0 && !dispatched
        ? [baseWorking[1]!, baseWorking[2]!, {
            slug: "friday-stealth-ship",
            repo: "prod",
            provider: "claude",
            model: "Opus",
            age: "1m",
          }]
        : beat === 1 && dispatched
          ? [baseWorking[1]!, baseWorking[0]!, baseWorking[2]!]
          : beat === 2 && dispatched
            ? [baseWorking[2]!, baseWorking[1]!, baseWorking[0]!]
            : baseWorking;

  const accounts: readonly VaporMenubarAccount[] = [
    {
      name: "personal",
      provider: "claude",
      statusTone: "warn",
      used5hPct: 100,
      used5hWarn: "44m",
      used7dPct: 71,
    },
    {
      name: "work",
      provider: "claude",
      statusTone: "ok",
      activeLabel: "2 active",
      used5hPct: 34 + beat * 2,
      used7dPct: 42,
    },
    {
      name: "team",
      provider: "codex",
      statusTone: "ok",
      activeLabel: "1 active",
      claimReset: true,
    },
    {
      name: "Antigravity",
      provider: "agy",
      statusTone: "ok",
      used5hPct: 18 + (beat >= 2 ? 3 : 0),
    },
  ];

  const menubar: VaporMenubarState = {
    promptDraft,
    promptPlaceholder: "Dispatch a task to Rex...",
    cursorVisible: !dispatched && cursorVisible,
    repo: activeDispatch.repo,
    provider: activeDispatch.provider,
    sendPressed,
    needsYou: {
      slug: beat === 1 || beat === 2 ? "nuke-node-modules" : "upgrade-payments-sdk",
      detail:
        beat === 1 || beat === 2
          ? "api · GPT-5.3 · Allow Bash: rm -rf ./node_modules (y/please)"
          : "api · GPT-5.3 · Permission: Allow Bash: npm run yolo...",
      age: beat >= 2 ? "14s" : "30s",
    },
    working,
    accounts,
    readyCount: 3,
    syncedAgo: "15s ago",
    homeBadgeCount: 4,
  };

  // Left pane: Claude reacts live to Beats 0 & 3
  const claudeIsFriday = beat === 3 && dispatched;
  const claudeReply = claudeIsFriday
    ? typewriterText(
        "Merged. Closed laptop. Hearing only ocean waves and zero Slack pings.",
        beatMs,
        2800,
        44,
      )
    : beat === 0 && !dispatched
      ? "Standing by. Ready to over-deliver with zero follow-up questions."
      : typewriterText(
          "Done. Calibrated shadow to 1.14x pop. Pretending I didn't see the 400-line TODO.",
          beat === 0 ? beatMs : 5000,
          2800,
          44,
        );

  const claudeMessages: readonly ClaudeMessage[] = claudeIsFriday
    ? [
        {
          role: "user",
          label: "vapor menubar",
          text: "ship it on a Friday, tell nobody",
        },
        {
          role: "tool",
          label: "Bash gh pr merge --auto --squash",
          text: "✓ merged #409 · muted #deploys · set status: 'deep work'",
          tone: "ok",
        },
        {
          role: "assistant",
          label: "claude:max-3",
          text: claudeReply,
        },
      ]
    : [
        {
          role: "user",
          label: "vapor menubar",
          text: "make the button pop 14% more, no further questions",
        },
        {
          role: "tool",
          label: "Edit src/ui/Button.tsx",
          text: "+3 -1 · popFactor: 1.00 -> 1.14 (resisted asking clarifying Qs)",
          tone: "accent",
        },
        {
          role: "assistant",
          label: "claude:max-3",
          text: claudeReply,
        },
      ];

  // Top-right pane: Codex reacts live to Beat 1
  const codexActive = beat === 1 && dispatched;
  const codexOsc: Osc7501State = beat === 0 ? "blocked" : codexActive ? "working" : "done";
  const codexDiff: readonly CodexDiffLine[] = [
    { kind: "hunk", text: "@@ -31,5 +31,5 @@ async fn wait_for_sync() {" },
    { kind: "del", text: "    sleep(Duration::from_millis(500)).await; // surely enough" },
    { kind: "add", text: "    sync_barrier.wait().await; // no more praying" },
    { kind: "ctx", text: "    assert!(state.is_converged());" },
    { kind: "ctx", text: "}" },
  ];
  const codexPrompt = codexActive
    ? typewriterText(
        "Removed 47ms race & load-bearing sleep(). CI suspects nothing.",
        beatMs,
        2800,
        42,
      )
    : beat >= 2
      ? "14/14 green. CI remains blissfully unaware."
      : "Waiting on vapor menubar dispatch...";

  // Bottom-right pane: Antigravity reacts live to Beat 2
  const agyActive = beat === 2 && dispatched;
  const agyOsc: Osc7501State = agyActive ? "working" : "done";
  const agySteps: readonly AgyStep[] = [
    { title: "Audit coastal seagull flight paths", status: "done" },
    {
      title: "File NOTAM with Vapor Town harbor",
      status: beat < 2 ? "done" : agyActive && beatMs < 3700 ? "active" : "done",
    },
    {
      title: "Verify 0 gulls clipped the MacBook",
      status: agyActive && beatMs < 4200 ? "active" : "done",
    },
  ];
  const agyLogs: readonly string[] = [
    "[00:08] gulls: 4/4 complying with coastal airspace",
    "[00:13] harbor: sailboat tack cleared; zero coffee spilled",
  ];

  const claudeOsc: Osc7501State =
    (beat === 0 || beat === 3) && dispatched ? "working" : "done";
  const fleetTabOsc: Osc7501State =
    codexOsc === "blocked" ? "blocked" : "working";

  const panes: readonly RexPane[] = [
    {
      id: "pane-fleet-claude",
      title: "claude · claude:max-3",
      command: "vapor claude",
      osc7501: claudeOsc,
      oscDetail: claudeIsFriday ? "stealth merge" : "1.14x pop",
      focused: beat === 0 || beat === 3,
      tui: {
        kind: "claude",
        account: "claude:max-3",
        model: "claude-opus-4-6",
        branch: claudeIsFriday ? "main" : "feat/pop-14pct",
        costUsd: claudeIsFriday ? "$1.12" : "$0.84",
        contextPct: claudeIsFriday ? 48 : 41,
        statusBanner: {
          tone: claudeIsFriday ? "ok" : "accent",
          text: claudeIsFriday
            ? "OSC 7501: done · Friday deploy complete, tell nobody"
            : "OSC 7501: working · dispatched from Vapor menubar",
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
      oscDetail: codexActive ? "unflaking" : "ci fooled",
      focused: beat === 1,
      tui: {
        kind: "codex",
        account: "codex:pro-2",
        model: "gpt-5.3-codex",
        turnLabel: codexActive ? "turn 04 · unflaking" : "turn 04 · green",
        quota5hPct: 54 + beat,
        resetCreditAvailable: true,
        resetBanner: {
          tone: codexOsc === "blocked" ? "warn" : "ok",
          text:
            codexOsc === "blocked"
              ? "OSC 7501: blocked · awaiting permission"
              : "OSC 7501: working · removed load-bearing sleep()",
        },
        filePath: "crates/rex-term/src/sync.rs",
        diff: codexDiff,
        prompt: codexPrompt,
      },
    },
    {
      id: "pane-fleet-agy",
      title: "agy · agy:ultra-1",
      command: "vapor agy",
      osc7501: agyOsc,
      oscDetail: agyActive ? "briefing gulls" : "airspace clear",
      focused: beat === 2,
      tui: {
        kind: "agy",
        account: "agy:ultra-1",
        model: "gemini-3-pro",
        quotaPct: 18 + beat,
        steps: agySteps,
        activeTool: agyActive ? "notam-gulls --horizon" : "idle · airspace clear",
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

  const revisionKey = [
    "multi-agent-fleet",
    beat,
    dispatched ? 1 : 0,
    sendPressed ? 1 : 0,
    promptDraft.length,
    claudeReply.length,
    codexPrompt.length,
    agySteps.map((s) => s.status[0]).join(""),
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
    menubar,
    revisionKey,
  };
}

const coastalDesk = evaluateMultiAgentFleet(8450);

function easeOutCubic01(t: number): number {
  const clamped = t <= 0 ? 0 : t >= 1 ? 1 : t;
  const inv = 1 - clamped;
  return 1 - inv * inv * inv;
}

function easeInCubic01(t: number): number {
  const clamped = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return clamped * clamped * clamped;
}

function evaluateCoastalHandoff(rawTimeMs: number): EvaluatedScene {
  const timeMs = clampTime(rawTimeMs, COASTAL_DURATION);
  const coastalStep = coastalStepAt(timeMs);
  const typing = coastalStep.id === "dispatch" && timeMs < 5650;
  const promptDraft = typing ? typewriterText(COASTAL_PROMPT, timeMs, 180, 32) : "";
  const cursorVisible = typing && Math.floor(timeMs / 460) % 2 === 0;
  const base = coastalDesk;
  const task = {
    slug: "staging-smoke-checks",
    repo: "web",
    provider: "codex" as const,
    model: "GPT-5.3",
    age: "now",
  };
  const stage = coastalStep.id;
  const waiting = stage === "handoff" || stage === "verify";
  const recording = stage === "teach";
  const running = stage === "resume" || recording || (stage === "dispatch" && !typing);
  const status = stage === "done" ? "done" : waiting ? "blocked" : running ? "working" : "idle";
  const codex = base.panes.find((pane) => pane.tui.kind === "codex");
  const openProgress =
    stage !== "dispatch"
      ? undefined
      : timeMs < 160
        ? easeOutCubic01(timeMs / 160)
        : timeMs > 6820
          ? 1 - easeInCubic01((timeMs - 6820) / 180)
          : 1;
  const sendPressed = timeMs >= 5550 && timeMs < 5900;
  const animating = isCoastalAnimatingAt(timeMs);
  const holdSlot = animating
    ? Math.floor(timeMs / 16)
    : `hold-${COASTAL_ACTIVE_WINDOWS.findIndex(([start]) => timeMs < start)}`;
  return {
    ...base,
    scenarioId: "coastal-handoff",
    timeMs,
    durationMs: COASTAL_DURATION,
    progress: timeMs / COASTAL_DURATION,
    phaseLabel: coastalStep.caption,
    coastalStep,
    tabs: base.tabs.map((tab) => tab.id === "tab-fleet" || tab.id === "tab-codex-bg"
      ? { ...tab, osc7501: status }
      : tab),
    panes: base.panes.map((pane) => pane === codex && pane.tui.kind === "codex" ? {
      ...pane,
      title: "Staging smoke checks",
      osc7501: status,
      oscDetail: stage === "done" ? "4 checks passed" : undefined,
      tui: {
        ...pane.tui,
        turnLabel: "staging smoke checks",
        resetBanner: undefined,
        filePath: "checks/staging",
        diff: stage === "done"
          ? [
              { kind: "add", text: "✓ Dashboard opens" },
              { kind: "add", text: "✓ Work profile signed in" },
              { kind: "add", text: "✓ API responds" },
              { kind: "add", text: "✓ Export completes" },
            ]
          : [{ kind: "ctx", text: waiting ? "Waiting for browser sign-in" : recording ? "Teaching the staging checks workflow" : running ? "Running smoke checks…" : "Ready for dispatch" }],
        prompt: "",
      },
    } : pane),
    menubar: stage === "dispatch" ? {
      ...base.menubar!,
      promptDraft,
      cursorVisible,
      repo: "web",
      sendPressed,
      openProgress,
      needsYou: undefined,
      working: typing ? base.menubar!.working.slice(1) : [{ ...task, justArrived: true }, ...base.menubar!.working.slice(1)],
    } : undefined,
    revisionKey: ["coastal", stage, holdSlot, promptDraft.length, cursorVisible, typing, sendPressed].join(":"),
  };
}

export const COASTAL_SCENARIO_ID = "coastal-handoff";

export const SCENARIOS: readonly ScenarioDefinition[] = [
  {
    id: "in-place-rotation",
    title: "Switching at a Limit",
    subtitle:
      "5-hour limit → check → new session on the next account, in the same pane",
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
      "Open Vapor menubar dispatching prompts live to Claude, Codex & Agy panes in Rex",
    durationMs: 20000,
    evaluate: evaluateMultiAgentFleet,
  },
  {
    id: COASTAL_SCENARIO_ID,
    title: "Browser Handoff",
    subtitle: "Menu bar dispatch, a browser sign-in, and the result on Mac and iPhone",
    durationMs: COASTAL_DURATION,
    evaluate: evaluateCoastalHandoff,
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
