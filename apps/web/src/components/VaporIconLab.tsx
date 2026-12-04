import { useToast } from "@vaportown/ui";
import { useId, useMemo, useState } from "react";
import {
  CURATED_VAPOR_PRESETS,
  renderVaporIcon,
  type CradleStyle,
  type VaporIconParams,
} from "../lib/vapor-icon";
import { AnchorHeading } from "./AnchorHeading";

const STYLE_OPTIONS: readonly {
  readonly id: CradleStyle;
  readonly label: string;
  readonly chinese: string;
}[] = [
  { id: "cradle-mirror", label: "Classic Cradle", chinese: "双抱" },
  { id: "cradle-unison", label: "Unison Flow", chinese: "三韵" },
  { id: "cradle-chalice", label: "Chalice Cradle", chinese: "玉壶" },
  { id: "cradle-nested", label: "Nested Trio", chinese: "叠烟" },
  { id: "cradle-soar", label: "Ascending Trio", chinese: "扶摇" },
  { id: "cradle-emblem", label: "Seal Cradle", chinese: "印烟" },
];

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
      aria-label={`Vapor calligraphy cradle mark ${params.style} seed ${params.seed}`}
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

  const batchSeeds = useMemo(() => {
    const seeds: number[] = [];
    for (let i = 0; i < 6; i++) {
      seeds.push(((params.seed + batchOffset * 7 + i * 17) % 997) + 1);
    }
    return seeds;
  }, [params.seed, batchOffset]);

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
        description: `${params.style} · seed #${params.seed}`,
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
    a.download = `vapor-cradle-${params.style}-s${params.seed}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.push({
      title: "Downloaded SVG",
      description: `vapor-cradle-${params.style}-s${params.seed}.svg`,
      tone: "ok",
    });
  }

  return (
    <section className="panel t-dark" id="incense">
      <div className="panel-inner">
        <div className="eyebrow-quiet">
          Calligraphy Cradle · 篆烟 · Unified 3-Wisp Mark
        </div>
        <div className="section-head">
          <AnchorHeading id="incense-studies" as="h1" className="section-title">
            Unified 3-wisp calligraphy cradle.
          </AnchorHeading>
          <p className="section-lead">
            All three wisps share the exact same C∞-smooth calligraphic S-curve
            and Beta-tapered brush silhouette—varied only in scale, position,
            and subtle organic drift, with crisp 1-color knockout bridges.
          </p>
        </div>

        <div
          className="icon-lab-grid icon-lab-grid-3"
          role="list"
          aria-label="Unified 3-wisp cradle studies"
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
                  <code>{params.style}</code> · flank{" "}
                  <code>{Math.round(params.flankScale * 100)}%</code> · cutout{" "}
                  <code>{params.cutout.toFixed(1)}</code> · organic{" "}
                  <code>{Math.round(params.organic * 100)}%</code>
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
              <div className="icon-control-label">Cradle Arrangement</div>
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
                  <span>Flank size (vs center)</span>
                  <code>{Math.round(params.flankScale * 100)}%</code>
                </span>
                <input
                  type="range"
                  min={0.55}
                  max={0.95}
                  step={0.01}
                  value={params.flankScale}
                  onChange={(e) =>
                    updateParam("flankScale", Number.parseFloat(e.target.value))
                  }
                />
              </label>

              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>Cutout gap (knockout bridge)</span>
                  <code>{params.cutout.toFixed(1)}</code>
                </span>
                <input
                  type="range"
                  min={0}
                  max={6.5}
                  step={0.1}
                  value={params.cutout}
                  onChange={(e) =>
                    updateParam("cutout", Number.parseFloat(e.target.value))
                  }
                />
              </label>

              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>S-curve sweep</span>
                  <code>{params.sweep.toFixed(2)}</code>
                </span>
                <input
                  type="range"
                  min={0.55}
                  max={1.5}
                  step={0.02}
                  value={params.sweep}
                  onChange={(e) =>
                    updateParam("sweep", Number.parseFloat(e.target.value))
                  }
                />
              </label>

              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>Cradle spread</span>
                  <code>{params.spread.toFixed(2)}</code>
                </span>
                <input
                  type="range"
                  min={0.65}
                  max={1.45}
                  step={0.02}
                  value={params.spread}
                  onChange={(e) =>
                    updateParam("spread", Number.parseFloat(e.target.value))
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
                  <span>Symmetry ↔ Organic drift</span>
                  <code>
                    {params.organic <= 0.01
                      ? "Pure mirror"
                      : `${Math.round(params.organic * 100)}%`}
                  </code>
                </span>
                <input
                  type="range"
                  min={0}
                  max={0.45}
                  step={0.01}
                  value={params.organic}
                  onChange={(e) =>
                    updateParam("organic", Number.parseFloat(e.target.value))
                  }
                />
              </label>

              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>Tip taper</span>
                  <code>{params.taper.toFixed(2)}</code>
                </span>
                <input
                  type="range"
                  min={0.75}
                  max={1.75}
                  step={0.05}
                  value={params.taper}
                  onChange={(e) =>
                    updateParam("taper", Number.parseFloat(e.target.value))
                  }
                />
              </label>
            </div>

            <div className="icon-control-group">
              <div className="icon-control-row">
                <label className="icon-control-label" htmlFor="icon-seed-input">
                  Organic Seed
                </label>
                <div className="icon-seed-actions">
                  <button
                    type="button"
                    className="icon-mini-btn"
                    onClick={() =>
                      updateParam("seed", Math.max(1, params.seed - 1))
                    }
                    aria-label="Previous seed"
                  >
                    −
                  </button>
                  <input
                    id="icon-seed-input"
                    type="number"
                    min={1}
                    max={9999}
                    value={params.seed}
                    onChange={(e) => {
                      const val = Number.parseInt(e.target.value, 10);
                      if (Number.isFinite(val) && val >= 1) {
                        updateParam("seed", val);
                      }
                    }}
                    className="icon-seed-input"
                  />
                  <button
                    type="button"
                    className="icon-mini-btn"
                    onClick={() => updateParam("seed", params.seed + 1)}
                    aria-label="Next seed"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    className="icon-mini-btn"
                    onClick={() =>
                      updateParam("seed", Math.floor(Math.random() * 999) + 1)
                    }
                  >
                    Roll
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="icon-batch-wrap" id="variations">
          <div className="icon-batch-head">
            <span className="eyebrow-quiet" style={{ margin: 0 }}>
              Seed Variations · {params.style}
            </span>
            <button
              type="button"
              className="btn"
              onClick={() => setBatchOffset((n) => n + 1)}
            >
              Roll 6 more
            </button>
          </div>
          <div className="icon-batch-grid icon-batch-grid-6">
            {batchSeeds.map((seed) => {
              const variantParams: VaporIconParams = { ...params, seed };
              return (
                <button
                  key={seed}
                  type="button"
                  className="icon-batch-tile"
                  onClick={() => updateParam("seed", seed)}
                  title={`Load seed #${seed}`}
                >
                  <VaporIconMark params={variantParams} size={64} />
                  <code>#{seed}</code>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
