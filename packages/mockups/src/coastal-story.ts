import type { MockNotification } from "@vaportown/phonemock";

export const COASTAL_PROMPT =
  "Open Fernhill in my work profile. Ask me to sign in, then help me record how to find the latest staging checks and tell me if the site is ready to ship.";

export const COASTAL_STEPS = [
  { id: "dispatch", label: "Dispatch", start: 0, sample: 5450, caption: "Send the staging check from the Vapor menu bar. Rex opens the task in its own pane.", phone: "iPhone home screen with the Vapor app" },
  { id: "handoff", label: "Sign in", start: 7000, sample: 7800, caption: "Fernhill needs a sign-in. Vapor Browser hands you the work profile and your paired iPhone shows the waiting task.", phone: "iPhone notification asking you to sign in on the Mac" },
  { id: "verify", label: "Verify", start: 11000, sample: 12900, caption: "Enter the authenticator code in the browser on your Mac. The task stays open on iPhone while the agent waits.", phone: "Authenticator code on iPhone while Vapor sign-in is waiting" },
  { id: "resume", label: "Resume", start: 15400, sample: 16300, caption: "Return the signed-in window to the agent. Fernhill opens to deployments and the task resumes on iPhone.", phone: "Vapor for iPhone showing the staging smoke checks in progress" },
  { id: "teach", label: "Teach", start: 19400, sample: 22600, caption: "Teach the agent where to find the checks. Choose Staging, open deployment #184, then return the demonstration to the agent.", phone: "Vapor for iPhone showing the running staging task details" },
  { id: "done", label: "Review", start: 25200, sample: 26100, caption: "Deployment #184 passed all four checks. Read the result in Rex or open the finished task on your iPhone.", phone: "Vapor for iPhone showing the staging smoke checks finished" },
] as const;

export const COASTAL_DURATION = 30800;

export type CoastalStep = (typeof COASTAL_STEPS)[number];

/**
 * Ordered [startMs, endMs] intervals where either the Mac or iPhone has active
 * motion (popover unfold/close, typing, window appear/close, notification slide,
 * iOS app-launch morph, iOS Authenticator home-bar swipe/countdown/copy, OTP
 * per-digit entry, 60fps cursor arcs, click ripples, or sheet transitions).
 * Outside these windows, both devices rest in static reading holds (0% CPU).
 */
export const COASTAL_ACTIVE_WINDOWS: readonly (readonly [startMs: number, endMs: number])[] = [
  [0, 5950],
  [6820, 7720],
  [9100, 14650],
  [15400, 16350],
  [19400, 24700],
  [25020, 25600],
  [30500, COASTAL_DURATION],
];

export function coastalStepAt(timeMs: number): CoastalStep {
  return COASTAL_STEPS.findLast((step) => timeMs >= step.start) ?? COASTAL_STEPS[0];
}

export function coastalNotification(step: CoastalStep): MockNotification | undefined {
  if (step.id === "handoff") {
    return { app: "Vapor", title: "Task waiting for input", body: "Staging smoke checks · sign in on your Mac." };
  }
  if (step.id === "done") {
    return { app: "Vapor", title: "Task finished", body: "Staging smoke checks · completed." };
  }
}

export function isCoastalAnimatingAt(rawTimeMs: number): boolean {
  const t = Number.isFinite(rawTimeMs)
    ? ((rawTimeMs % COASTAL_DURATION) + COASTAL_DURATION) % COASTAL_DURATION
    : 0;
  for (const [start, end] of COASTAL_ACTIVE_WINDOWS) {
    if (t >= start && t < end) return true;
  }
  return false;
}

/**
 * Returns `0` when `timeMs` is inside (or within 16ms of entering) an active
 * animation window so the caller schedules via `requestAnimationFrame` at
 * native 60–120fps. During settled reading holds, returns the exact millisecond
 * delay `> 16` until the next active animation window begins.
 */
export function nextCoastalWakeDelayMs(rawTimeMs: number): number {
  const t = Number.isFinite(rawTimeMs)
    ? ((rawTimeMs % COASTAL_DURATION) + COASTAL_DURATION) % COASTAL_DURATION
    : 0;
  for (const [start, end] of COASTAL_ACTIVE_WINDOWS) {
    if (t < start) {
      const delay = start - t;
      return delay <= 16 ? 0 : delay;
    }
    if (t < end) {
      return 0;
    }
  }
  const wrapDelay = COASTAL_DURATION - t;
  return wrapDelay <= 16 ? 0 : wrapDelay;
}
