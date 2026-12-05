/**
 * What is going on in Vapor Town at a moment, and how to say it in a line.
 * No rendering in here, so the page can use it before the town has loaded.
 */

export interface VillageReport {
  readonly villagers: number;
  /** People out of doors and ashore. */
  readonly outdoors: number;
  readonly boatsOut: number;
  readonly lampsLit: number;
  readonly windowsLit: number;
  readonly marketDay: boolean;
  readonly festival: boolean;
  /** Where the middle of town is, for a closer look. */
  readonly centre: readonly [number, number, number];
}

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** One line for the caption under the closer view of the town. */
export function describeTown(report: VillageReport): string {
  if (report.villagers === 0) return "Vapor Town";
  const parts: string[] = [];
  if (report.festival) parts.push("Full-moon festival");
  else if (report.marketDay && report.outdoors > 6) parts.push("Market day");
  if (report.outdoors === 0 && report.boatsOut === 0) {
    parts.push(report.windowsLit > 0 ? "Everyone is indoors" : "The town is asleep");
  } else if (report.outdoors > 0) {
    parts.push(`${count(report.outdoors, "person", "people")} out and about`);
  }
  if (report.boatsOut > 0) parts.push(`${count(report.boatsOut, "boat", "boats")} at sea`);
  if (report.lampsLit > 0) parts.push(`${count(report.lampsLit, "lamp", "lamps")} lit`);
  return `Vapor Town · ${parts.join(" · ")}`;
}
