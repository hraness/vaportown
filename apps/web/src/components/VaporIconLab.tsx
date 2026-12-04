import { useToast } from "@vaportown/ui";
import { useId, useMemo, useState } from "react";
import {
  CANONICAL_VAPOR_ICON_PARAMS,
  CURATED_VAPOR_PRESETS,
  renderVaporIcon,
  type MathIncenseStyle,
  type VaporIconParams,
} from "../lib/vapor-icon";
import { AnchorHeading } from "./AnchorHeading";

const STYLE_OPTIONS: readonly {
  readonly id: MathIncenseStyle;
  readonly label: string;
  readonly chinese: string;
}[] = [
  { id: "vesica-stream", label: "Vesica Stream", chinese: "流韵" },
  { id: "taiji-trio", label: "Taiji Trio", chinese: "太极三韵" },
  { id: "euler-ribbon", label: "Euler Spiral", chinese: "欧拉烟" },
  { id: "golden-plume", label: "Golden Plume", chinese: "黄金焰" },
  { id: "cardioid-seal", label: "Circular Seal", chinese: "云印" },
  { id: "torus-braid", label: "Harmonic Helix", chinese: "双螺旋" },
];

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

export function VaporIconLab() {
  const toast = useToast();
  const initialPreset = CURATED_VAPOR_PRESETS[0]!;

  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(
    initialPreset.id,
  );
  const [params, setParams] = useState<VaporIconParams>(initialPreset.params);
  const [batchOffset, setBatchOffset] = useState<number>(1);
  const [showGrid, setShowGrid] = useState<boolean>(false);

  const rendered = useMemo(() => renderVaporIcon(params), [params]);

  const batchVariations = useMemo(() => {
    // When organic === 0, vary flow & spread harmonically so the 6-tile strip always explores real variations
    const items: { readonly label: string; readonly next: VaporIconParams }[] = [];
    const flowOffsets = [-0.22, -0.1, 0.1, 0.22, -0.15, 0.16];
    const spreadOffsets = [-0.1, 0.08, -0.08, 0.12, 0.14, -0.12];
    for (let i = 0; i < 6; i++) {
      const seed = ((params.seed + batchOffset * 7 + i * 17) % 997) + 1;
      const nextFlow = Math.max(
        0.5,
        Math.min(1.45, Number((params.flow + flowOffsets[i]!).toFixed(2))),
      );
      const nextSpread = Math.max(
        0.7,
        Math.min(1.35, Number((params.spread + spreadOffsets[i]!).toFixed(2))),
      );
      items.push({
        label:
          params.organic > 0.01
            ? `#${seed}`
            : `f${nextFlow.toFixed(2)} · s${nextSpread.toFixed(2)}`,
        next: {
          ...params,
          seed,
          flow: params.organic > 0.01 ? params.flow : nextFlow,
          spread: params.organic > 0.01 ? params.spread : nextSpread,
        },
      });
    }
    return items;
  }, [params, batchOffset]);

  function updateParam<K extends keyof VaporIconParams>(
    key: K,
    value: VaporIconParams[K],
  ) {
    setSelectedPresetId(null);
    setParams((prev) => ({ ...prev, [key]: value }));
  }

  async function copySvg() {
    try {
      await navigator.clipboard.writeText(rendered.svg);
      toast.push({
        title: "Copied pure 1-color SVG",
        description: `${params.style} · flow ${params.flow.toFixed(2)}`,
        tone: "ok",
      });
    } catch {
      toast.push({
        title: "Clipboard unavailable",
        description: "Use Download .svg to save the vector file.",
        tone: "warn",
      });
    }
  }

  async function copyParamsJson() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(params, null, 2));
      toast.push({
        title: "Copied parameters JSON",
        description: "Paste back in chat to refine this direction.",
        tone: "ok",
      });
    } catch {
      toast.push({
        title: "Clipboard unavailable",
        tone: "warn",
      });
    }
  }

  function downloadSvg() {
    const blob = new Blob([rendered.svg], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vapor-${params.style}-s${params.seed}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.push({
      title: "Downloaded SVG",
      description: `vapor-${params.style}-s${params.seed}.svg`,
      tone: "ok",
    });
  }

  return (
    <section className="panel t-dark" id="incense">
      <div className="panel-inner">
        <div className="eyebrow-quiet">
          Harmonic Calligraphy · 篆烟 · Mathematically Balanced 3-Wisp Mark
        </div>
        <div className="section-head">
          <AnchorHeading id="incense-studies" as="h1" className="section-title">
            Unison flow with exact mathematical balance.
          </AnchorHeading>
          <p className="section-lead">
            Six pure-SVG monochrome constructions using C₂ rotational symmetry,
            Fresnel Euler spirals, Vesica Piscis, golden-ratio flame envelopes,
            and 120° harmonic helices—optically centered so all three unison
            wisps sit together in poise.
          </p>
        </div>

        <div
          className="icon-lab-grid icon-lab-grid-3"
          role="list"
          aria-label="Harmonic calligraphy studies"
        >
          {CURATED_VAPOR_PRESETS.map((preset) => {
            const isSelected = selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                className="icon-preset-card"
                data-selected={isSelected ? "true" : "false"}
                onClick={() => {
                  setSelectedPresetId(preset.id);
                  setParams(preset.params);
                }}
              >
                <div className="icon-preset-stage">
                  <div className="icon-swatch-dark">
                    <VaporIconMark params={preset.params} size={86} />
                  </div>
                  <div className="icon-swatch-light" aria-hidden="true">
                    <VaporIconMark params={preset.params} size={46} />
                  </div>
                </div>

                <div className="icon-preset-meta">
                  <div className="icon-preset-title-row">
                    <span className="icon-preset-label">{preset.label}</span>
                    <span className="icon-preset-zh">{preset.chinese}</span>
                  </div>
                  <div className="eyebrow-quiet" style={{ margin: "2px 0 4px", fontSize: 10 }}>
                    {preset.mathBasis}
                  </div>
                  <p className="icon-preset-note">{preset.note}</p>
                </div>

                <div className="icon-preset-scales" aria-hidden="true">
                  <span className="icon-scale-chip">
                    <VaporIconMark params={preset.params} size={16} />
                    <span>16px</span>
                  </span>
                  <span className="icon-scale-chip">
                    <VaporIconMark params={preset.params} size={24} />
                    <span>24px</span>
                  </span>
                  <span className="icon-scale-chip">
                    <VaporIconMark params={preset.params} size={34} />
                    <span>34px</span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="icon-workbench" id="workbench">
          <div className="icon-workbench-preview">
            <div className="icon-workbench-head">
              <div>
                <AnchorHeading
                  id="workbench-title"
                  as="h2"
                  className="icon-workbench-heading"
                >
                  Live Workbench
                </AnchorHeading>
                <div className="icon-workbench-id">
                  <code>{params.style}</code> · flow{" "}
                  <code>{params.flow.toFixed(2)}</code> · cutout{" "}
                  <code>{params.cutout.toFixed(1)}</code> ·{" "}
                  <code>
                    {params.organic <= 0.005
                      ? "exact symmetry"
                      : `${Math.round(params.organic * 100)}% organic`}
                  </code>
                </div>
              </div>
              <button
                type="button"
                className="btn"
                onClick={() => setShowGrid((g) => !g)}
              >
                {showGrid ? "Hide Grid" : "Axis Grid"}
              </button>
            </div>

            <div className="icon-stage-pair">
              <div
                className="icon-stage-box icon-stage-dark"
                data-grid={showGrid ? "true" : "false"}
              >
                <VaporIconMark params={params} size={168} />
                <span className="icon-stage-caption">Dark · 1 color</span>
              </div>
              <div
                className="icon-stage-box icon-stage-light"
                data-grid={showGrid ? "true" : "false"}
              >
                <VaporIconMark params={params} size={168} />
                <span className="icon-stage-caption">Paper · 1 color</span>
              </div>
            </div>

            <div className="icon-lockup-bar">
              <div className="icon-lockup-item">
                <span className="icon-favicon-tile">
                  <VaporIconMark params={params} size={16} />
                </span>
                <span>16px</span>
              </div>
              <div className="icon-lockup-item">
                <VaporIconMark params={params} size={24} />
                <span>24px</span>
              </div>
              <div className="icon-lockup-item icon-wordmark-lockup">
                <VaporIconMark params={params} size={26} />
                <strong>vapor</strong>
              </div>
              <div className="icon-lockup-item">
                <VaporPlume size={14} className="vapor-plume-accent" />
                <span>Plume fleuron</span>
              </div>
              <div className="icon-lockup-item">
                <span className="icon-app-tile">
                  <VaporIconMark params={params} size={36} />
                </span>
                <span>App</span>
              </div>
            </div>

            <div className="cta-row">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  void copySvg();
                }}
              >
                Copy SVG
              </button>
              <button type="button" className="btn" onClick={downloadSvg}>
                Download .svg
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  void copyParamsJson();
                }}
              >
                Copy Params JSON
              </button>
            </div>
          </div>

          <div className="icon-workbench-controls">
            <div className="icon-control-group">
              <div className="icon-control-label">Mathematical Form</div>
              <div className="icon-archetype-pills">
                {STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="icon-pill"
                    data-active={params.style === opt.id ? "true" : "false"}
                    onClick={() => updateParam("style", opt.id)}
                  >
                    <span>{opt.label}</span>
                    <span className="icon-pill-zh">{opt.chinese}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="icon-sliders">
              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>S-curve flow amplitude</span>
                  <code>{params.flow.toFixed(2)}</code>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={1.45}
                  step={0.02}
                  value={params.flow}
                  onChange={(e) =>
                    updateParam("flow", Number.parseFloat(e.target.value))
                  }
                />
              </label>

              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>Cutout gap (negative space)</span>
                  <code>{params.cutout.toFixed(1)}</code>
                </span>
                <input
                  type="range"
                  min={0}
                  max={6.0}
                  step={0.1}
                  value={params.cutout}
                  onChange={(e) =>
                    updateParam("cutout", Number.parseFloat(e.target.value))
                  }
                />
              </label>

              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>Brush weight</span>
                  <code>{params.thickness.toFixed(1)}</code>
                </span>
                <input
                  type="range"
                  min={3.0}
                  max={7.5}
                  step={0.1}
                  value={params.thickness}
                  onChange={(e) =>
                    updateParam("thickness", Number.parseFloat(e.target.value))
                  }
                />
              </label>

              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>Envelope width</span>
                  <code>{params.spread.toFixed(2)}</code>
                </span>
                <input
                  type="range"
                  min={0.7}
                  max={1.35}
                  step={0.02}
                  value={params.spread}
                  onChange={(e) =>
                    updateParam("spread", Number.parseFloat(e.target.value))
                  }
                />
              </label>

              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>Tip taper sharpness</span>
                  <code>{params.taper.toFixed(2)}</code>
                </span>
                <input
                  type="range"
                  min={0.8}
                  max={1.7}
                  step={0.04}
                  value={params.taper}
                  onChange={(e) =>
                    updateParam("taper", Number.parseFloat(e.target.value))
                  }
                />
              </label>

              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>Exact symmetry ↔ Organic drift</span>
                  <code>
                    {params.organic <= 0.005
                      ? "Exact"
                      : `${Math.round(params.organic * 100)}%`}
                  </code>
                </span>
                <input
                  type="range"
                  min={0}
                  max={0.35}
                  step={0.01}
                  value={params.organic}
                  onChange={(e) =>
                    updateParam("organic", Number.parseFloat(e.target.value))
                  }
                />
              </label>
            </div>
          </div>
        </div>

        <div className="icon-batch-wrap" id="variations">
          <div className="icon-batch-head">
            <span className="eyebrow-quiet" style={{ margin: 0 }}>
              Harmonic Variations · {params.style}
            </span>
            <button
              type="button"
              className="btn"
              onClick={() => setBatchOffset((n) => n + 1)}
            >
              Shift 6 variations
            </button>
          </div>
          <div className="icon-batch-grid icon-batch-grid-6">
            {batchVariations.map((item, idx) => (
              <button
                key={`${item.label}-${idx}`}
                type="button"
                className="icon-batch-tile"
                onClick={() => {
                  setSelectedPresetId(null);
                  setParams(item.next);
                }}
                title={`Load ${item.label}`}
              >
                <VaporIconMark params={item.next} size={64} />
                <code>{item.label}</code>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
