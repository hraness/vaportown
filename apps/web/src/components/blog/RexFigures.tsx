import { useState } from "react";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";

type LayerId = "all" | "L1" | "L2" | "L3" | "L4" | "L5";

interface EcosystemTool {
  readonly id: string;
  readonly name: string;
  readonly shortLabel: string;
  readonly layer: Exclude<LayerId, "all">;
  readonly layerTitle: string;
  readonly x: number;
  readonly y: number;
  readonly labelOffset: readonly [number, number];
  readonly labelAnchor: "start" | "middle" | "end";
  readonly stateLives: string;
  readonly credentialPath: string;
  readonly continuityModel: string;
  readonly vaporRelation: string;
}

const LAYER_META: Readonly<
  Record<
    Exclude<LayerId, "all">,
    {
      readonly code: Exclude<LayerId, "all">;
      readonly label: string;
      readonly stroke: string;
      readonly fill: string;
      readonly ink: string;
    }
  >
> = {
  L1: {
    code: "L1",
    label: "L1 · Terminal & multiplexer layer",
    stroke: "#1f5662",
    fill: "#e3eef0",
    ink: "#1f5662",
  },
  L2: {
    code: "L2",
    label: "L2 · Inner harnesses",
    stroke: "#245c4f",
    fill: "#e3efe9",
    ink: "#245c4f",
  },
  L3: {
    code: "L3",
    label: "L3 · Worktree GUIs & relays",
    stroke: "#3f3f3c",
    fill: "#e8e7e2",
    ink: "#3f3f3c",
  },
  L4: {
    code: "L4",
    label: "L4 · Cloud VMs & HTTP gateways",
    stroke: "#6b4c35",
    fill: "#efe8df",
    ink: "#141414",
  },
  L5: {
    code: "L5",
    label: "L5 · Continuity control plane",
    stroke: "#9e3814",
    fill: "#f7e6df",
    ink: "#9e3814",
  },
};

