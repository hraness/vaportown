/**
 * Deferred lazy-loaded controller for the Vapor Town Intelligence Explosion &
 * Solarpunk Singularity narrative, 3D megacity architecture, living aerial &
 * maritime traffic, MacBook/iPhone screen overlays, and localStorage persistence.
 *
 * Loaded dynamically by StageWebGL after the first complete scene frame so
 * first-paint bundle budgets remain completely unaffected.
 */
import * as THREE from "three";
import type { EvaluatedScene } from "../types.js";
import { createPropLightUniforms, updatePropLight } from "./prop-lighting.js";
import type { SeascapeState } from "./seascape-sim.js";
import { buildSingularityArchitecture } from "./singularity-architecture.js";
import { buildSingularityRexScene } from "./singularity-rex.js";
import {
  paintMacBookSingularityOverlay,
  paintPhoneSingularityOverlay,
} from "./singularity-screen.js";
import {
  SINGULARITY_BEATS,
  SINGULARITY_STORAGE_KEY,
  advanceSingularityBeat,
  cycleSingularitySpeed,
  describeSingularityStatus,
  evaluateSingularityView,
  jumpSingularityBeat,
  parseSingularityState,
  resetSingularityState,
  serializeSingularityState,
  stepSingularity,
  toggleSingularityPause,
  type SingularitySpeed,
  type SingularityState,
  type SingularityView,
} from "./singularity-sim.js";
import { buildSingularityTraffic } from "./singularity-traffic.js";

export interface SingularityHudSnapshot {
  readonly eraId: number;
  readonly eraName: string;
  readonly beatIndex: number;
  readonly totalBeats: number;
  readonly humanPrompt: string;
  readonly kardashev: string;
  readonly agentsLabel: string;
  readonly dismissedCount: number;
  readonly paused: boolean;
  readonly speed: SingularitySpeed;
  readonly completed: boolean;
  readonly wonderBanner: string | null;
  readonly statusLine: string;
}

export interface SingularityWorldAssembly {
  readonly group: THREE.Group;
  update(dtSec: number, elapsedSec: number, seascape: SeascapeState): boolean;
  rexScene(elapsedSec: number): EvaluatedScene;
  paintMacBook(ctx: CanvasRenderingContext2D, elapsedSec: number): void;
  paintPhone(ctx: CanvasRenderingContext2D, width: number, height: number): void;
  revisionKey(): string;
  phoneRevisionKey(): string;
  isAnimatingTransition(): boolean;
  hudSnapshot(): SingularityHudSnapshot;
  state(): SingularityState;
  togglePause(): SingularityHudSnapshot;
  cycleSpeed(): SingularityHudSnapshot;
  nextBeat(): SingularityHudSnapshot;
  reset(): SingularityHudSnapshot;
  jumpBeat(beatIndex: number, progress?: number): SingularityHudSnapshot;
  dispose(): void;
}

function readStoredState(): SingularityState {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return resetSingularityState();
    }
    return parseSingularityState(window.localStorage.getItem(SINGULARITY_STORAGE_KEY));
  } catch {
    return resetSingularityState();
  }
}

function writeStoredState(state: SingularityState): void {
  if (state.readOnlyFuture) return;
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(SINGULARITY_STORAGE_KEY, serializeSingularityState(state));
  } catch {
    // Storage quota or private browsing restriction — stay in memory.
  }
}

function toHudSnapshot(view: SingularityView): SingularityHudSnapshot {
  return {
    eraId: view.era.id,
    eraName: view.era.name,
    beatIndex: view.beat.index,
    totalBeats: SINGULARITY_BEATS.length,
    humanPrompt: view.beat.humanPrompt,
    kardashev: view.beat.telemetry.kardashev.toFixed(2),
    agentsLabel: view.beat.telemetry.agents,
    dismissedCount: view.state.dismissedCount,
    paused: view.state.paused,
    speed: view.state.speed,
    completed: view.state.completed,
    wonderBanner: view.wonderVisible ? (view.beat.wonderBanner ?? null) : null,
    statusLine: describeSingularityStatus(view),
  };
}

