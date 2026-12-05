/**
 * Everything that lives in the seascape beyond the birds: the sailboat, the
 * islander and their home, and the sea life that passes through.
 */
import * as THREE from "three";
import type { HabitatGrowth } from "./habitat.js";
import { buildIslander } from "./islander.js";
import { buildSailboat } from "./sailboat.js";
import { buildSeaLife } from "./sea-life.js";
import type { SeascapeState } from "./seascape-sim.js";

export interface IslandLifeAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number, seascape: SeascapeState) => void;
  /** Shows what has accumulated on the island for this visitor. */
  readonly setGrowth: (growth: HabitatGrowth) => void;
  readonly dispose: () => void;
}

export function buildIslandLife(qualityTier: "low" | "high" = "high"): IslandLifeAssembly {
  const group = new THREE.Group();
  group.name = "IslandLife";
  const sailboat = buildSailboat(qualityTier);
  const islander = buildIslander();
  const seaLife = buildSeaLife(qualityTier);
  const parts = [sailboat, islander, seaLife];
  for (const part of parts) group.add(part.group);
  return {
    group,
    update: (elapsedSec, seascape) => {
      for (const part of parts) part.update(elapsedSec, seascape);
    },
    setGrowth: (growth) => {
      islander.setGrowth(growth);
      sailboat.setPennant(growth.pennant);
    },
    dispose: () => {
      for (const part of parts) part.dispose();
    },
  };
}