const ECOSYSTEM_TOOLS: readonly EcosystemTool[] = [
  {
    id: "vapor",
    name: "Vapor (vapor + vapord)",
    shortLabel: "Vapor",
    layer: "L5",
    layerTitle: "Loosely coupled subscription and continuity layer",
    x: 0.9,
    y: 8.85,
    labelOffset: [14, 4],
    labelAnchor: "start",
    stateLives:
      "Loopback PoolLedger and TaskStore in vapord, with offline fallback to atomic snapshots in ~/.vapor/pool.json.",
    credentialPath:
      "Zero HTTP proxy. Unmodified vendor CLIs authenticate directly from CLAUDE_CONFIG_DIR, CODEX_HOME, and ~/.gemini/antigravity-cli.",
    continuityModel:
      "Pools flat-rate seats across Claude Code, Codex, and Antigravity, rotating exhausted sessions in place via an off-screen shadow PTY.",
    vaporRelation:
      "Sits above Rex or any POSIX terminal without replacing your editor, terminal, or vendor CLI.",
  },
  {
    id: "rex",
    name: "Superlogical Rex",
    shortLabel: "Rex",
    layer: "L1",
    layerTitle: "libghostty GPU terminal and persistent session server",
    x: 0.9,
    y: 1.55,
    labelOffset: [12, 4],
    labelAnchor: "start",
    stateLives:
      "Persistent Rex Server daemon owning a JSON tree of sessions, windows, tiled splits, port forwards, and PTY blocks.",
    credentialPath:
      "Local OS environment and native keychain inside each PTY block.",
    continuityModel:
      "Survives GUI disconnects, mounts remote files, forwards ports, and renders OSC 7501 badges, without tracking model quotas.",
    vaporRelation:
      "Primary programmable workspace layer: Vapor tiles 2x2 splits and reclaims exited dispatch blocks via trait RexClient.",
  },
  {
    id: "ghostty-tmux",
    name: "Ghostty 1.4 / tmux / Kitty",
    shortLabel: "Ghostty 1.4 / tmux",
    layer: "L1",
    layerTitle: "Terminal emulators and POSIX multiplexers",
    x: 0.65,
    y: 0.65,
    labelOffset: [12, 4],
    labelAnchor: "start",
    stateLives:
      "Local PTY file descriptors and tmux server sockets on your workstation.",
    credentialPath: "Local OS environment and native vendor credential stores.",
    continuityModel:
      "Ghostty 1.4 decodes OSC 7501 program status; neither terminal nor tmux tracks rate-limit windows or swaps accounts.",
    vaporRelation:
      "Supported out of the box: Vapor auto-adopts sessions via /v1/sessions/adopt and spoofs OSC 7501 capability replies.",
  },
  {
    id: "claude-code",
    name: "Claude Code (claude / agents)",
    shortLabel: "Claude Code",
    layer: "L2",
    layerTitle: "Anthropic first-party inner harness",
    x: 1.35,
    y: 3.15,
    labelOffset: [12, 4],
    labelAnchor: "start",
    stateLives:
      "Per-project JSONL transcripts inside CLAUDE_CONFIG_DIR/projects/<cwd-slug>/.",
    credentialPath:
      "Direct OAuth session to Anthropic APIs bound to one signed-in account per process.",
    continuityModel:
      "Includes subagents and Remote Control, stopping at one Anthropic subscription and halting on 5-hour or weekly caps.",
    vaporRelation:
      "Supervised unmodified inside PtySessionRunner with zero-turn /usage probes and shadow-PTY handoff.",
  },
  {
    id: "codex-cli",
    name: "Codex CLI (codex / app-server)",
    shortLabel: "Codex CLI",
    layer: "L2",
    layerTitle: "OpenAI first-party inner harness",
    x: 1.55,
    y: 4.05,
    labelOffset: [12, 4],
    labelAnchor: "start",
    stateLives:
      "Rollout JSONL logs under CODEX_HOME/sessions/ plus app-server JSON-RPC stdio.",
    credentialPath: "Direct ChatGPT or OpenAI credential inside CODEX_HOME.",
    continuityModel:
      "Exposes rate-limit RPCs and /rc remote control for one OpenAI login, without cross-account or cross-vendor fallback.",
    vaporRelation:
      "Vapor redeems banked Codex resets inline over app-server RPC before rotating to another Codex or Claude seat.",
  },
  {
    id: "antigravity",
    name: "Antigravity (agy)",
    shortLabel: "Antigravity",
    layer: "L2",
    layerTitle: "Google inner harness CLI",
    x: 1.25,
    y: 2.35,
    labelOffset: [12, 4],
    labelAnchor: "start",
    stateLives:
      "Local agent state under ~/.gemini/antigravity-cli with native OSC 7501 status frames.",
    credentialPath:
      "Direct Google account authentication from the local CLI profile.",
    continuityModel:
      "Reports quota JSON via agy usage --json for one profile, halting when that seat's window saturates.",
    vaporRelation:
      "Probed concurrently in vapord and supervised in the same 2D VT screen classifier.",
  },
  {
    id: "opencode",
    name: "OpenCode",
    shortLabel: "OpenCode",
    layer: "L2",
    layerTitle: "Open-source multi-model terminal harness",
    x: 3.35,
    y: 4.55,
    labelOffset: [12, 4],
    labelAnchor: "start",
    stateLives: "Local SQLite and JSON session files inside an alternative TUI.",
    credentialPath:
      "API keys, GitHub Copilot, ChatGPT Plus/Pro, and local models (no official Claude Max consumer OAuth).",
    continuityModel:
      "Switches model endpoints inside its own TUI instead of pooling flat-rate first-party Claude Code and Codex CLI seats.",
    vaporRelation:
      "Orthogonal: teams choose Vapor when standardizing on unmodified vendor CLIs and pooled flat-rate subscriptions.",
  },
  {
    id: "paseo",
    name: "Paseo (@getpaseo/cli)",
    shortLabel: "Paseo",
    layer: "L3",
    layerTitle: "Local host daemon with open-source E2EE mobile/web relay",
    x: 1.95,
    y: 1.1,
    labelOffset: [12, 4],
    labelAnchor: "start",
    stateLives:
      "Local host daemon running native inner CLIs, paired with an E2EE relay to mobile, web, and @getpaseo/cli.",
    credentialPath:
      "Native local vendor CLI authentication on your own machine.",
    continuityModel:
      "Streams approvals and turns to your phone or browser while keeping one login per spawned local agent process.",
    vaporRelation:
      "Stays inside the local credential boundary; solves remote reachability instead of multi-subscription pooling.",
  },
  {
    id: "conductor",
    name: "Conductor",
    shortLabel: "Conductor",
    layer: "L3",
    layerTitle: "Native macOS Swift Git-worktree and diff GUI",
    x: 3.9,
    y: 2.75,
    labelOffset: [12, 4],
    labelAnchor: "start",
    stateLives:
      "Native macOS app store plus isolated Git worktree checkouts and PR diff panels.",
    credentialPath:
      "Spawns local claude or codex subprocesses tied to one default login per worktree.",
    continuityModel:
      "Gives fast visual branch isolation and diff review, while single-account quota caps halt active worktrees.",
    vaporRelation:
      "Orthogonal: pointing Conductor's agent command at vapor claude adds pooled rotation under Conductor's diff UI.",
  },
  {
    id: "t3-code",
    name: "T3 Code (npx t3)",
    shortLabel: "T3 Code",
    layer: "L3",
    layerTitle: "Structured WebSocket thread and Git diff workspace",
    x: 4.55,
    y: 1.85,
    labelOffset: [12, 4],
    labelAnchor: "start",
    stateLives:
      "Local Node/WebSocket server driving structured thread views, branch diffs, and desktop or browser panels.",
    credentialPath: "Local vendor CLI subprocesses with one active login each.",
    continuityModel:
      "Organizes parallel threads and code review diffs in one place, without multi-account quota tracking or live PTY swaps.",
    vaporRelation:
      "Orthogonal: T3 Code can invoke vapor claude or vapor codex when you want its diff UI backed by a seat pool.",
  },
  {
    id: "cmux",
    name: "cmux",
    shortLabel: "cmux",
    layer: "L3",
    layerTitle: "Native Swift/AppKit libghostty terminal with socket RPC",
    x: 5.15,
    y: 3.65,
    labelOffset: [12, 4],
    labelAnchor: "start",
    stateLives:
      "Native macOS Swift/AppKit binary embedding libghostty with sidebar rings and Unix-socket JSON-RPC.",
    credentialPath:
      "Local PTY for terminal tabs, plus optional hosted CodeRouter cloud workflows.",
    continuityModel:
      "Scriptable local terminal GUI on macOS, without Rex's persistent remote server daemon or Vapor's multi-account swap.",
    vaporRelation:
      "Couples orchestration to one macOS terminal app, whereas Vapor runs across Rex, Ghostty, iTerm2, Kitty, and tmux.",
  },
  {
    id: "devin-factory",
    name: "Devin / Factory / Cursor Cloud",
    shortLabel: "Devin / Factory",
    layer: "L4",
    layerTitle: "Remote cloud VM sandboxes",
    x: 8.75,
    y: 2.9,
    labelOffset: [-12, 4],
    labelAnchor: "end",
    stateLives:
      "Ephemeral remote Linux containers managed by a hosted SaaS control plane.",
    credentialPath:
      "Vendor-hosted enterprise seats or metered cloud compute credits.",
    continuityModel:
      "Runs unattended in remote VMs, giving up local macOS toolchains, Simulator.app, hardware keys, and local CLI seats.",
    vaporRelation:
      "Different execution locus: Vapor keeps code, credentials, and builds on your own workstations.",
  },
  {
    id: "litellm-auto",
    name: "LiteLLM / OpenRouter / Auto",
    shortLabel: "LiteLLM / Auto",
    layer: "L4",
    layerTitle: "Metered HTTP API gateways vs. OAuth token proxies",
    x: 7.75,
    y: 6.45,
    labelOffset: [-12, 4],
    labelAnchor: "end",
    stateLives:
      "HTTP reverse proxy holding enterprise API keys (LiteLLM, OpenRouter) or extracted consumer OAuth tokens (Auto).",
    credentialPath:
      "LiteLLM and OpenRouter bill ToS-compliant per-token API keys; consumer OAuth token extraction faces account bans.",
    continuityModel:
      "Routes HTTP requests across API keys at metered token rates instead of pooling flat-rate vendor CLI subscriptions.",
    vaporRelation:
      "Vapor never proxies HTTP or extracts tokens; it rotates unmodified CLI processes at the local PTY boundary.",
  },
];

const LAYER_FILTERS: readonly { readonly id: LayerId; readonly label: string }[] = [
  { id: "all", label: "All 13 tools" },
  { id: "L1", label: "L1 · Terminals" },
  { id: "L2", label: "L2 · Inner CLIs" },
  { id: "L3", label: "L3 · GUIs & relays" },
  { id: "L4", label: "L4 · Cloud & HTTP" },
  { id: "L5", label: "L5 · Vapor" },
];

