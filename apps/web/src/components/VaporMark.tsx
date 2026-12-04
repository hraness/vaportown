import { useId, useMemo } from "react";
import {
  CANONICAL_VAPOR_ICON_PARAMS,
  renderVaporIcon,
  type VaporIconParams,
} from "../lib/vapor-icon";

const CANONICAL_CENTER_PLUME_D =
  renderVaporIcon(CANONICAL_VAPOR_ICON_PARAMS, "vapor-plume").wisps[0]?.d ?? "";

/**
 * Single Fresnel Clothoid plume extracted from the canonical 3-wisp mark.
 * Sized with a narrow typographic viewBox so it reads cleanly inline beside text/eyebrows.
 */
export function VaporPlume({
  size = 14,
  className,
}: {
  readonly size?: number;
  readonly className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="24 4 52 92"
      width={Math.round(size * 0.62)}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className ? `vapor-plume ${className}` : "vapor-plume"}
    >
      <path d={CANONICAL_CENTER_PLUME_D} fill="currentColor" />
    </svg>
  );
}

export function VaporIconMark({
  params,
  size,
  className,
}: {
  readonly params: VaporIconParams;
  readonly size: number;
  readonly className?: string;
}) {
  const reactId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const rendered = useMemo(
    () => renderVaporIcon(params, `v${reactId}`),
    [params, reactId],
  );
  const strokeW = rendered.cutoutWidth * 2;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      width={size}
      height={size}
      fill="none"
      role="img"
      aria-label={`Vapor harmonic calligraphy mark ${params.style} seed ${params.seed}`}
      className={className}
    >
      {rendered.cutoutWidth > 0.05 && (
        <defs>
          {rendered.wisps.map((wisp, idx) =>
            wisp.cuts.map((cut, cutIdx) =>
              cut.yMin !== undefined && cut.yMax !== undefined ? (
                <clipPath
                  key={`c-${idx}-${cutIdx}`}
                  id={`v${reactId}-c${idx}-${cutIdx}`}
                >
                  <rect
                    x={-10}
                    y={cut.yMin}
                    width={120}
                    height={cut.yMax - cut.yMin}
                  />
                </clipPath>
              ) : null,
            ),
          )}
          {rendered.wisps.map((wisp, idx) => {
            if (wisp.cuts.length === 0) return null;
            return (
              <mask
                key={`m-${idx}`}
                id={`v${reactId}-m${idx}`}
                maskUnits="userSpaceOnUse"
              >
                <rect x={-10} y={-10} width={120} height={120} fill="white" />
                {wisp.cuts.map((cut, cutIdx) => {
                  const cutter = rendered.wisps[cut.cutterIndex];
                  if (!cutter?.d) return null;
                  const pathEl = (
                    <path
                      d={cutter.d}
                      fill="black"
                      stroke="black"
                      strokeWidth={strokeW}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  );
                  if (cut.yMin !== undefined && cut.yMax !== undefined) {
                    return (
                      <g
                        key={cutIdx}
                        clipPath={`url(#v${reactId}-c${idx}-${cutIdx})`}
                      >
                        {pathEl}
                      </g>
                    );
                  }
                  return <g key={cutIdx}>{pathEl}</g>;
                })}
              </mask>
            );
          })}
        </defs>
      )}
      {rendered.wisps.map((wisp, idx) => {
        if (!wisp.d) return null;
        const hasMask = rendered.cutoutWidth > 0.05 && wisp.cuts.length > 0;
        return (
          <path
            key={wisp.id}
            d={wisp.d}
            fill="currentColor"
            mask={hasMask ? `url(#v${reactId}-m${idx})` : undefined}
          />
        );
      })}
    </svg>
  );
}
