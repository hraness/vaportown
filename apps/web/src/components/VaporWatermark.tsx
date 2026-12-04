import {
  CANONICAL_VAPOR_ICON_PARAMS,
  type VaporIconParams,
} from "../lib/vapor-icon";
import { VaporIconMark } from "./VaporIconLab";

export type WatermarkVariant =
  | "footer"
  | "hero"
  | "architecture"
  | "faq"
  | "docs";

interface WatermarkSpec {
  readonly size: number;
  readonly params: VaporIconParams;
}

/**
 * Each panel gets a bespoke harmonic variation of the canonical Euler Spiral
 * (same Fresnel Clothoid family, subtle differences in flow, spread, and weight)
 * cropped cleanly against the panel edge at calibrated low-ink opacity.
 */
const WATERMARK_SPECS: Record<WatermarkVariant, WatermarkSpec> = {
  footer: {
    size: 380,
    params: {
      ...CANONICAL_VAPOR_ICON_PARAMS,
      seed: 13,
      flow: 1.08,
      spread: 1.06,
      thickness: 4.5,
      cutout: 3.2,
    },
  },
  hero: {
    size: 460,
    params: {
      ...CANONICAL_VAPOR_ICON_PARAMS,
      seed: 7,
      flow: 0.92,
      spread: 1.14,
      thickness: 4.1,
      cutout: 3.4,
    },
  },
  architecture: {
    size: 350,
    params: {
      ...CANONICAL_VAPOR_ICON_PARAMS,
      seed: 29,
      flow: 1.16,
      spread: 0.96,
      thickness: 4.8,
      cutout: 3.0,
    },
  },
  faq: {
    size: 300,
    params: {
      ...CANONICAL_VAPOR_ICON_PARAMS,
      seed: 19,
      flow: 0.96,
      spread: 1.04,
      thickness: 4.6,
      cutout: 3.0,
    },
  },
  docs: {
    size: 270,
    params: {
      ...CANONICAL_VAPOR_ICON_PARAMS,
      seed: 11,
      flow: 1.02,
      spread: 1.0,
      thickness: 4.4,
      cutout: 3.1,
    },
  },
};

export function VaporWatermark({
  variant,
}: {
  readonly variant: WatermarkVariant;
}) {
  const spec = WATERMARK_SPECS[variant];
  return (
    <div
      className={`vapor-watermark vapor-watermark-${variant}`}
      aria-hidden="true"
    >
      <VaporIconMark params={spec.params} size={spec.size} />
    </div>
  );
}
