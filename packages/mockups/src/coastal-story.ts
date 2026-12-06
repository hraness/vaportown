import type { MockNotification } from "@vaportown/phonemock";

export const COASTAL_PROMPT =
  "Open the staging dashboard in my work profile, hand it over if sign-in is needed, then run the smoke checks and tell me if the site is ready to ship.";

export const COASTAL_STEPS = [
  { id: "dispatch", label: "Dispatch", start: 0, sample: 5050, caption: "Send a task from the Vapor menu bar. Rex opens the agent in its own pane." },
  { id: "handoff", label: "Sign in", start: 7000, sample: 7800, caption: "Vapor Browser pauses at sign-in. Vapor shows the waiting task on your Mac and paired iPhone." },
  { id: "resume", label: "Resume", start: 12600, sample: 13600, caption: "Return the browser to the agent. The iPhone companion shows the run back in progress." },
  { id: "done", label: "Review", start: 17300, sample: 18100, caption: "All four checks pass in Rex. Vapor shows the finished task on your Mac and paired iPhone." },
] as const;

export const COASTAL_DURATION = 22400;

export type CoastalStep = (typeof COASTAL_STEPS)[number];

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
