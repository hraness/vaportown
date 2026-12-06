/**
 * Frozen contracts for @vaportown/mockups — deterministic 2D + WebGL 3D
 * Rex terminal & AI coding agent TUI mockups.
 *
 * Pure data & types only. Zero DOM, zero Three.js, zero I/O.
 */

export type ThemeMode = "dark" | "light";

export interface TerminalTheme {
  readonly id: string;
  readonly name: string;
  readonly family: string;
  readonly mode: ThemeMode;
  /** Outer Rex window chrome & tab bar */
  readonly chromeBg: string;
  readonly chromeBorder: string;
  /** Pane canvas & elevated sub-panels */
  readonly bg: string;
  readonly surface: string;
  readonly selection: string;
  readonly border: string;
  /** Typography */
  readonly fg: string;
  readonly muted: string;
  readonly cursor: string;
  /** Semantic & OSC 7501 status colors */
  readonly accent: string;
  readonly ok: string;
  readonly warn: string;
  readonly err: string;
  readonly info: string;
  /** Provider identity colors */
  readonly claude: string;
  readonly codex: string;
  readonly agy: string;
  /** 3D stage backdrop & hardware bezel tint */
  readonly stageBg: string;
  readonly bezel: string;
}

export type Osc7501State = "working" | "idle" | "blocked" | "done" | "error";

export type TuiKind = "claude" | "codex" | "agy" | "vapor";

export interface ClaudeMessage {
  readonly role: "user" | "assistant" | "tool" | "system";
  readonly label?: string | undefined;
  readonly text: string;
  readonly tone?: "default" | "ok" | "warn" | "err" | "accent" | undefined;
}

export interface ClaudeTuiState {
  readonly kind: "claude";
  readonly account: string;
  readonly model: string;
  readonly branch: string;
  readonly costUsd: string;
  readonly contextPct: number;
  readonly statusBanner?:
    | {
        readonly tone: "accent" | "ok" | "warn" | "err";
        readonly text: string;
      }
    | undefined;
  readonly messages: readonly ClaudeMessage[];
  readonly inputDraft: string;
  readonly cursorVisible: boolean;
}

export interface CodexDiffLine {
  readonly kind: "ctx" | "add" | "del" | "hunk";
  readonly text: string;
}

export interface CodexTuiState {
  readonly kind: "codex";
  readonly account: string;
  readonly model: string;
  readonly turnLabel: string;
  readonly quota5hPct: number;
  readonly resetCreditAvailable: boolean;
  readonly resetBanner?:
    | {
        readonly tone: "accent" | "ok" | "warn";
        readonly text: string;
      }
    | undefined;
  readonly filePath: string;
  readonly diff: readonly CodexDiffLine[];
  readonly prompt: string;
}

export interface AgyStep {
  readonly title: string;
  readonly status: "done" | "active" | "pending";
}

export interface AgyTuiState {
  readonly kind: "agy";
  readonly account: string;
  readonly model: string;
  readonly quotaPct: number;
  readonly steps: readonly AgyStep[];
  readonly activeTool: string;
  readonly logLines: readonly string[];
}

export interface VaporPoolRow {
  readonly accountId: string;
  readonly provider: "claude" | "codex" | "agy";
  readonly readiness: "READY" | "ACTIVE" | "LIMITED" | "RESETTING";
  readonly used5hPct: number;
  readonly used7dPct: number;
  readonly lease: string;
  readonly selected?: boolean | undefined;
}

export interface VaporTuiState {
  readonly kind: "vapor";
  readonly daemonAddr: string;
  readonly pooledUsedPct: number;
  readonly activeSessions: number;
  readonly readyAccounts: number;
  readonly totalAccounts: number;
  readonly swapEpoch: number;
  readonly lastEvent: string;
  readonly rows: readonly VaporPoolRow[];
}

export type PaneTuiState =
  | ClaudeTuiState
  | CodexTuiState
  | AgyTuiState
  | VaporTuiState;

export interface RexPane {
  readonly id: string;
  readonly title: string;
  readonly command: string;
  readonly osc7501: Osc7501State;
  readonly oscDetail?: string | undefined;
  readonly focused?: boolean | undefined;
  readonly tui: PaneTuiState;
}

export interface RexTab {
  readonly id: string;
  readonly label: string;
  readonly osc7501: Osc7501State;
  readonly active?: boolean | undefined;
}

export type RexLayout = "single" | "split-v" | "split-3" | "grid-2x2";

export interface MenubarUsageBar {
  readonly provider: "claude" | "codex" | "agy";
  /** Remaining quota 0..100 (drains down and snaps back on account rotation). */
  readonly remainingPct: number;
  readonly rotating?: boolean | undefined;
}

export interface VaporMenubarTask {
  readonly slug: string;
  readonly repo: string;
  readonly provider: "claude" | "codex" | "agy";
  readonly model: string;
  readonly age: string;
  readonly justArrived?: boolean | undefined;
}

export interface VaporMenubarAccount {
  readonly name: string;
  readonly provider: "claude" | "codex" | "agy";
  readonly statusTone: "ok" | "warn";
  readonly activeLabel?: string | undefined;
  readonly used5hPct?: number | undefined;
  readonly used5hWarn?: string | undefined;
  readonly used7dPct?: number | undefined;
  readonly claimReset?: boolean | undefined;
}

export interface VaporMenubarState {
  readonly promptDraft: string;
  readonly promptPlaceholder: string;
  readonly cursorVisible: boolean;
  readonly repo: string;
  readonly provider: "claude" | "codex" | "agy";
  readonly sendPressed: boolean;
  readonly needsYou?:
    | {
        readonly slug: string;
        readonly detail: string;
        readonly age: string;
      }
    | undefined;
  readonly working: readonly VaporMenubarTask[];
  readonly accounts: readonly VaporMenubarAccount[];
  readonly readyCount: number;
  readonly syncedAgo: string;
  readonly homeBadgeCount: number;
  /** Optional 0..1 macOS popover open/close animation progress (defaults to 1). */
  readonly openProgress?: number | undefined;
}

export interface EvaluatedScene {
  readonly scenarioId: string;
  readonly timeMs: number;
  readonly durationMs: number;
  readonly progress: number;
  readonly phaseLabel: string;
  readonly hostLabel: string;
  readonly layout: RexLayout;
  readonly tabs: readonly RexTab[];
  readonly panes: readonly RexPane[];
  readonly coastalStep?: import("./coastal-story.js").CoastalStep | undefined;
  /** Optional open Vapor macOS menubar popover hovering over Rex */
  readonly menubar?: VaporMenubarState | undefined;
  /** Optional live-draining subscription quota bars in the macOS menu bar */
  readonly menubarUsageBars?: readonly MenubarUsageBar[] | undefined;
  /** Optional exaggerated account-pool badge next to the menu bar usage bars (e.g. "×18") */
  readonly menubarPoolBadge?: string | undefined;
  /** Optional floating annotation pill (rendered in Z-depth in 3D, overlay in 2D) */
  readonly callout?:
    | {
        readonly tone: "accent" | "ok" | "warn";
        readonly title: string;
        readonly detail: string;
      }
    | undefined;
  /** Monotonic hash/key that changes only when visual state changes (for WebGL dirty uploads) */
  readonly revisionKey: string;
}

export interface ScenarioMetadata {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly durationMs: number;
}

export interface ScenarioDefinition extends ScenarioMetadata {
  readonly evaluate: (timeMs: number) => EvaluatedScene;
}

export type CameraPreset = "hero" | "isometric" | "front" | "side";
export type RenderMode = "2d" | "3d";
