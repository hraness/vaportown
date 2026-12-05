/**
 * Everything that lives in the seascape beyond the birds: the sailboat, the
 * islander and their home, Vapor Town and its people, and the sea life that
 * passes through.
 */
import * as THREE from "three";
import type { HabitatGrowth } from "./habitat.js";
import { buildIslander } from "./islander.js";
import { buildSailboat } from "./sailboat.js";
import { buildSeaLife } from "./sea-life.js";
import type { SeascapeState } from "./seascape-sim.js";
import type { VillageReport } from "./village-report.js";
import { buildVillage } from "./village.js";

export interface IslandLifeAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number, seascape: SeascapeState) => void;
  /** Shows what has accumulated on the island for this visitor. */
  readonly setGrowth: (growth: HabitatGrowth) => void;
  /** Gives the town the sky at any moment, so its people can plan around the weather. */
  readonly setForecast: (stateAt: (worldMs: number) => SeascapeState) => void;
  /** The sky or sea was set by hand. */
  readonly weatherChanged: () => void;
  /** What is going on in town right now. */
  readonly townReport: () => VillageReport;
  readonly dispose: () => void;
}

export function buildIslandLife(qualityTier: "low" | "high" = "high"): IslandLifeAssembly {
  const group = new THREE.Group();
  group.name = "IslandLife";
  const sailboat = buildSailboat(qualityTier);
  const islander = buildIslander();
  const seaLife = buildSeaLife(qualityTier);
  const village = buildVillage(qualityTier);
  const parts = [sailboat, islander, seaLife, village];
  for (const part of parts) group.add(part.group);
  return {
    group,
    update: (elapsedSec, seascape) => {
      for (const part of parts) part.update(elapsedSec, seascape);
    },
    setGrowth: (growth) => {
      islander.setGrowth(growth);
      sailboat.setPennant(growth.pennant);
      village.setGrowth(growth);
    },
    setForecast: village.setForecast,
    weatherChanged: village.weatherChanged,
    townReport: village.report,
    dispose: () => {
      for (const part of parts) part.dispose();
    },
  };
}
