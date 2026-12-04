import { useToast } from "@vaportown/ui";
import { useMemo, useState } from "react";
import {
  CURATED_VAPOR_PRESETS,
  renderVaporIcon,
  type CloudArchetype,
  type VaporIconParams,
} from "../lib/vapor-icon";

const ARCHETYPE_OPTIONS: readonly {
  readonly id: CloudArchetype;
  readonly label: string;
  readonly chinese: string;
}[] = [
  { id: "ruyi-plume", label: "Ruyi Plume", chinese: "如意云" },
  { id: "rising-incense", label: "Rising Incense", chinese: "篆烟" },
  { id: "twin-eddy", label: "Twin Eddy", chinese: "双涡" },
  { id: "horizon-mist", label: "Horizon Mist", chinese: "岚带" },
  { id: "spiral-seal", label: "Cloud Seal", chinese: "云篆" },
  { id: "triple-wisp", label: "Triple Wisp", chinese: "三气" },
];

function VaporIconMark({
  params,
  size,
  className,
}: {
  readonly params: VaporIconParams;
  readonly size: number;
  readonly className?: string;
}) {
  const rendered = useMemo(() => renderVaporIcon(params), [params]);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      width={size}
      height={size}
      fill="none"
      role="img"
      aria-label={`Vapor cloud mark ${params.archetype} seed ${params.seed}`}
      className={className}
    >
      {rendered.paths.map((p, idx) => (
        <path
          key={idx}
          d={p.d}
          fill="currentColor"
          opacity={p.opacity < 0.99 ? p.opacity : undefined}
        />
      ))}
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
    for (let i = 0; i < 8; i++) {
      seeds.push(((params.seed + batchOffset * 7 + i * 13) % 997) + 1);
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

  function rollSeed() {
    const next = Math.floor(Math.random() * 999) + 1;
    updateParam("seed", next);
  }

  async function copySvg() {
    try {
      await navigator.clipboard.writeText(rendered.svg);
      toast.push({
        title: "Copied pure SVG",
        description: `${params.archetype} · seed #${params.seed}`,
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
        description: "Paste back in chat to lock or refine this direction.",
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
    a.download = `vapor-icon-${params.archetype}-s${params.seed}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.push({
      title: "Downloaded SVG",
      description: `vapor-icon-${params.archetype}-s${params.seed}.svg`,
      tone: "ok",
    });
  }

  return (
    <section className="panel t-dark" id="icon-studio">
      <div className="panel-inner">
        <div className="eyebrow-quiet">
          Brand Exploration · Procedural Pure SVG · 云气 / 祥云
        </div>
        <div className="section-head">
          <h1 className="section-title">
            Calligraphy smoke &amp; cloud mark studio.
          </h1>
          <p className="section-lead">
            Pure vector ribbons synthesized from parametric centerlines and
            angled-brush pressure envelopes. Pick any curated direction below,
            or tune the brush weight, taper, curl, and seed to explore new
            variations.
          </p>
        </div>

        <div className="icon-lab-grid" role="list" aria-label="Curated icon presets">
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
                    <VaporIconMark params={preset.params} size={76} />
                  </div>
                  <div className="icon-swatch-light" aria-hidden="true">
                    <VaporIconMark params={preset.params} size={42} />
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
                    <span>16</span>
                  </span>
                  <span className="icon-scale-chip">
                    <VaporIconMark params={preset.params} size={22} />
                    <span>22</span>
                  </span>
                  <span className="icon-scale-chip">
                    <VaporIconMark params={preset.params} size={32} />
                    <span>32</span>
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="icon-workbench">
          <div className="icon-workbench-preview">
            <div className="icon-workbench-head">
              <div>
                <div className="eyebrow-quiet" style={{ marginBottom: 4 }}>
                  Live Procedural Workbench
                </div>
                <div className="icon-workbench-id">
                  <code>{params.archetype}</code> · seed{" "}
                  <code>#{params.seed}</code> ·{" "}
                  <span>{rendered.paths.length} vector paths</span>
                </div>
              </div>
              <button
                type="button"
                className="btn"
                onClick={() => setShowGrid((g) => !g)}
              >
                {showGrid ? "Hide Grid" : "Show Grid"}
              </button>
            </div>

            <div className="icon-stage-pair">
              <div
                className="icon-stage-box icon-stage-dark"
                data-grid={showGrid ? "true" : "false"}
              >
                <VaporIconMark params={params} size={148} />
                <span className="icon-stage-caption">Dark · #111</span>
              </div>
              <div
                className="icon-stage-box icon-stage-light"
                data-grid={showGrid ? "true" : "false"}
              >
                <VaporIconMark params={params} size={148} />
                <span className="icon-stage-caption">Paper · #ededeb</span>
              </div>
            </div>

            <div className="icon-lockup-bar">
              <div className="icon-lockup-item">
                <span className="icon-favicon-tile">
                  <VaporIconMark params={params} size={16} />
                </span>
                <span>16px favicon</span>
              </div>
              <div className="icon-lockup-item">
                <VaporIconMark params={params} size={24} />
                <span>24px nav</span>
              </div>
              <div className="icon-lockup-item icon-wordmark-lockup">
                <VaporIconMark params={params} size={26} />
                <strong>vapor</strong>
              </div>
              <div className="icon-lockup-item">
                <span className="icon-app-tile">
                  <VaporIconMark params={params} size={36} />
                </span>
                <span>App tile</span>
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
              <div className="icon-control-label">Archetype</div>
              <div className="icon-archetype-pills">
                {ARCHETYPE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="icon-pill"
                    data-active={params.archetype === opt.id ? "true" : "false"}
                    onClick={() => updateParam("archetype", opt.id)}
                  >
                    <span>{opt.label}</span>
                    <span className="icon-pill-zh">{opt.chinese}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="icon-control-group">
              <div className="icon-control-row">
                <label className="icon-control-label" htmlFor="icon-seed-input">
                  Seed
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
                    onClick={rollSeed}
                  >
                    Roll
                  </button>
                </div>
              </div>
            </div>

            <div className="icon-sliders">
              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>Brush weight</span>
                  <code>{params.thickness.toFixed(1)}</code>
                </span>
                <input
                  type="range"
                  min={2.5}
                  max={8.5}
                  step={0.1}
                  value={params.thickness}
                  onChange={(e) =>
                    updateParam("thickness", Number.parseFloat(e.target.value))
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
                  min={0.6}
                  max={1.8}
                  step={0.05}
                  value={params.taper}
                  onChange={(e) =>
                    updateParam("taper", Number.parseFloat(e.target.value))
                  }
                />
              </label>

              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>Curl tension</span>
                  <code>{params.curl.toFixed(2)}</code>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={1.6}
                  step={0.05}
                  value={params.curl}
                  onChange={(e) =>
                    updateParam("curl", Number.parseFloat(e.target.value))
                  }
                />
              </label>

              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>Wisps</span>
                  <code>{params.wisps}</code>
                </span>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={1}
                  value={params.wisps}
                  onChange={(e) =>
                    updateParam("wisps", Number.parseInt(e.target.value, 10))
                  }
                />
              </label>

              <label className="icon-slider-row">
                <span className="icon-slider-head">
                  <span>Nib angle (侧锋)</span>
                  <code>{params.tilt.toFixed(2)}</code>
                </span>
                <input
                  type="range"
                  min={-0.5}
                  max={0.5}
                  step={0.02}
                  value={params.tilt}
                  onChange={(e) =>
                    updateParam("tilt", Number.parseFloat(e.target.value))
                  }
                />
              </label>
            </div>
          </div>
        </div>

        <div className="icon-batch-wrap">
          <div className="icon-batch-head">
            <span className="eyebrow-quiet" style={{ margin: 0 }}>
              Procedural Seed Variations · {params.archetype}
            </span>
            <button
              type="button"
              className="btn"
              onClick={() => setBatchOffset((n) => n + 1)}
            >
              Generate 8 more seeds
            </button>
          </div>
          <div className="icon-batch-grid">
            {batchSeeds.map((seed) => {
              const variantParams: VaporIconParams = { ...params, seed };
              return (
                <button
                  key={seed}
                  type="button"
                  className="icon-batch-tile"
                  onClick={() => updateParam("seed", seed)}
                  title={`Select seed #${seed}`}
                >
                  <VaporIconMark params={variantParams} size={60} />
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