export function buildSingularityWorld(
  qualityTier: "high" | "low",
): SingularityWorldAssembly {
  const lightUniforms = createPropLightUniforms();
  const architecture = buildSingularityArchitecture(lightUniforms, qualityTier);
  const traffic = buildSingularityTraffic(lightUniforms, qualityTier);

  const group = new THREE.Group();
  group.name = "SingularityMetropolis";
  group.add(architecture.group);
  group.add(traffic.group);

  let currentState = readStoredState();
  let currentView = evaluateSingularityView(currentState);
  let lastSavedBeat = currentState.beatIndex;
  let lastSavedDismissed = currentState.dismissedCount;
  let lastSavedCompleted = currentState.completed;
  let hasUnsavedChanges = false;
  let dirty = true;

  const persistState = (): void => {
    writeStoredState(currentState);
    lastSavedBeat = currentState.beatIndex;
    lastSavedDismissed = currentState.dismissedCount;
    lastSavedCompleted = currentState.completed;
    hasUnsavedChanges = false;
  };

  const commitState = (next: SingularityState, persistImmediately: boolean): void => {
    currentState = next;
    currentView = evaluateSingularityView(currentState);
    dirty = true;
    if (persistImmediately) {
      persistState();
    } else {
      lastSavedBeat = currentState.beatIndex;
      lastSavedDismissed = currentState.dismissedCount;
      lastSavedCompleted = currentState.completed;
      hasUnsavedChanges = false;
    }
  };

  const onStorage = (event: StorageEvent): void => {
    if (event.key !== SINGULARITY_STORAGE_KEY) return;
    commitState(parseSingularityState(event.newValue), false);
  };

  const onVisibilityChange = (): void => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden" && hasUnsavedChanges) {
      persistState();
    }
  };

  const onPageHide = (): void => {
    if (hasUnsavedChanges) {
      persistState();
    }
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
    window.addEventListener("pagehide", onPageHide);
  }
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  let lastElapsedSec = 0;
  let lastNightFactor = 0;
  let barTick = 0;

  // Apply initial build weights so the very first frame after load reflects saved progress.
  architecture.update(0, currentView.buildWeights, 0);

  return {
    group,

    update(dtSec: number, elapsedSec: number, seascape: SeascapeState): boolean {
      lastElapsedSec = elapsedSec;
      lastNightFactor = seascape.nightFactor;
      const prevRev = currentView.revisionKey;
      const nextState = stepSingularity(currentState, dtSec);
      if (nextState !== currentState) {
        currentState = nextState;
        currentView = evaluateSingularityView(currentState);
        hasUnsavedChanges = true;
      }

      const milestoneChanged =
        currentState.beatIndex !== lastSavedBeat ||
        currentState.dismissedCount !== lastSavedDismissed ||
        currentState.completed !== lastSavedCompleted;
      if (milestoneChanged) {
        persistState();
      }

      updatePropLight(lightUniforms, elapsedSec, seascape);
      architecture.update(elapsedSec, currentView.buildWeights, seascape.nightFactor);
      traffic.update(elapsedSec, currentView.buildWeights, seascape.nightFactor);

      // Tick ~3 Hz while unpaused so live-draining subscription quota bars stay smooth;
      // freeze while paused so paused mode performs 0 texture uploads/sec.
      let barTicked = false;
      if (!currentState.paused) {
        const nextBarTick = Math.floor(elapsedSec * 3);
        if (nextBarTick !== barTick) {
          barTick = nextBarTick;
          barTicked = true;
        }
      }

      const changed = dirty || barTicked || currentView.revisionKey !== prevRev;
      dirty = false;
      return changed;
    },

    rexScene(elapsedSec: number): EvaluatedScene {
      return buildSingularityRexScene(currentView, elapsedSec);
    },

    paintMacBook(ctx: CanvasRenderingContext2D, elapsedSec: number): void {
      paintMacBookSingularityOverlay(ctx, currentView, elapsedSec);
    },

    paintPhone(ctx: CanvasRenderingContext2D, width: number, height: number): void {
      paintPhoneSingularityOverlay(ctx, currentView, width, height);
    },

    revisionKey(): string {
      return `${currentView.revisionKey}:b${barTick}`;
    },

    phoneRevisionKey(): string {
      return `${currentView.beatIndex}:${currentView.state.dismissedCount}:${
        currentView.beat.notification?.device === "iphone"
          ? `${currentView.notificationPhase}:${Math.round(currentView.notificationSlide * 24)}:${currentView.dismissHighlight ? 1 : 0}`
          : "idle"
      }`;
    },

    isAnimatingTransition(): boolean {
      if (currentState.paused) return false;
      const p = currentView.beatProgress;
      return p < 0.36 || (p >= 0.38 && p <= 0.47) || (p >= 0.68 && p <= 0.85);
    },

    hudSnapshot(): SingularityHudSnapshot {
      return toHudSnapshot(currentView);
    },

    state(): SingularityState {
      return currentState;
    },

    togglePause(): SingularityHudSnapshot {
      commitState(toggleSingularityPause(currentState), true);
      return toHudSnapshot(currentView);
    },

    cycleSpeed(): SingularityHudSnapshot {
      commitState(cycleSingularitySpeed(currentState), true);
      return toHudSnapshot(currentView);
    },

    nextBeat(): SingularityHudSnapshot {
      commitState(advanceSingularityBeat(currentState), true);
      architecture.update(lastElapsedSec, currentView.buildWeights, lastNightFactor);
      return toHudSnapshot(currentView);
    },

    reset(): SingularityHudSnapshot {
      commitState(resetSingularityState(), true);
      architecture.update(lastElapsedSec, currentView.buildWeights, lastNightFactor);
      return toHudSnapshot(currentView);
    },

    jumpBeat(beatIndex: number, progress = 0.85): SingularityHudSnapshot {
      commitState(jumpSingularityBeat(currentState, beatIndex, progress), true);
      architecture.update(lastElapsedSec, currentView.buildWeights, lastNightFactor);
      return toHudSnapshot(currentView);
    },

    dispose(): void {
      if (typeof window !== "undefined") {
        window.removeEventListener("storage", onStorage);
        window.removeEventListener("pagehide", onPageHide);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange);
      }
      architecture.dispose();
      traffic.dispose();
    },
  };
}