export function RexEcosystemMapFigure() {
  const [layerFilter, setLayerFilter] = useState<LayerId>("all");
  const [selectedId, setSelectedId] = useState<string>("vapor");

  const visibleTools =
    layerFilter === "all"
      ? ECOSYSTEM_TOOLS
      : ECOSYSTEM_TOOLS.filter((tool) => tool.layer === layerFilter);

  const selectedTool =
    ECOSYSTEM_TOOLS.find((tool) => tool.id === selectedId) ?? ECOSYSTEM_TOOLS[0]!;

  const plotLeft = 84;
  const plotRight = 786;
  const plotTop = 38;
  const plotBottom = 406;
  const plotWidth = plotRight - plotLeft;
  const plotHeight = plotBottom - plotTop;

  const mapX = (x: number) => plotLeft + (x / 10) * plotWidth;
  const mapY = (y: number) => plotBottom - (y / 10) * plotHeight;
  const seamX = mapX(2.8);

  const rexPoint = ECOSYSTEM_TOOLS.find((t) => t.id === "rex")!;
  const vaporPoint = ECOSYSTEM_TOOLS.find((t) => t.id === "vapor")!;

  function handleLayerSelect(next: LayerId) {
    setLayerFilter(next);
    if (next !== "all") {
      const firstInLayer = ECOSYSTEM_TOOLS.find((tool) => tool.layer === next);
      if (firstInLayer && selectedTool.layer !== next) {
        setSelectedId(firstInLayer.id);
      }
    }
  }

  return (
    <figure className="vb-figure" id="fig-ecosystem-map">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <p className="vb-fig-kicker">
            Figure 1 · Five-layer architectural cut across 13 representative tools
          </p>
          <h3 className="vb-fig-title">
            Execution locus versus multi-subscription continuity
          </h3>
          <p className="vb-fig-sub">
            Plotting where agent state executes (horizontal) against whether a
            session survives single-account quota exhaustion across providers
            (vertical). Select a layer chip or point to inspect its credential
            path.
          </p>
        </div>
        <div className="vb-fig-reading">
          <strong>{visibleTools.length} / 13</strong>
          tools in view
        </div>
      </div>

      <div
        className="vb-controls"
        role="toolbar"
        aria-label="Filter tool map by architectural layer"
      >
        {LAYER_FILTERS.map((chip) => (
          <button
            key={chip.id}
            type="button"
            className="vb-chip"
            aria-pressed={layerFilter === chip.id}
            onClick={() => handleLayerSelect(chip.id)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div className="vb-fig-body">
        <div className="vb-scroll">
          <svg
            viewBox="0 0 820 462"
            width="100%"
            role="img"
            aria-label="Two-dimensional scatter plot of 13 coding agent tools across 5 architectural layers"
            style={{ display: "block", minWidth: "660px" }}
          >
            <rect
              x="0"
              y="0"
              width="820"
              height="462"
              rx="6"
              fill="#f6f6f3"
              stroke="#d4d3cd"
              strokeWidth="1"
            />

            {/* Highlighted upper-left target zone: local PTY + multi-account continuity */}
            <rect
              x={plotLeft}
              y={plotTop}
              width={seamX - plotLeft}
              height={mapY(7.0) - plotTop}
              fill="#efe6e0"
              opacity="0.55"
            />
            <text
              x={plotLeft + 10}
              y={plotTop + 15}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="9.8"
              fontWeight="700"
              fill="#9e3814"
            >
              Unoccupied zone:
            </text>
            <text
              x={plotLeft + 10}
              y={plotTop + 28}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="9.4"
              fontWeight="600"
              fill="#9e3814"
            >
              local PTY + pooled seats
            </text>

            {/* Subtle Tufte gridlines */}
            {[0, 2.5, 5, 7.5, 10].map((tick) => {
              const gx = mapX(tick);
              const gy = mapY(tick);
              return (
                <g key={tick}>
                  <line
                    x1={gx}
                    y1={plotTop}
                    x2={gx}
                    y2={plotBottom}
                    stroke="#deddd7"
                    strokeWidth="1"
                  />
                  <line
                    x1={plotLeft}
                    y1={gy}
                    x2={plotRight}
                    y2={gy}
                    stroke="#deddd7"
                    strokeWidth="1"
                  />
                  <text
                    x={gx}
                    y={plotBottom + 16}
                    textAnchor="middle"
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize="10"
                    fill="#3f3f3c"
                  >
                    {tick.toFixed(1)}
                  </text>
                  <text
                    x={plotLeft - 10}
                    y={gy + 3.5}
                    textAnchor="end"
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize="10"
                    fill="#3f3f3c"
                  >
                    {tick.toFixed(1)}
                  </text>
                </g>
              );
            })}

            {/* Structural seam boundaries */}
            <line
              x1={seamX}
              y1={plotTop}
              x2={seamX}
              y2={plotBottom}
              stroke="#9e3814"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <text
              x={seamX + 8}
              y={plotTop + 16}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="9.5"
              fill="#3f3f3c"
            >
              Leaves unmodified local CLI boundary →
            </text>

            <line
              x1={plotLeft}
              y1={mapY(7.0)}
              x2={plotRight}
              y2={mapY(7.0)}
              stroke="#1f5662"
              strokeWidth="1"
              strokeDasharray="4 4"
            />
            <text
              x={plotRight - 8}
              y={mapY(7.0) - 6}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="9.5"
              fill="#1f5662"
            >
              ↑ Survives single-account quota exhaustion
            </text>

            {/* Vertical composition vector from Rex & Inner CLIs up to Vapor */}
            <line
              x1={mapX(rexPoint.x)}
              y1={mapY(rexPoint.y) - 10}
              x2={mapX(vaporPoint.x)}
              y2={mapY(vaporPoint.y) + 12}
              stroke="#9e3814"
              strokeWidth="1.5"
              strokeDasharray="3 3"
            />
            <text
              x={mapX(vaporPoint.x) + 10}
              y={mapY(6.25)}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="9.3"
              fontWeight="600"
              fill="#9e3814"
            >
              trait RexClient
            </text>
            <text
              x={mapX(vaporPoint.x) + 10}
              y={mapY(5.78)}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="9.3"
              fill="#3f3f3c"
            >
              + POSIX PTYs
            </text>

            {/* Axes */}
            <line
              x1={plotLeft}
              y1={plotBottom}
              x2={plotRight}
              y2={plotBottom}
              stroke="#141414"
              strokeWidth="1.25"
            />
            <line
              x1={plotLeft}
              y1={plotTop}
              x2={plotLeft}
              y2={plotBottom}
              stroke="#141414"
              strokeWidth="1.25"
            />

            {/* X-axis end captions with generous separation */}
            <text
              x={seamX - 6}
              y={444}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="10"
              fontWeight="600"
              fill="#141414"
            >
              ← Local PTY + vendor keychain
            </text>
            <text
              x={(seamX + plotRight) / 2 - 42}
              y={444}
              textAnchor="middle"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="10"
              fill="#3f3f3c"
            >
              Execution &amp; credential locus
            </text>
            <text
              x={plotRight}
              y={444}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="10"
              fontWeight="600"
              fill="#141414"
            >
              Cloud VM / HTTP gateway →
            </text>

            {/* Y-axis rotated label */}
            <text
              x="22"
              y={(plotTop + plotBottom) / 2}
              textAnchor="middle"
              transform={`rotate(-90 22 ${(plotTop + plotBottom) / 2})`}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="10.5"
              fontWeight="600"
              fill="#141414"
            >
              Quota-blind single login → Pooled multi-vendor continuity
            </text>

            {/* Tool points */}
            {ECOSYSTEM_TOOLS.map((tool) => {
              const cx = mapX(tool.x);
              const cy = mapY(tool.y);
              const isVisible =
                layerFilter === "all" || tool.layer === layerFilter;
              const isSelected = selectedTool.id === tool.id;
              const meta = LAYER_META[tool.layer];
              const radius = tool.id === "vapor" ? 7.0 : 5.5;

              return (
                <g
                  key={tool.id}
                  opacity={isVisible ? 1 : 0.56}
                  style={{ cursor: "pointer" }}
                  onClick={() => setSelectedId(tool.id)}
                >
                  {isSelected && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={radius + 4.5}
                      fill="none"
                      stroke="#141414"
                      strokeWidth="1.5"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill={isVisible ? meta.fill : "#eae9e4"}
                    stroke={isVisible ? meta.stroke : "#6e6d68"}
                    strokeWidth={isSelected ? "2.2" : "1.6"}
                  />
                  <circle
                    cx={cx}
                    cy={cy}
                    r="2.2"
                    fill={isVisible ? meta.stroke : "#6e6d68"}
                  />
                  <text
                    x={cx + tool.labelOffset[0]}
                    y={cy + tool.labelOffset[1]}
                    textAnchor={tool.labelAnchor}
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize={tool.id === "vapor" ? "11.2" : "10.2"}
                    fontWeight={isSelected || tool.id === "vapor" ? "700" : "500"}
                    fill={
                      !isVisible
                        ? "#3f3f3c"
                        : tool.id === "vapor"
                          ? "#9e3814"
                          : "#141414"
                    }
                  >
                    {tool.shortLabel}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Inspection Readout Card */}
        <div
          className="vb-detail-card"
          aria-live="polite"
          style={{ marginTop: "12px" }}
        >
          <div className="vb-receipt-head">
            <h4>{selectedTool.name}</h4>
            <span className="vb-status-pill" data-tone="ok">
              {LAYER_META[selectedTool.layer].label} · locus{" "}
              {selectedTool.x.toFixed(2)} · continuity{" "}
              {selectedTool.y.toFixed(2)}
            </span>
          </div>
          <p>{selectedTool.layerTitle}</p>
          <dl className="vb-kv-grid">
            <div>
              <dt>Where state lives</dt>
              <dd>{selectedTool.stateLives}</dd>
            </div>
            <div>
              <dt>Credential path</dt>
              <dd>{selectedTool.credentialPath}</dd>
            </div>
            <div>
              <dt>Continuity boundary</dt>
              <dd>{selectedTool.continuityModel}</dd>
            </div>
            <div>
              <dt>Relation to Vapor</dt>
              <dd>{selectedTool.vaporRelation}</dd>
            </div>
          </dl>

          {visibleTools.length > 1 && (
            <div
              className="vb-controls"
              role="toolbar"
              aria-label="Select tool within active layer"
              style={{ marginBottom: 0, paddingBottom: 0, borderBottom: 0 }}
            >
              {visibleTools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  className="vb-chip"
                  aria-pressed={selectedTool.id === tool.id}
                  onClick={() => setSelectedId(tool.id)}
                >
                  {tool.shortLabel}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <figcaption className="vb-fig-cap">
        Coordinates reflect architectural coupling instead of benchmark scores.
        Tools left of x = 2.8 run unmodified vendor CLIs on your own machine with
        first-party keychains; tools above y = 7.0 pool multiple subscriptions and
        rotate live sessions inside the active pane.
      </figcaption>
    </figure>
  );
}

type StackFocus = "all" | "rex" | "posix" | "auth";

const STACK_MODES: readonly {
  readonly id: StackFocus;
  readonly label: string;
  readonly summary: string;
}[] = [
  {
    id: "all",
    label: "Complete hourglass",
    summary:
      "Optional UIs talk to vapord over loopback HTTP; PtySessionRunner supervises unmodified vendor CLIs across either Rex or any POSIX terminal.",
  },
  {
    id: "rex",
    label: "Rex 2x2 layout seam",
    summary:
      "vapord invokes trait RexClient for layout, session discovery, focus, and block relabeling, tiling 2x2 splits and reclaiming tracked exited blocks before spilling to <bucket>-2.",
  },
  {
    id: "posix",
    label: "Standard PTY + offline fallback",
    summary:
      "In Ghostty, iTerm2, Kitty, tmux, or SSH, vapor auto-adopts via /v1/sessions/adopt, spoofs OSC 7501 capability replies, and falls back to ~/.vapor/pool.json if vapord is stopped.",
  },
  {
    id: "auth",
    label: "Zero-proxy OAuth channel",
    summary:
      "Model prompts and OAuth tokens travel straight from claude, codex, and agy to Anthropic, OpenAI, and Google over HTTPS; zero API traffic crosses Vapor.",
  },
];

export function RexHourglassStackFigure() {
  const [focus, setFocus] = useState<StackFocus>("all");

  const activeSummary =
    STACK_MODES.find((m) => m.id === focus)?.summary ?? STACK_MODES[0]!.summary;

  const dim = (group: Exclude<StackFocus, "all">) =>
    focus === "all" || focus === group ? 1 : 0.56;

  return (
    <figure className="vb-figure" id="fig-hourglass-stack">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <p className="vb-fig-kicker">
            Figure 2 · Loose-coupling hourglass architecture
          </p>
          <h3 className="vb-fig-title">
            One narrow PTY waist between optional clients, unmodified CLIs, and Rex
          </h3>
          <p className="vb-fig-sub">
            Every component above and below PtySessionRunner is replaceable.
            Highlight a path to inspect how dispatch, POSIX-terminal telemetry,
            and native OAuth stay decoupled.
          </p>
        </div>
        <div className="vb-fig-reading">
          <strong>0 bytes</strong>
          proxied HTTP
        </div>
      </div>

      <div
        className="vb-controls"
        role="toolbar"
        aria-label="Highlight paths in the hourglass architecture"
      >
        {STACK_MODES.map((mode) => (
          <button
            key={mode.id}
            type="button"
            className="vb-chip"
            aria-pressed={focus === mode.id}
            onClick={() => setFocus(mode.id)}
          >
            {mode.label}
          </button>
        ))}
      </div>

      <div className="vb-fig-body">
        <div className="vb-scroll">
          <svg
            viewBox="0 0 820 496"
            width="100%"
            role="img"
            aria-label="Architectural diagram showing Vapor client views, vapord, PtySessionRunner, unmodified vendor CLIs, POSIX terminals, Superlogical Rex, and direct HTTPS OAuth paths"
            style={{ display: "block", minWidth: "660px" }}
          >
            <rect
              x="0"
              y="0"
              width="820"
              height="496"
              rx="6"
              fill="#f6f6f3"
              stroke="#d4d3cd"
              strokeWidth="1"
            />

            {/* Band 1: Optional Client Views */}
            <g opacity={focus === "auth" ? 0.56 : 1}>
              <text
                x="24"
                y="26"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10"
                fontWeight="700"
                fill="#3f3f3c"
              >
                Optional client views
              </text>

              <rect
                x="24"
                y="36"
                width="174"
                height="50"
                rx="4"
                fill="#fafaf8"
                stroke="#b9b8b0"
              />
              <text
                x="35"
                y="57"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="11.2"
                fontWeight="700"
                fill="#141414"
              >
                Vapor.app (macOS)
              </text>
              <text
                x="35"
                y="74"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.4"
                fill="#3f3f3c"
              >
                Quota HUD · click-to-focus
              </text>

              <rect
                x="208"
                y="36"
                width="176"
                height="50"
                rx="4"
                fill="#fafaf8"
                stroke="#b9b8b0"
              />
              <text
                x="219"
                y="57"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="11.2"
                fontWeight="700"
                fill="#141414"
              >
                vapor TUI
              </text>
              <text
                x="219"
                y="74"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.4"
                fill="#3f3f3c"
              >
                Fleet monitor · pool table
              </text>

              <rect
                x="394"
                y="36"
                width="202"
                height="50"
                rx="4"
                fill="#fafaf8"
                stroke="#b9b8b0"
              />
              <text
                x="405"
                y="57"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="11.2"
                fontWeight="700"
                fill="#141414"
              >
                vapor CLI
              </text>
              <text
                x="405"
                y="74"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="#3f3f3c"
              >
                dispatch · claude · codex · agy
              </text>

              <line
                x1="111"
                y1="86"
                x2="180"
                y2="114"
                stroke="#3f3f3c"
                strokeWidth="1.2"
              />
              <line
                x1="291"
                y1="86"
                x2="291"
                y2="114"
                stroke="#3f3f3c"
                strokeWidth="1.2"
              />
              <line
                x1="490"
                y1="86"
                x2="412"
                y2="114"
                stroke="#3f3f3c"
                strokeWidth="1.2"
              />
            </g>

            {/* Band 2: Loopback Control Plane + Offline Fallback */}
            <g opacity={focus === "auth" ? 0.56 : 1}>
              <rect
                x="64"
                y="114"
                width="396"
                height="68"
                rx="5"
                fill="#e4eff1"
                stroke="#1f5662"
                strokeWidth="1.5"
              />
              <text
                x="78"
                y="135"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="11.5"
                fontWeight="700"
                fill="#1f5662"
              >
                vapord · Loopback daemon (127.0.0.1)
              </text>
              <text
                x="78"
                y="153"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.6"
                fill="#141414"
              >
                PoolLedger (6-field RankKey) · TaskStore · 8s JoinSet probes
              </text>
              <text
                x="78"
                y="169"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.4"
                fill="#3f3f3c"
              >
                routing.toml + $VAPOR_HOME/plugins/*/plugin.toml (1.5s cap)
              </text>
            </g>

            {/* Offline fallback box */}
            <g opacity={dim("posix")}>
              <rect
                x="472"
                y="114"
                width="124"
                height="68"
                rx="5"
                fill="#ecebe6"
                stroke="#3f3f3c"
                strokeDasharray="4 3"
              />
              <text
                x="482"
                y="135"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.2"
                fontWeight="700"
                fill="#141414"
              >
                LocalPoolStore
              </text>
              <text
                x="482"
                y="152"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.2"
                fill="#3f3f3c"
              >
                ~/.vapor/pool.json
              </text>
              <text
                x="482"
                y="167"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.2"
                fill="#3f3f3c"
              >
                atomic snapshot
              </text>
              <line
                x1="534"
                y1="182"
                x2="446"
                y2="212"
                stroke="#3f3f3c"
                strokeWidth="1.2"
                strokeDasharray="4 3"
              />
            </g>

            {/* Connector vapord -> narrow waist */}
            <line
              x1="262"
              y1="182"
              x2="262"
              y2="212"
              stroke="#1f5662"
              strokeWidth="1.6"
              opacity={focus === "auth" ? 0.56 : 1}
            />
            <text
              x="270"
              y="201"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="9.4"
              fill="#1f5662"
              opacity={focus === "auth" ? 0.56 : 1}
            >
              LeaseToken + /v1/sessions/adopt
            </text>

            {/* Band 3: The Narrow Waist (PtySessionRunner) */}
            <g opacity={focus === "auth" ? 0.65 : 1}>
              <rect
                x="92"
                y="212"
                width="416"
                height="82"
                rx="6"
                fill="#f7e6df"
                stroke="#9e3814"
                strokeWidth="2"
              />
              <text
                x="108"
                y="234"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="12"
                fontWeight="700"
                fill="#9e3814"
              >
                Narrow waist · PtySessionRunner + vapor-vt
              </text>
              <text
                x="108"
                y="253"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.6"
                fill="#141414"
              >
                VtScreen (256-line 2D grid · DEC 2026 · resize_epoch gate)
              </text>
              <text
                x="108"
                y="269"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.6"
                fill="#141414"
              >
                InputRouter (is_terminal_report) · 1-key FolderAnswerer servo
              </text>
              <text
                x="108"
                y="285"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.6"
                fill="#3f3f3c"
              >
                InPlaceRotation (off-screen pending_pty · NoStaleOriginalStop)
              </text>
            </g>

            {/* Band 4: Unmodified Vendor CLIs */}
            <line
              x1="300"
              y1="294"
              x2="300"
              y2="324"
              stroke="#9e3814"
              strokeWidth="1.6"
            />
            <g>
              <rect
                x="48"
                y="324"
                width="500"
                height="58"
                rx="5"
                fill="#e3efe9"
                stroke="#245c4f"
                strokeWidth="1.5"
              />
              <text
                x="64"
                y="345"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="11.2"
                fontWeight="700"
                fill="#245c4f"
              >
                Unmodified vendor inner harnesses (portable-pty child)
              </text>
              <text
                x="64"
                y="365"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.5"
                fill="#141414"
              >
                claude (CLAUDE_CONFIG_DIR) · codex (CODEX_HOME) · agy (Google)
              </text>
            </g>

            {/* Right Column: Direct OAuth & Model HTTPS Channel */}
            <g opacity={dim("auth")}>
              <rect
                x="612"
                y="36"
                width="188"
                height="346"
                rx="5"
                fill="#fafaf8"
                stroke="#245c4f"
                strokeWidth="1.6"
              />
              <text
                x="626"
                y="60"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.2"
                fontWeight="700"
                fill="#245c4f"
              >
                Direct vendor HTTPS
              </text>
              <text
                x="626"
                y="80"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.4"
                fill="#3f3f3c"
              >
                0 model bytes in Vapor
              </text>

              <rect
                x="626"
                y="98"
                width="160"
                height="48"
                rx="4"
                fill="#e3efe9"
                stroke="#245c4f"
              />
              <text
                x="636"
                y="119"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.2"
                fontWeight="700"
                fill="#141414"
              >
                Anthropic API
              </text>
              <text
                x="636"
                y="135"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="#245c4f"
              >
                Native Claude OAuth
              </text>

              <rect
                x="626"
                y="162"
                width="160"
                height="48"
                rx="4"
                fill="#e3efe9"
                stroke="#245c4f"
              />
              <text
                x="636"
                y="183"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.2"
                fontWeight="700"
                fill="#141414"
              >
                OpenAI / ChatGPT
              </text>
              <text
                x="636"
                y="199"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="#245c4f"
              >
                Native Codex auth.json
              </text>

              <rect
                x="626"
                y="226"
                width="160"
                height="48"
                rx="4"
                fill="#e3efe9"
                stroke="#245c4f"
              />
              <text
                x="636"
                y="247"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.2"
                fontWeight="700"
                fill="#141414"
              >
                Google / Gemini API
              </text>
              <text
                x="636"
                y="263"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="#245c4f"
              >
                Native agy keychain
              </text>

              <text
                x="626"
                y="304"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.5"
                fontWeight="600"
                fill="#9e3814"
              >
                No proxy · no token copy
              </text>
              <text
                x="626"
                y="322"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="#3f3f3c"
              >
                Vendor ToS preserved;
              </text>
              <text
                x="626"
                y="338"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="#3f3f3c"
              >
                isolated per config_dir
              </text>

              <line
                x1="548"
                y1="353"
                x2="612"
                y2="353"
                stroke="#245c4f"
                strokeWidth="2"
              />
              <text
                x="580"
                y="345"
                textAnchor="middle"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.5"
                fontWeight="700"
                fill="#245c4f"
              >
                TLS
              </text>
            </g>

            {/* Band 5: Terminal Seam (Left = POSIX PTY, Right = Rex) */}
            <g opacity={dim("posix")}>
              <line
                x1="186"
                y1="382"
                x2="168"
                y2="412"
                stroke="#3f3f3c"
                strokeWidth="1.5"
              />
              <rect
                x="24"
                y="412"
                width="292"
                height="68"
                rx="5"
                fill="#ecebe6"
                stroke="#3f3f3c"
                strokeWidth="1.4"
              />
              <text
                x="36"
                y="433"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.6"
                fontWeight="700"
                fill="#141414"
              >
                Any POSIX terminal (zero Rex dependency)
              </text>
              <text
                x="36"
                y="450"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="#3f3f3c"
              >
                Ghostty · iTerm2 · Kitty · tmux · SSH
              </text>
              <text
                x="36"
                y="466"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="#9e3814"
              >
                Spoofs OSC 7501 reply (!is_inside_rex)
              </text>
            </g>

            <g opacity={dim("rex")}>
              <line
                x1="424"
                y1="382"
                x2="458"
                y2="412"
                stroke="#1f5662"
                strokeWidth="1.6"
              />
              {/* Direct layout/focus arrow from vapord to Rex */}
              <path
                d="M 460 132 L 602 132 L 602 412"
                fill="none"
                stroke="#1f5662"
                strokeWidth="1.5"
                strokeDasharray="4 3"
              />
              <text
                x="474"
                y="400"
                textAnchor="start"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.2"
                fontWeight="600"
                fill="#1f5662"
              >
                trait RexClient (layout &amp; focus)
              </text>

              <rect
                x="330"
                y="412"
                width="470"
                height="68"
                rx="5"
                fill="#e3eef0"
                stroke="#1f5662"
                strokeWidth="1.6"
              />
              <text
                x="344"
                y="433"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="10.6"
                fontWeight="700"
                fill="#1f5662"
              >
                Superlogical Rex (libghostty + persistent Rex Server)
              </text>
              <text
                x="344"
                y="450"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="#141414"
              >
                2x2 tiled splits (cap = 4) · tracked Exited block reuse
              </text>
              <text
                x="344"
                y="466"
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize="9.3"
                fill="#3f3f3c"
              >
                PATH-first skew guard · VAPOR_TASK_ID · --autostart=false
              </text>
            </g>
          </svg>
        </div>

        <div
          className="vb-detail-card"
          aria-live="polite"
          style={{ marginTop: "12px" }}
        >
          <p style={{ marginBottom: 0 }}>
            <strong>Active path:</strong> {activeSummary}
          </p>
        </div>
      </div>

      <figcaption className="vb-fig-cap">
        Vapor concentrates session continuity into PtySessionRunner. Removing
        Vapor.app leaves the CLI intact; stopping vapord degrades to atomic
        snapshots in ~/.vapor/pool.json; running outside Rex preserves OSC 7501
        status parsing and in-place account rotation.
      </figcaption>
    </figure>
  );
}

interface SwapPhase {
  readonly id: string;
  readonly chipLabel: string;
  readonly windowLabel: string;
  readonly startS: number;
  readonly endS: number;
  readonly title: string;
  readonly detail: string;
  readonly invariant: string;
}

const SWAP_PHASES: readonly SwapPhase[] = [
  {
    id: "all",
    chipLabel: "Full 2.00s trace",
    windowLabel: "0.00s → 2.00s",
    startS: 0,
    endS: 2.0,
    title:
      "Illustrative single-pane rotation under Pace::default() inside Rex block b9",
    detail:
      "Child A hits a 5-hour cap at t = 0.00s. Vapor ranks a backup account, spawns Child B off-screen at matching dimensions, servos its two-step folder prompt across 900ms (respecting 250ms + 550ms settle gates), checks Child A's watermark, and commits at t = 1.65s.",
    invariant:
      "specs/InPlaceRotation.tla: NoStaleOriginalStop ∧ KeepTypedReplacement ∧ NoLostQueuedPrompts ∧ MonotonicSwapEpoch",
  },
  {
    id: "detect",
    chipLabel: "1 · Limit & lease (0.00s)",
    windowLabel: "0.00s → 0.18s",
    startS: 0.0,
    endS: 0.18,
    title: "2D VT classifier detects ClientResetWait and acquires backup lease",
    detail:
      "settled(screen) confirms Child A is outside DEC Mode 2026 and drawn at the current width. For Codex, Vapor tries inline app-server reset redemption first; here vapord ranks claude:work via its six-field RankKey and issues a LeaseToken.",
    invariant: "settled(screen) == frame_complete() && drawn_since_resize()",
  },
  {
    id: "stage",
    chipLabel: "2 · Handoff & shadow PTY (0.18s)",
    windowLabel: "0.18s → 0.56s",
    startS: 0.18,
    endS: 0.56,
    title: "0600 handoff-<id>.json staged on disk while Child B boots off-screen",
    detail:
      "Child A stays visible in Rex block b9 so the pane never flashes blank. Vapor captures TranscriptWatermark { path, inode, byte_len }, writes 20 structured turns plus an 80-line VT tail with owner-only (0600) permissions, and spawns Child B inside pending_pty at exact TermSize.",
    invariant:
      "handoff-<id>.json mode == 0o600; Child A remains attached to host_out",
  },
  {
    id: "servo",
    chipLabel: "3 · Off-screen servo (0.56s)",
    windowLabel: "0.56s → 1.46s",
    startS: 0.56,
    endS: 1.46,
    title:
      "Closed-loop FolderAnswerer navigates Child B's dialog across 900ms",
    detail:
      "Under Pace::default(), FolderAnswerer waits 250ms on row 0 ('No, exit') before sending Down (\\x1b[B), then waits 550ms (settle + settle_per_move) on '❯ 2. Yes, I trust this folder' before sending \\r and observing EmptyInputBox.",
    invariant:
      "Pace::default(): 250ms settle + 550ms post-move settle = 800ms minimum across 2 settled epochs",
  },
  {
    id: "fence",
    chipLabel: "4 · Watermark fence (1.52s)",
    windowLabel: "1.52s → 1.65s",
    startS: 1.52,
    endS: 1.65,
    title: "CheckOriginalBeforeStop guards against late Child A recovery",
    detail:
      "Before stopping Child A, PtySessionRunner drains active.rx and checks both VtScreen limit state and TranscriptWatermark { path, inode, byte_len }. If Child A resumed writing on its own, pending_pty is retired without disturbing Child A.",
    invariant:
      "NoStaleOriginalStop: Child A stops iff still_limited && !transcript_advanced",
  },
  {
    id: "commit",
    chipLabel: "5 · Atomic swap (1.65s)",
    windowLabel: "1.65s → 2.00s",
    startS: 1.65,
    endS: 2.0,
    title: "InputRouter retargets, SwapEpoch increments, and prompts replay",
    detail:
      "At t = 1.65s, Child A is reaped, pending_pty moves into *active, InputRouter swaps its SharedPtyWriter mutex target, host_out prints the continuation banner (1.65s..1.78s), and deliver_prompts streams into Child B.",
    invariant:
      "NoLostQueuedPrompts ∧ MonotonicSwapEpoch (vapor@c5f2c86 · crates/vapor/src/swap.rs)",
  },
];

export function RexSwapTimelineFigure() {
  const [phaseId, setPhaseId] = useState<string>("all");

  const activePhase =
    SWAP_PHASES.find((p) => p.id === phaseId) ?? SWAP_PHASES[0]!;

  const timeLeft = 176;
  const timeRight = 804;
  const timeWidth = timeRight - timeLeft;
  const totalDurationS = 2.0;
  const tx = (t: number) => timeLeft + (t / totalDurationS) * timeWidth;

  const tracks = [
    {
      y: 70,
      title: "1. Rex pane b9",
      sub: "host_out + OSC 7501",
      segments: [
        {
          s: 0.0,
          e: 0.22,
          label: "5h cap",
          fill: "#f7e6df",
          stroke: "#9e3814",
          ink: "#9e3814",
        },
        {
          s: 0.22,
          e: 1.65,
          label: "Steady pane · OSC 7501 working (zero blank flash)",
          fill: "#ecebe6",
          stroke: "#3f3f3c",
          ink: "#141414",
        },
        {
          s: 1.65,
          e: 2.0,
          label: "Banner + live B",
          fill: "#e3efe9",
          stroke: "#245c4f",
          ink: "#245c4f",
        },
      ],
    },
    {
      y: 142,
      title: "2. InputRouter",
      sub: "raw stdin + queue",
      segments: [
        {
          s: 0.0,
          e: 1.65,
          label: "Filters DA1/OSC chatter · buffers typed prompts",
          fill: "#e3eef0",
          stroke: "#1f5662",
          ink: "#1f5662",
        },
        {
          s: 1.65,
          e: 2.0,
          label: "Retarget + replay",
          fill: "#f7e6df",
          stroke: "#9e3814",
          ink: "#9e3814",
        },
      ],
    },
    {
      y: 214,
      title: "3. Child A",
      sub: "claude:personal",
      segments: [
        {
          s: 0.0,
          e: 0.24,
          label: "LimitWait",
          fill: "#f7e6df",
          stroke: "#9e3814",
          ink: "#9e3814",
        },
        {
          s: 0.24,
          e: 1.52,
          label: "Held on screen while replacement qualifies",
          fill: "#ecebe6",
          stroke: "#3f3f3c",
          ink: "#3f3f3c",
        },
        {
          s: 1.52,
          e: 1.65,
          label: "Drain",
          fill: "#f7e6df",
          stroke: "#9e3814",
          ink: "#9e3814",
        },
      ],
    },
    {
      y: 286,
      title: "4. Shadow Child B",
      sub: "pending_pty (work)",
      segments: [
        {
          s: 0.22,
          e: 0.56,
          label: "Spawn @ TermSize",
          fill: "#e3eef0",
          stroke: "#1f5662",
          ink: "#1f5662",
        },
        {
          s: 0.56,
          e: 1.46,
          label: "Servo: \\x1b[B -> \\r (2 settled epochs)",
          fill: "#f7e6df",
          stroke: "#9e3814",
          ink: "#9e3814",
        },
        {
          s: 1.46,
          e: 1.65,
          label: "Admitted",
          fill: "#e3efe9",
          stroke: "#245c4f",
          ink: "#245c4f",
        },
        {
          s: 1.65,
          e: 2.0,
          label: "Active PTY",
          fill: "#e3efe9",
          stroke: "#245c4f",
          ink: "#245c4f",
        },
      ],
    },
    {
      y: 358,
      title: "5. vapord + disk",
      sub: "lease + watermark",
      segments: [
        {
          s: 0.04,
          e: 0.38,
          label: "RankKey + 0600",
          fill: "#e3eef0",
          stroke: "#1f5662",
          ink: "#1f5662",
        },
        {
          s: 1.52,
          e: 1.65,
          label: "Fence",
          fill: "#f7e6df",
          stroke: "#9e3814",
          ink: "#9e3814",
        },
        {
          s: 1.65,
          e: 2.0,
          label: "SwapEpoch+1",
          fill: "#e3efe9",
          stroke: "#245c4f",
          ink: "#245c4f",
        },
      ],
    },
  ] as const;

  const timeTicks = [0.0, 0.18, 0.56, 1.0, 1.46, 1.65, 2.0];

  return (
    <figure className="vb-figure" id="fig-swap-timeline">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <p className="vb-fig-kicker">
            Figure 3 · Illustrative five-track swap trace under Pace::default()
            (t = 0.00s to t = 2.00s)
          </p>
          <h3 className="vb-fig-title">
            Off-screen shadow admission and watermark fencing inside one Rex pane
          </h3>
          <p className="vb-fig-sub">
            Five concurrent state machines coordinate an account rotation without
            closing the pane, dropping buffered keystrokes, or killing an original
            process that recovered mid-flight.
          </p>
        </div>
        <div className="vb-fig-reading">
          <strong>1.65s</strong>
          to swap commit
        </div>
      </div>

      <div
        className="vb-controls"
        role="toolbar"
        aria-label="Inspect phases of the in-place PTY swap timeline"
      >
        {SWAP_PHASES.map((phase) => (
          <button
            key={phase.id}
            type="button"
            className="vb-chip"
            aria-pressed={phaseId === phase.id}
            onClick={() => setPhaseId(phase.id)}
          >
            {phase.chipLabel}
          </button>
        ))}
      </div>

      <div className="vb-fig-body">
        <div className="vb-scroll">
          <svg
            viewBox="0 0 832 436"
            width="100%"
            role="img"
            aria-label="Five-lane timeline from 0.00s to 2.00s showing Rex pane, InputRouter, Child A, Shadow Child B, and vapord during an in-place swap"
            style={{ display: "block", minWidth: "680px" }}
          >
            <rect
              x="0"
              y="0"
              width="832"
              height="436"
              rx="6"
              fill="#f6f6f3"
              stroke="#d4d3cd"
              strokeWidth="1"
            />

            {/* Active phase highlight band */}
            {phaseId !== "all" && (
              <rect
                x={tx(activePhase.startS)}
                y="34"
                width={Math.max(8, tx(activePhase.endS) - tx(activePhase.startS))}
                height="368"
                fill="#efe4dc"
                stroke="#9e3814"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
            )}

            {/* Top time scale */}
            <line
              x1={timeLeft}
              y1="38"
              x2={timeRight}
              y2="38"
              stroke="#141414"
              strokeWidth="1.2"
            />
            {timeTicks.map((tick) => {
              const x = tx(tick);
              return (
                <g key={tick}>
                  <line
                    x1={x}
                    y1="34"
                    x2={x}
                    y2="402"
                    stroke="#deddd7"
                    strokeWidth="1"
                  />
                  <text
                    x={x}
                    y="25"
                    textAnchor="middle"
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize="9.6"
                    fontWeight={tick === 1.65 || tick === 0.0 ? "700" : "500"}
                    fill={tick === 1.65 ? "#9e3814" : "#3f3f3c"}
                  >
                    {tick.toFixed(2)}s
                  </text>
                </g>
              );
            })}

            {/* Track lanes */}
            {tracks.map((track) => (
              <g key={track.title}>
                <text
                  x="16"
                  y={track.y + 15}
                  fontFamily={VAPOR_FONT_FAMILY}
                  fontSize="11"
                  fontWeight="700"
                  fill="#141414"
                >
                  {track.title}
                </text>
                <text
                  x="16"
                  y={track.y + 31}
                  fontFamily={VAPOR_FONT_FAMILY}
                  fontSize="9.5"
                  fill="#3f3f3c"
                >
                  {track.sub}
                </text>

                <line
                  x1={timeLeft}
                  y1={track.y + 20}
                  x2={timeRight}
                  y2={track.y + 20}
                  stroke="#cfcec7"
                  strokeWidth="1"
                />

                {track.segments.map((seg) => {
                  const sx = tx(seg.s);
                  const sw = Math.max(4, tx(seg.e) - sx);
                  const overlapsPhase =
                    phaseId === "all" ||
                    (seg.e > activePhase.startS + 0.001 &&
                      seg.s < activePhase.endS - 0.001);
                  return (
                    <g
                      key={`${track.title}-${seg.s}`}
                      opacity={overlapsPhase ? 1 : 0.56}
                    >
                      <rect
                        x={sx}
                        y={track.y + 4}
                        width={sw}
                        height="32"
                        rx="4"
                        fill={seg.fill}
                        stroke={seg.stroke}
                        strokeWidth="1.4"
                      />
                      <text
                        x={sx + sw / 2}
                        y={track.y + 24}
                        textAnchor="middle"
                        fontFamily={VAPOR_FONT_FAMILY}
                        fontSize="9.2"
                        fontWeight="600"
                        fill={seg.ink}
                      >
                        {seg.label}
                      </text>
                    </g>
                  );
                })}
              </g>
            ))}

            {/* Atomic SwapEpoch vertical fence */}
            <line
              x1={tx(1.65)}
              y1="34"
              x2={tx(1.65)}
              y2="404"
              stroke="#9e3814"
              strokeWidth="1.8"
            />
            <text
              x={tx(1.65) - 6}
              y="421"
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize="10"
              fontWeight="700"
              fill="#9e3814"
            >
              Atomic CommitInPlaceSwap fence (t = 1.65s) →
            </text>
          </svg>
        </div>

        <div
          className="vb-detail-card"
          aria-live="polite"
          style={{ marginTop: "12px" }}
        >
          <div className="vb-receipt-head">
            <h4>{activePhase.title}</h4>
            <span className="vb-status-pill" data-tone="err">
              {activePhase.windowLabel}
            </span>
          </div>
          <p>{activePhase.detail}</p>
          <p style={{ marginBottom: 0 }}>
            <strong>Verified guard:</strong> <code>{activePhase.invariant}</code>
          </p>
        </div>
      </div>

      <figcaption className="vb-fig-cap">
        Illustrative wall-clock trace under Pace::default() (crates/vapor/src/autopilot.rs
        and crates/vapor/src/swap.rs at vapor@c5f2c86) rotating claude:personal to
        claude:work inside a live Rex pane. Cross-provider fallback (Claude Code
        to Codex) runs the identical five-lane state machine over the 20-turn
        handoff bundle.
      </figcaption>
    </figure>
  );
}
