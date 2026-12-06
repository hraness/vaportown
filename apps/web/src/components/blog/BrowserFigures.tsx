import { useState, type CSSProperties, type KeyboardEvent } from "react";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";

type ArchitectureId =
  | "vapor-browser"
  | "cli-cdp"
  | "nested-llm"
  | "cloud-fleet"
  | "mcp-protocol"
  | "pixel-cua"
  | "light-engine";

interface ArchitectureNode {
  readonly id: ArchitectureId;
  readonly chipLabel: string;
  readonly shortTitle: string;
  readonly toolsLabel: string;
  readonly categoryNumber: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly stroke: string;
  readonly fill: string;
  readonly ink: string;
  readonly strengths: string;
  readonly failureMode: string;
  readonly schemaTax: string;
  readonly stepTokens: string;
  readonly actionLatency: string;
  readonly footprint: string;
}

const ARCHITECTURES: readonly ArchitectureNode[] = [
  {
    id: "vapor-browser",
    chipLabel: "Vapor Browser (v0.6.0)",
    shortTitle: "vapor-browser v0.6.0",
    toolsLabel: "WKWebView · UUIDv5 · CAS",
    categoryNumber: "Target architecture",
    x: 662,
    y: 56,
    w: 210,
    h: 54,
    stroke: "#245c4f",
    fill: "#e2ece9",
    ink: "#245c4f",
    strengths:
      "Concurrent sign-in sharing across Claude Code, Codex, and Antigravity; stamps data-vapor-ref on DOM nodes and enforces --epoch CAS; zero personal Chrome cookies in process.",
    failureMode:
      "Apple silicon macOS 14+ WebKit only; cannot load Chrome extensions, Blink DevTools CPU flamecharts, or Google OAuth flows that reject embedded web views.",
    schemaTax: "0 tok (CLI) / ~1.4K (MCP)",
    stepTokens: "200 to 800 tok",
    actionLatency: "35 to 110 ms",
    footprint: "7.3 MB .app (2.7 MB .zip)",
  },
  {
    id: "cli-cdp",
    chipLabel: "1. CLI + CDP refs",
    shortTitle: "1. CLI + CDP @eN",
    toolsLabel: "vercel-labs/agent-browser",
    categoryNumber: "Category 1",
    x: 552,
    y: 174,
    w: 196,
    h: 50,
    stroke: "#1f5662",
    fill: "#e3ecef",
    ink: "#1f5662",
    strengths:
      "Demonstrated that a shell CLI with short @eN references cuts context burn by an order of magnitude versus unpruned MCP accessibility dumps, and runs natively on Linux.",
    failureMode:
      "No --epoch Compare-And-Swap fence across interleaved snapshots or navigations, ~450 to 730 MB Chromium install, leaked .sock files on timeouts, and no native handoff window.",
    schemaTax: "0 tok (CLI)",
    stepTokens: "300 to 950 tok",
    actionLatency: "120 to 320 ms",
    footprint: "~450 to 730 MB Chromium",
  },
  {
    id: "nested-llm",
    chipLabel: "2. Nested LLM loops",
    shortTitle: "2. Nested LLM loops",
    toolsLabel: "browser-use · Stagehand",
    categoryNumber: "Category 2",
    x: 432,
    y: 304,
    w: 206,
    h: 50,
    stroke: "#3f3f3c",
    fill: "#e6e6e3",
    ink: "#141414",
    strengths:
      "Practical inside standalone Python or Node backend workers where no outer coding agent exists to plan browser actions.",
    failureMode:
      "Two models compete for control when called by Claude Code or Codex, burning 5,000 to 25,000+ tokens and 1.5 to 5 seconds of inner-model latency per step.",
    schemaTax: "0 to 1.2K tok",
    stepTokens: "5,000 to 25,000+ tok",
    actionLatency: "1,500 to 5,000 ms",
    footprint: "500+ MB Python + Chromium",
  },
  {
    id: "cloud-fleet",
    chipLabel: "3. Cloud fleets",
    shortTitle: "3. Cloud fleets",
    toolsLabel: "Browserbase · Steel · Anchor",
    categoryNumber: "Category 3",
    x: 194,
    y: 206,
    w: 210,
    h: 50,
    stroke: "#1f5662",
    fill: "#e3ecef",
    ink: "#1f5662",
    strengths:
      "Built for 100 to 1,000+ parallel headless scraping or QA sessions in serverless production backends without managing host machines.",
    failureMode:
      "2.5 to 3.6 s cold starts plus WAN RTT, datacenter IP bot walls needing $8 to $10/GB proxies, no direct localhost:3000 without tunnels, and third-party cookie storage.",
    schemaTax: "0 to 3.5K tok",
    stepTokens: "1,200 to 25,000 tok",
    actionLatency: "1,800 to 5,200 ms",
    footprint: "~65 MB SDK + cloud VM",
  },
  {
    id: "mcp-protocol",
    chipLabel: "4. MCP protocol",
    shortTitle: "4. MCP protocol drivers",
    toolsLabel: "Playwright · DevTools MCP",
    categoryNumber: "Category 4",
    x: 426,
    y: 232,
    w: 210,
    h: 50,
    stroke: "#9e3814",
    fill: "#f5e6df",
    ink: "#9e3814",
    strengths:
      "Purpose-built for Chrome DevTools CPU and heap flamecharts, browser extension debugging, and cross-browser Playwright CI test generation.",
    failureMode:
      "3,000 to 8,000+ turn-1 schema tokens, 3,800 to 100,000+ tokens per ARIA dump on dense consoles, and Chrome profile trade-offs (personal cookie exposure vs 1-process lock).",
    schemaTax: "3,000 to 8,000+ tok",
    stepTokens: "3,800 to 100,000+ tok",
    actionLatency: "180 to 450 ms",
    footprint: "~450 to 730 MB Chromium",
  },
  {
    id: "pixel-cua",
    chipLabel: "5. CUA VLMs & ext",
    shortTitle: "5. CUA VLMs & extensions",
    toolsLabel: "Operator · Claude ext · Skyvern",
    categoryNumber: "Category 5",
    x: 204,
    y: 342,
    w: 214,
    h: 50,
    stroke: "#3f3f3c",
    fill: "#e6e6e3",
    ink: "#141414",
    strengths:
      "Pixel CUA loops drive canvas-only apps and OS dialogs, while Skyvern pairs Playwright DOM inspection with Set-of-Mark VLM reasoning.",
    failureMode:
      "3 to 15 s VLM round-trips per step; pixel CUA drifts on scroll/Retina and misses HTTP 502 logs; Claude in Chrome shares personal cookies and locks to Anthropic accounts.",
    schemaTax: "1,500 to 4,000 tok",
    stepTokens: "3,000 to 12,000 tok",
    actionLatency: "3,000 to 15,000 ms",
    footprint: "~450 MB host Chrome / VM",
  },
  {
    id: "light-engine",
    chipLabel: "6. Stateless light",
    shortTitle: "6. Light DOM engines",
    toolsLabel: "Lightpanda (Zig + V8)",
    categoryNumber: "Category 6",
    x: 662,
    y: 232,
    w: 210,
    h: 50,
    stroke: "#1f5662",
    fill: "#e3ecef",
    ink: "#1f5662",
    strengths:
      "30 to 50 MB memory footprint and sub-100 ms startup for stateless text extraction pipelines on memory-constrained Linux servers.",
    failureMode:
      "No pixel or GPU paint pipeline (no CSS layout geometry, <canvas>, or WebGL), partial Web API coverage, and cannot open a window for you to complete 2FA or SSO.",
    schemaTax: "Depends on client",
    stepTokens: "400 to 4,000 tok",
    actionLatency: "40 to 160 ms",
    footprint: "30 to 50 MB binary",
  },
];

const DETAIL_CARD_STYLE: CSSProperties = {
  marginTop: "14px",
  padding: "14px 16px",
  border: "1px solid rgba(20, 20, 20, 0.16)",
  borderRadius: "6px",
  background: "rgba(255, 255, 255, 0.56)",
  color: "#141414",
};

const METRIC_STRIP_STYLE: CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 165px), 1fr))",
  gap: "10px",
  marginTop: "12px",
  paddingTop: "10px",
  borderTop: "1px solid rgba(20, 20, 20, 0.12)",
};

export function AgentBrowserMarketMapFigure() {
  const [selected, setSelected] = useState<ArchitectureId | "all">("all");

  const inspected: ArchitectureNode =
    ARCHITECTURES.find((item) => item.id === selected) ?? ARCHITECTURES[0]!;

  function handleNodeKey(event: KeyboardEvent<SVGGElement>, id: ArchitectureId) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSelected((prev) => (prev === id ? "all" : id));
    }
  }

  return (
    <figure className="vb-figure" id="fig-agent-browser-market-map">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <div className="vb-fig-kicker">Figure 1 · 2026 architecture map</div>
          <h3 className="vb-fig-title">
            Session residency versus control-plane state safety across six browser categories
          </h3>
          <p className="vb-fig-sub">
            Select a category chip or click any plotted node to inspect its strengths, failure mode under concurrent coding agents, and per-step cost profile.
          </p>
        </div>
        <div className="vb-fig-reading">
          <strong>200 to 800</strong>
          <span>tokens per @eN snapshot</span>
        </div>
      </div>

      <div
        className="vb-controls"
        role="toolbar"
        aria-label="Filter agent browser architecture categories"
      >
        <button
          type="button"
          className="vb-chip"
          aria-pressed={selected === "all"}
          onClick={() => setSelected("all")}
        >
          All 6 categories + Vapor Browser
        </button>
        {ARCHITECTURES.map((arch) => (
          <button
            key={arch.id}
            type="button"
            className="vb-chip"
            aria-pressed={selected === arch.id}
            onClick={() => setSelected(arch.id)}
          >
            {arch.chipLabel}
          </button>
        ))}
      </div>

      <div className="vb-fig-body">
        <div className="vb-scroll">
          <svg
            viewBox="0 0 900 472"
            role="img"
            aria-label="Two-dimensional architecture map plotting session and network residency on the horizontal axis against control plane and state safety on the vertical axis"
            style={{
              width: "100%",
              minWidth: "740px",
              height: "auto",
              display: "block",
            }}
          >
            {/* Plot background: x=182..884 (3 columns of 234px), y=40..412 (3 rows of 124px) */}
            <rect
              x={182}
              y={40}
              width={702}
              height={372}
              fill="#f7f7f4"
              stroke="#141414"
              strokeOpacity={0.22}
              strokeWidth={1}
            />

            {/* Target top-right zone tint */}
            <rect
              x={650}
              y={40}
              width={234}
              height={124}
              fill="#e2ece9"
              fillOpacity={0.55}
            />

            {/* 3x3 Grid dividers */}
            <line
              x1={416}
              y1={40}
              x2={416}
              y2={412}
              stroke="#141414"
              strokeOpacity={0.16}
              strokeDasharray="4 4"
            />
            <line
              x1={650}
              y1={40}
              x2={650}
              y2={412}
              stroke="#141414"
              strokeOpacity={0.16}
              strokeDasharray="4 4"
            />
            <line
              x1={182}
              y1={164}
              x2={884}
              y2={164}
              stroke="#141414"
              strokeOpacity={0.16}
              strokeDasharray="4 4"
            />
            <line
              x1={182}
              y1={288}
              x2={884}
              y2={288}
              stroke="#141414"
              strokeOpacity={0.16}
              strokeDasharray="4 4"
            />

            {/* Column headers (sentence case) */}
            <text
              x={299}
              y={25}
              textAnchor="middle"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="#3f3f3c"
            >
              Remote cloud datacenter
            </text>
            <text
              x={533}
              y={25}
              textAnchor="middle"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="#3f3f3c"
            >
              Personal Chrome / locked clone
            </text>
            <text
              x={767}
              y={25}
              textAnchor="middle"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="#245c4f"
            >
              Local multi-agent daemon
            </text>

            {/* Row labels (Y axis zones) */}
            <text
              x={170}
              y={90}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="#245c4f"
            >
              Epoch-guarded CLI
            </text>
            <text
              x={170}
              y={106}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10}
              fill="#3f3f3c"
            >
              + native handoff
            </text>
            <text
              x={170}
              y={121}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9.5}
              fill="#3f3f3c"
            >
              (200 to 800 tok/step)
            </text>

            <text
              x={170}
              y={216}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="#141414"
            >
              Unguarded ARIA
            </text>
            <text
              x={170}
              y={232}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10}
              fill="#3f3f3c"
            >
              or ref protocol
            </text>
            <text
              x={170}
              y={247}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9.5}
              fill="#3f3f3c"
            >
              (no DOM epoch CAS)
            </text>

            <text
              x={170}
              y={340}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="#141414"
            >
              VLM / pixel loop
            </text>
            <text
              x={170}
              y={356}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10}
              fill="#3f3f3c"
            >
              or nested inner LLM
            </text>
            <text
              x={170}
              y={371}
              textAnchor="end"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9.5}
              fill="#3f3f3c"
            >
              (1.5 to 15 s / action)
            </text>

            {/* Non-overlapping column zone annotations */}
            <text
              x={192}
              y={56}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9}
              fill="#3f3f3c"
            >
              Datacenter IP + WAN RTT + no localhost
            </text>
            <text
              x={426}
              y={56}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9}
              fill="#3f3f3c"
            >
              Cookie exposure vs 1-process lock
            </text>
            <text
              x={660}
              y={402}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9}
              fill="#3f3f3c"
            >
              Residential IP + direct localhost:3000
            </text>

            {/* Plotted architecture boxes (WCAG >= 4.5:1 even when unselected) */}
            {ARCHITECTURES.map((node) => {
              const isSelected = selected === node.id;
              const isDimmed = selected !== "all" && !isSelected;
              const isVapor = node.id === "vapor-browser";
              const rectFill = isDimmed ? "#efefec" : node.fill;
              const rectStroke = isDimmed ? "#767671" : node.stroke;
              const titleInk = isDimmed ? "#52524e" : node.ink;
              const subInk = isDimmed ? "#52524e" : "#3f3f3c";

              return (
                <g
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  aria-label={`${node.shortTitle}: ${node.toolsLabel}`}
                  onClick={() =>
                    setSelected((prev) => (prev === node.id ? "all" : node.id))
                  }
                  onKeyDown={(event) => handleNodeKey(event, node.id)}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.w}
                    height={node.h}
                    rx={6}
                    fill={rectFill}
                    stroke={rectStroke}
                    strokeWidth={isSelected || (selected === "all" && isVapor) ? 2.2 : 1.25}
                  />
                  <circle
                    cx={node.x + 13}
                    cy={node.y + 18}
                    r={3.8}
                    fill={rectStroke}
                  />
                  <text
                    x={node.x + 23}
                    y={node.y + 22}
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize={11}
                    fontWeight={700}
                    fill={titleInk}
                  >
                    {node.shortTitle}
                  </text>
                  <text
                    x={node.x + 13}
                    y={node.y + 39}
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize={9.5}
                    fill={subInk}
                  >
                    {node.toolsLabel}
                  </text>
                </g>
              );
            })}

            {/* Axis titles centered inside plot width */}
            <text
              x={533}
              y={438}
              textAnchor="middle"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="#141414"
            >
              X-axis: Session residency (cloud VM -&gt; personal or locked Chrome -&gt; local multi-agent daemon)
            </text>
            <text
              x={533}
              y={456}
              textAnchor="middle"
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9.8}
              fill="#3f3f3c"
            >
              Y-axis: State safety (VLM / inner-LLM loop -&gt; unguarded ARIA or refs -&gt; DOM ref + epoch CAS)
            </text>
          </svg>
        </div>

        <div style={DETAIL_CARD_STYLE} aria-live="polite">
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: "6px 12px",
              marginBottom: "8px",
            }}
          >
            <strong style={{ fontSize: "13px", color: "#141414" }}>
              {inspected.categoryNumber} · {inspected.shortTitle} ({inspected.toolsLabel})
            </strong>
            <span style={{ fontSize: "11.5px", color: "#3f3f3c" }}>
              {selected === "all"
                ? "Default reference card (click any node to inspect)"
                : "Filtered selection active"}
            </span>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))",
              gap: "10px 18px",
              fontSize: "12.5px",
              lineHeight: 1.55,
            }}
          >
            <div>
              <div style={{ fontWeight: 700, color: "#245c4f", marginBottom: "2px" }}>
                Where it excels
              </div>
              <div style={{ color: "#141414" }}>{inspected.strengths}</div>
            </div>
            <div>
              <div style={{ fontWeight: 700, color: "#9e3814", marginBottom: "2px" }}>
                Multi-agent failure mode
              </div>
              <div style={{ color: "#141414" }}>{inspected.failureMode}</div>
            </div>
          </div>
          <div style={METRIC_STRIP_STYLE}>
            <div>
              <div style={{ fontSize: "10.5px", color: "#3f3f3c" }}>Turn-1 schema tax</div>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "#141414" }}>
                {inspected.schemaTax}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "10.5px", color: "#3f3f3c" }}>Tokens per observation</div>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "#141414" }}>
                {inspected.stepTokens}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "10.5px", color: "#3f3f3c" }}>Tool-call wall time</div>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "#141414" }}>
                {inspected.actionLatency}
              </div>
            </div>
            <div>
              <div style={{ fontWeight: 400, fontSize: "10.5px", color: "#3f3f3c" }}>
                Local disk footprint
              </div>
              <div style={{ fontSize: "12px", fontWeight: 700, color: "#141414" }}>
                {inspected.footprint}
              </div>
            </div>
          </div>
        </div>
      </div>

      <figcaption className="vb-fig-cap">
        Positions reflect architectural mechanics across session residency (horizontal) and DOM action safety (vertical). Token, tool-call wall time, and footprint intervals correspond to local developer loops driving authenticated web apps in December 2026.
      </figcaption>
    </figure>
  );
}

type BenchmarkFocus = "all" | "tokens" | "latency" | "footprint" | "safety";

const TOKENS_AXIS_MAX_K = 180;
const LATENCY_AXIS_MAX_MS = 15000;
const FOOTPRINT_AXIS_MAX_MB = 730;

interface BenchmarkRow {
  readonly id: string;
  readonly name: string;
  readonly sublabel: string;
  readonly tokensRangeK: readonly [number, number];
  readonly tokensLabel: string;
  readonly latencyRangeMs: readonly [number, number];
  readonly latencyLabel: string;
  readonly footprintRangeMb: readonly [number, number];
  readonly footprintLabel: string;
  readonly staleGuard: string;
  readonly staleSafe: boolean;
  readonly swapSurvival: string;
  readonly swapSafe: boolean;
  readonly isVapor?: boolean;
}

const BENCHMARK_ROWS: readonly BenchmarkRow[] = [
  {
    id: "playwright-mcp",
    name: "Playwright MCP",
    sublabel: "MCP + ARIA snapshots",
    tokensRangeK: [48, 120],
    tokensLabel: "48K to 120K+ tok",
    latencyRangeMs: [180, 450],
    latencyLabel: "180 to 450 ms",
    footprintRangeMb: [450, 730],
    footprintLabel: "~450 to 730 MB",
    staleGuard: "Unchecked ref",
    staleSafe: false,
    swapSurvival: "1-process lock",
    swapSafe: false,
  },
  {
    id: "agent-browser",
    name: "agent-browser",
    sublabel: "CLI + CDP @eN wrapper",
    tokensRangeK: [4.5, 8.5],
    tokensLabel: "4.5K to 8.5K tok",
    latencyRangeMs: [120, 320],
    latencyLabel: "120 to 320 ms",
    footprintRangeMb: [450, 730],
    footprintLabel: "~450 to 730 MB",
    staleGuard: "No --epoch CAS",
    staleSafe: false,
    swapSurvival: "No handoff UI",
    swapSafe: false,
  },
  {
    id: "browserbase-stagehand",
    name: "Browserbase + Stagehand",
    sublabel: "Cloud VM + inner LLM",
    tokensRangeK: [65, 180],
    tokensLabel: "65K to 180K tok",
    latencyRangeMs: [1800, 5200],
    latencyLabel: "1,800 to 5,200 ms",
    footprintRangeMb: [65, 65],
    footprintLabel: "~65 MB + cloud VM",
    staleGuard: "Inner LLM retry",
    staleSafe: false,
    swapSurvival: "Tunnel + vault",
    swapSafe: false,
  },
  {
    id: "claude-chrome-cua",
    name: "Claude in Chrome / CUA",
    sublabel: "Extension / VLM (x, y)",
    tokensRangeK: [32, 90],
    tokensLabel: "32K to 90K tok",
    latencyRangeMs: [3000, 15000],
    latencyLabel: "3,000 to 15,000 ms",
    footprintRangeMb: [450, 450],
    footprintLabel: "~450 MB host app",
    staleGuard: "Unchecked (x, y)",
    staleSafe: false,
    swapSurvival: "Vendor-locked",
    swapSafe: false,
  },
  {
    id: "vapor-browser",
    name: "vapor-browser v0.6.0",
    sublabel: "CLI @eN + WKWebView",
    tokensRangeK: [3.8, 6.8],
    tokensLabel: "3.8K to 6.8K tok",
    latencyRangeMs: [35, 110],
    latencyLabel: "35 to 110 ms",
    footprintRangeMb: [7.3, 7.3],
    footprintLabel: "7.3 MB .app",
    staleGuard: "DOM ref + CAS",
    staleSafe: true,
    swapSurvival: "UUIDv5 + ⌘↩",
    swapSafe: true,
    isVapor: true,
  },
];

function linearPx(value: number, axisMax: number, trackWidth: number): number {
  const raw = (Math.min(value, axisMax) / axisMax) * trackWidth;
  return Math.max(2, Math.round(raw));
}

const FOCUS_DESCRIPTIONS: Readonly<Record<BenchmarkFocus, string>> = {
  all: "Analytical 10-step staging budget: 1 SSO/2FA sign-in, 3 navigations, 3 input fills, 4 clicks (including 1 in-place 48 px banner shift and 1 concurrent snapshot epoch bump), 1 HTTP 502 log check, and 1 mid-run subscription swap from Claude Code to Codex.",
  tokens:
    "Context tokens sum documented turn-1 MCP schemas or CLI skill text plus 10 page observations. Unpruned ARIA dumps (playwright-mcp issue #889) and nested Stagehand inner-LLM prompts consume 8x to 25x more context than compact @eN CLI snapshots.",
  latency:
    "Tool-call wall time measures IPC from tool invocation to returned result on loopback/staging, excluding outer coding-agent thinking and network page loads. Cloud stacks add 2.5 to 3.6 s session cold starts plus inner-LLM calls; VLM loops add 3 to 15 s per step.",
  footprint:
    "Local disk footprint measures binaries installed on the developer Mac. Vapor Browser v0.6.0 ships a 7.3 MB .app bundle (2.8 MB daemon, 1.1 MB QuickJS worker, and Sparkle; 2.7 MB notarized .zip) linking macOS system WebKit.framework rather than a 450 to 730 MB Chromium bundle.",
  safety:
    "vapor-browser stamps data-vapor-ref onto live DOM nodes (preventing 48 px banner shifts from hitting neighboring buttons) and checks --epoch Compare-And-Swap in BrowserSessionLedger (rejecting clicks after interleaved navigations or snapshots), while UUIDv5 stores survive vendor swaps.",
};

export function StagingVerificationBenchmarkFigure() {
  const [focus, setFocus] = useState<BenchmarkFocus>("all");

  const isColActive = (col: Exclude<BenchmarkFocus, "all">) =>
    focus === "all" || focus === col;

  return (
    <figure className="vb-figure" id="fig-staging-verification-benchmark">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <div className="vb-fig-kicker">Figure 2 · Small-multiples workload model</div>
          <h3 className="vb-fig-title">
            Ten-step staging verification budget across five browser stacks
          </h3>
          <p className="vb-fig-sub">
            Linearly scaled comparison of cumulative context tokens, tool-call wall time, local binary footprint, DOM shift and epoch safety, and 2FA survival across a subscription swap.
          </p>
        </div>
        <div className="vb-fig-reading">
          <strong>35 to 110 ms</strong>
          <span>loopback tool wall time</span>
        </div>
      </div>

      <div
        className="vb-controls"
        role="toolbar"
        aria-label="Highlight workload model dimension"
      >
        <button
          type="button"
          className="vb-chip"
          aria-pressed={focus === "all"}
          onClick={() => setFocus("all")}
        >
          All 5 dimensions
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={focus === "tokens"}
          onClick={() => setFocus("tokens")}
        >
          Context tokens
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={focus === "latency"}
          onClick={() => setFocus("latency")}
        >
          Tool wall time
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={focus === "footprint"}
          onClick={() => setFocus("footprint")}
        >
          Disk footprint
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={focus === "safety"}
          onClick={() => setFocus("safety")}
        >
          DOM race &amp; 2FA swap
        </button>
      </div>

      <div className="vb-fig-body">
        <div className="vb-scroll">
          <svg
            viewBox="0 0 948 366"
            role="img"
            aria-label="Small-multiples chart comparing Playwright MCP, agent-browser, Browserbase plus Stagehand, Claude in Chrome or CUA, and vapor-browser across five linearly scaled operational dimensions"
            style={{
              width: "100%",
              minWidth: "780px",
              height: "auto",
              display: "block",
            }}
          >
            <rect
              x={0}
              y={0}
              width={948}
              height={366}
              fill="#f7f7f4"
              stroke="#141414"
              strokeOpacity={0.2}
              strokeWidth={1}
            />

            {/* Header band */}
            <rect x={1} y={1} width={946} height={48} fill="#eaeae6" />
            <line
              x1={0}
              y1={49}
              x2={948}
              y2={49}
              stroke="#141414"
              strokeOpacity={0.22}
            />

            <text
              x={16}
              y={23}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={10.5}
              fontWeight={700}
              fill="#141414"
            >
              Browser stack
            </text>
            <text
              x={16}
              y={38}
              fontFamily={VAPOR_FONT_FAMILY}
              fontSize={9.5}
              fill="#3f3f3c"
            >
              Control transport
            </text>

            <g>
              <text
                x={208}
                y={23}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={10.5}
                fontWeight={700}
                fill={isColActive("tokens") ? "#141414" : "#52524e"}
              >
                10-step context
              </text>
              <text
                x={208}
                y={38}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={9.5}
                fill={isColActive("tokens") ? "#3f3f3c" : "#52524e"}
              >
                0 to 180K tok scale
              </text>
            </g>

            <g>
              <text
                x={376}
                y={23}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={10.5}
                fontWeight={700}
                fill={isColActive("latency") ? "#141414" : "#52524e"}
              >
                Tool wall time
              </text>
              <text
                x={376}
                y={38}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={9.5}
                fill={isColActive("latency") ? "#3f3f3c" : "#52524e"}
              >
                0 to 15,000 ms scale
              </text>
            </g>

            <g>
              <text
                x={544}
                y={23}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={10.5}
                fontWeight={700}
                fill={isColActive("footprint") ? "#141414" : "#52524e"}
              >
                Disk footprint
              </text>
              <text
                x={544}
                y={38}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={9.5}
                fill={isColActive("footprint") ? "#3f3f3c" : "#52524e"}
              >
                0 to 730 MB scale
              </text>
            </g>

            <g>
              <text
                x={690}
                y={23}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={10.5}
                fontWeight={700}
                fill={isColActive("safety") ? "#141414" : "#52524e"}
              >
                Stale-DOM guard
              </text>
              <text
                x={690}
                y={38}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={9.5}
                fill={isColActive("safety") ? "#3f3f3c" : "#52524e"}
              >
                DOM shift / epoch
              </text>

              <text
                x={818}
                y={23}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={10.5}
                fontWeight={700}
                fill={isColActive("safety") ? "#141414" : "#52524e"}
              >
                2FA swap survival
              </text>
              <text
                x={818}
                y={38}
                fontFamily={VAPOR_FONT_FAMILY}
                fontSize={9.5}
                fill={isColActive("safety") ? "#3f3f3c" : "#52524e"}
              >
                Claude -&gt; Codex
              </text>
            </g>

            {BENCHMARK_ROWS.map((row, idx) => {
              const rowTop = 50 + idx * 63;
              const trackColor = "#e4e4df";
              const tokW = 148;
              const latW = 148;
              const diskW = 130;

              const tokMinPx = linearPx(row.tokensRangeK[0], TOKENS_AXIS_MAX_K, tokW);
              const tokMaxPx = linearPx(row.tokensRangeK[1], TOKENS_AXIS_MAX_K, tokW);
              const latMinPx = linearPx(row.latencyRangeMs[0], LATENCY_AXIS_MAX_MS, latW);
              const latMaxPx = linearPx(row.latencyRangeMs[1], LATENCY_AXIS_MAX_MS, latW);
              const diskMinPx = linearPx(row.footprintRangeMb[0], FOOTPRINT_AXIS_MAX_MB, diskW);
              const diskMaxPx = linearPx(row.footprintRangeMb[1], FOOTPRINT_AXIS_MAX_MB, diskW);

              const activeFill = row.isVapor ? "#245c4f" : "#9e3814";
              const activeRangeFill = row.isVapor ? "#8ab5aa" : "#d9a28d";
              const mutedBarFill = "#767671";
              const mutedRangeFill = "#bcbcb6";

              return (
                <g key={row.id}>
                  {row.isVapor && (
                    <rect
                      x={1}
                      y={rowTop}
                      width={946}
                      height={62}
                      fill="#e2ece9"
                      fillOpacity={0.55}
                    />
                  )}
                  {idx > 0 && (
                    <line
                      x1={0}
                      y1={rowTop}
                      x2={948}
                      y2={rowTop}
                      stroke="#141414"
                      strokeOpacity={0.12}
                    />
                  )}

                  {/* Row label */}
                  <text
                    x={16}
                    y={rowTop + 26}
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize={11.5}
                    fontWeight={700}
                    fill={row.isVapor ? "#245c4f" : "#141414"}
                  >
                    {row.name}
                  </text>
                  <text
                    x={16}
                    y={rowTop + 44}
                    fontFamily={VAPOR_FONT_FAMILY}
                    fontSize={9.8}
                    fill="#3f3f3c"
                  >
                    {row.sublabel}
                  </text>

                  {/* Col 1: Tokens (Lie Factor = 1.0 against 180K max) */}
                  <g>
                    <rect
                      x={208}
                      y={rowTop + 15}
                      width={tokW}
                      height={10}
                      rx={2}
                      fill={trackColor}
                    />
                    <rect
                      x={208}
                      y={rowTop + 15}
                      width={tokMaxPx}
                      height={10}
                      rx={2}
                      fill={isColActive("tokens") ? activeRangeFill : mutedRangeFill}
                    />
                    <rect
                      x={208}
                      y={rowTop + 15}
                      width={tokMinPx}
                      height={10}
                      rx={2}
                      fill={isColActive("tokens") ? activeFill : mutedBarFill}
                    />
                    <text
                      x={208}
                      y={rowTop + 44}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={10.5}
                      fontWeight={row.isVapor ? 700 : 500}
                      fill={
                        !isColActive("tokens")
                          ? "#52524e"
                          : row.isVapor
                            ? "#245c4f"
                            : "#141414"
                      }
                    >
                      {row.tokensLabel}
                    </text>
                  </g>

                  {/* Col 2: Tool wall time (Lie Factor = 1.0 against 15,000 ms max) */}
                  <g>
                    <rect
                      x={376}
                      y={rowTop + 15}
                      width={latW}
                      height={10}
                      rx={2}
                      fill={trackColor}
                    />
                    <rect
                      x={376}
                      y={rowTop + 15}
                      width={latMaxPx}
                      height={10}
                      rx={2}
                      fill={isColActive("latency") ? activeRangeFill : mutedRangeFill}
                    />
                    <rect
                      x={376}
                      y={rowTop + 15}
                      width={latMinPx}
                      height={10}
                      rx={2}
                      fill={isColActive("latency") ? activeFill : mutedBarFill}
                    />
                    <text
                      x={376}
                      y={rowTop + 44}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={10.5}
                      fontWeight={row.isVapor ? 700 : 500}
                      fill={
                        !isColActive("latency")
                          ? "#52524e"
                          : row.isVapor
                            ? "#245c4f"
                            : "#141414"
                      }
                    >
                      {row.latencyLabel}
                    </text>
                  </g>

                  {/* Col 3: Disk footprint (Lie Factor = 1.0 against 730 MB max) */}
                  <g>
                    <rect
                      x={544}
                      y={rowTop + 15}
                      width={diskW}
                      height={10}
                      rx={2}
                      fill={trackColor}
                    />
                    <rect
                      x={544}
                      y={rowTop + 15}
                      width={diskMaxPx}
                      height={10}
                      rx={2}
                      fill={isColActive("footprint") ? activeRangeFill : mutedRangeFill}
                    />
                    <rect
                      x={544}
                      y={rowTop + 15}
                      width={diskMinPx}
                      height={10}
                      rx={2}
                      fill={isColActive("footprint") ? activeFill : mutedBarFill}
                    />
                    <text
                      x={544}
                      y={rowTop + 44}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={10.5}
                      fontWeight={row.isVapor ? 700 : 500}
                      fill={
                        !isColActive("footprint")
                          ? "#52524e"
                          : row.isVapor
                            ? "#245c4f"
                            : "#141414"
                      }
                    >
                      {row.footprintLabel}
                    </text>
                  </g>

                  {/* Col 4 & 5: Safety & Handoff badges */}
                  <g>
                    <rect
                      x={690}
                      y={rowTop + 16}
                      width={114}
                      height={28}
                      rx={4}
                      fill={
                        !isColActive("safety")
                          ? "#efefec"
                          : row.staleSafe
                            ? "#e2ece9"
                            : "#f5e6df"
                      }
                      stroke={
                        !isColActive("safety")
                          ? "#767671"
                          : row.staleSafe
                            ? "#245c4f"
                            : "#9e3814"
                      }
                      strokeWidth={1.1}
                    />
                    <text
                      x={747}
                      y={rowTop + 34}
                      textAnchor="middle"
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.6}
                      fontWeight={700}
                      fill={
                        !isColActive("safety")
                          ? "#52524e"
                          : row.staleSafe
                            ? "#245c4f"
                            : "#9e3814"
                      }
                    >
                      {row.staleGuard}
                    </text>

                    <rect
                      x={818}
                      y={rowTop + 16}
                      width={114}
                      height={28}
                      rx={4}
                      fill={
                        !isColActive("safety")
                          ? "#efefec"
                          : row.swapSafe
                            ? "#e2ece9"
                            : "#eaeae6"
                      }
                      stroke={
                        !isColActive("safety")
                          ? "#767671"
                          : row.swapSafe
                            ? "#245c4f"
                            : "#3f3f3c"
                      }
                      strokeWidth={1.1}
                    />
                    <text
                      x={875}
                      y={rowTop + 34}
                      textAnchor="middle"
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.6}
                      fontWeight={700}
                      fill={
                        !isColActive("safety")
                          ? "#52524e"
                          : row.swapSafe
                            ? "#245c4f"
                            : "#3f3f3c"
                      }
                    >
                      {row.swapSurvival}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>
        </div>

        <div style={DETAIL_CARD_STYLE} aria-live="polite">
          <div style={{ fontSize: "12.5px", lineHeight: 1.55, color: "#141414" }}>
            {FOCUS_DESCRIPTIONS[focus]}
          </div>
        </div>
      </div>

      <figcaption className="vb-fig-cap">
        All bars use linear zero-origin scales (0 to 180K tokens, 0 to 15,000 ms tool-call wall time, and 0 to 730 MB local install size, with a 2 px minimum hairline for sub-2% values; dark fill marks the interval lower bound and lighter tint marks the upper bound).
      </figcaption>
    </figure>
  );
}

type MatrixFilter = "all" | "local" | "cloud-vision" | "tradeoffs";

interface MatrixColumn {
  readonly id: ArchitectureId;
  readonly header: string;
  readonly subheader: string;
  readonly group: "local" | "cloud-vision" | "vapor";
}

const MATRIX_COLUMNS: readonly MatrixColumn[] = [
  {
    id: "cli-cdp",
    header: "CLI + CDP refs",
    subheader: "agent-browser",
    group: "local",
  },
  {
    id: "nested-llm",
    header: "Nested LLM loops",
    subheader: "browser-use, Stagehand",
    group: "cloud-vision",
  },
  {
    id: "cloud-fleet",
    header: "Cloud fleets",
    subheader: "Browserbase, Steel, Anchor",
    group: "cloud-vision",
  },
  {
    id: "mcp-protocol",
    header: "MCP protocol",
    subheader: "Playwright & DevTools MCP",
    group: "local",
  },
  {
    id: "pixel-cua",
    header: "CUA VLMs & ext",
    subheader: "Operator, Claude ext, Skyvern",
    group: "cloud-vision",
  },
  {
    id: "light-engine",
    header: "Light DOM engines",
    subheader: "Lightpanda (Zig + V8)",
    group: "local",
  },
  {
    id: "vapor-browser",
    header: "Vapor Browser",
    subheader: "vapor-browser v0.6.0",
    group: "vapor",
  },
];

interface MatrixRow {
  readonly dimension: string;
  readonly isBuyerGuideRow?: boolean;
  readonly cells: Readonly<Record<ArchitectureId, string>>;
}

const MATRIX_ROWS: readonly MatrixRow[] = [
  {
    dimension: "Browser engine and host residency",
    cells: {
      "cli-cdp": "Local chrome-for-testing (Blink) via Node + Playwright daemon",
      "nested-llm": "Local or remote Chromium driven by Python or Node agent loop",
      "cloud-fleet": "Remote containerized Chromium VM in third-party datacenter",
      "mcp-protocol": "Local Chrome or Playwright Chromium over stdio/HTTP MCP",
      "pixel-cua": "Cloud desktop VM (Operator), DOM+SoM Playwright (Skyvern), or Chrome ext",
      "light-engine": "Local Zig DOM + V8 + libcurl process (no pixel paint)",
      "vapor-browser": "Local macOS WKWebView daemon (127.0.0.1:7846) + desktop app",
    },
  },
  {
    dimension: "Local disk footprint",
    cells: {
      "cli-cdp": "~450 to 730 MB Chromium bundle + Node runtime",
      "nested-llm": "500+ MB Python/Node + Playwright Chromium",
      "cloud-fleet": "~65 MB local SDK (1 GB+ container in cloud)",
      "mcp-protocol": "~450 to 730 MB Chromium + Node MCP server",
      "pixel-cua": "~450 MB host Chrome (or 0 MB local for cloud CUA)",
      "light-engine": "30 to 50 MB static binary",
      "vapor-browser": "7.3 MB .app (2.8 MB daemon + 1.1 MB worker + Sparkle; 2.7 MB .zip)",
    },
  },
  {
    dimension: "Turn-1 tool schema tax",
    cells: {
      "cli-cdp": "0 tokens (concise shell skill file)",
      "nested-llm": "0 to 1,200 tokens (SDK wrapper call)",
      "cloud-fleet": "0 to 3,500 tokens (SDK or hosted MCP)",
      "mcp-protocol": "3,000 to 8,000+ tokens (20 to 60 tool definitions)",
      "pixel-cua": "1,500 to 4,000 tokens (computer-use or extension tools)",
      "light-engine": "Depends on attached CDP or Playwright client",
      "vapor-browser": "0 tokens via CLI (68-line SKILL.md); 18 concise MCP tools",
    },
  },
  {
    dimension: "Tokens per page observation",
    cells: {
      "cli-cdp": "300 to 950 tokens (@eN interactive list)",
      "nested-llm": "5,000 to 25,000+ tokens (outer + inner LLM prompts)",
      "cloud-fleet": "1,200 to 25,000 tokens (ARIA or Stagehand inner loop)",
      "mcp-protocol": "3,800 to 100,000+ tokens (unpruned ARIA tree)",
      "pixel-cua": "3,000 to 12,000 tokens (viewport image tiles or SoM overlay)",
      "light-engine": "400 to 4,000 tokens (extracted HTML or text)",
      "vapor-browser": "200 to 800 tokens (@e1..@e150 + 1,000-char preview)",
    },
  },
  {
    dimension: "Tool-call wall time",
    cells: {
      "cli-cdp": "120 to 320 ms",
      "nested-llm": "1,500 to 5,000 ms (inner LLM round-trip)",
      "cloud-fleet": "2,500 to 3,600 ms cold start + WAN RTT per step",
      "mcp-protocol": "180 to 450 ms",
      "pixel-cua": "3,000 to 15,000 ms (screenshot + VLM + dispatch)",
      "light-engine": "40 to 160 ms",
      "vapor-browser": "35 to 110 ms over loopback HTTP",
    },
  },
  {
    dimension: "Stale-DOM and epoch safety",
    cells: {
      "cli-cdp": "No --epoch CAS; stale refs misclick across interleaved snapshots",
      "nested-llm": "Non-deterministic; inner LLM guesses recovery on next turn",
      "cloud-fleet": "None at protocol layer; relies on Playwright selector timeouts",
      "mcp-protocol": "None; accessibility ref lacks monotonic epoch Compare-And-Swap",
      "pixel-cua": "Pixel CUA drifts on scroll/Retina; Skyvern re-runs SoM VLM",
      "light-engine": "None; raw CDP node IDs invalidate without CAS fencing",
      "vapor-browser": "Live data-vapor-ref DOM attribute + TLA+-verified --epoch <N> CAS",
    },
  },
  {
    dimension: "Concurrent multi-agent sharing",
    cells: {
      "cli-cdp": "Collides on shared default session; leaks .sock on Ctrl-C",
      "nested-llm": "Single-process Chromium profile lock per agent process",
      "cloud-fleet": "Parallel cloud VMs (billed hourly per session + proxy GB)",
      "mcp-protocol": "Chrome --user-data-dir locks to 1 browser process at a time",
      "pixel-cua": "Local extensions contend for active Chrome tab focus",
      "light-engine": "Stateless per-connection contexts; no persistent profile",
      "vapor-browser": "Concurrent tabs share named UUIDv5 WKWebsiteDataStore live",
    },
  },
  {
    dimension: "Personal cookie and vault isolation",
    cells: {
      "cli-cdp": "Isolated if fresh profile; wiped on daemon restart unless configured",
      "nested-llm": "Isolated if fresh profile; often pointed at exported cookie JSON",
      "cloud-fleet": "Requires uploading session cookies or vaults to third-party cloud",
      "mcp-protocol": "DevTools MCP --autoConnect (Chrome 144 prompt) exposes personal cookies",
      "pixel-cua": "Claude in Chrome shares personal Chrome cookies; cloud CUA is remote",
      "light-engine": "Isolated ephemeral memory; no persistent keychain access",
      "vapor-browser": "Zero personal Safari or Chrome data; desktop store is separate too",
    },
  },
  {
    dimension: "Human SSO, 2FA, and CAPTCHA handoff",
    cells: {
      "cli-cdp": "No native handoff UI; requires manual headed relaunch",
      "nested-llm": "Manual terminal pause or headless failure",
      "cloud-fleet": "Remote WebRTC live-view iframe with input latency",
      "mcp-protocol": "Opens in Chrome without structured return-to-agent signal",
      "pixel-cua": "You type in shared Chrome tab or remote VNC stream",
      "light-engine": "Impossible; engine has no window server or pixel renderer",
      "vapor-browser": "Offscreen by default; 120 Hz AppKit footer (Return to agent ⌘↩)",
    },
  },
  {
    dimension: "Survives Claude-to-Codex swap",
    cells: {
      "cli-cdp": "Only if next agent attaches to identical socket path",
      "nested-llm": "Tied to Python/Node process lifecycle",
      "cloud-fleet": "Requires re-hydrating cloud context ID and API credentials",
      "mcp-protocol": "Blocked while first agent holds --user-data-dir lock",
      "pixel-cua": "Claude in Chrome is locked to Anthropic; Codex cannot drive it",
      "light-engine": "Stateless; no authenticated profile to preserve",
      "vapor-browser": "Yes; profile belongs to town.vapor.browser, not any AI vendor",
    },
  },
  {
    dimension: "Anti-bot and network posture",
    cells: {
      "cli-cdp": "CDP Runtime.enable + chrome-for-testing flags trip bot walls",
      "nested-llm": "Playwright/CDP automation signals exposed by default",
      "cloud-fleet": "Datacenter ASN blocked; needs $8 to $10/GB residential proxies",
      "mcp-protocol": "CDP attachment + automation flags visible to anti-bot scripts",
      "pixel-cua": "Residential IP in personal Chrome; cloud CUA/Skyvern hit datacenter blocks",
      "light-engine": "libcurl TLS + partial Web API coverage fails modern bot checks",
      "vapor-browser": "navigator.webdriver=false, zero CDP, residential macOS TLS/HTTP3",
    },
  },
  {
    dimension: "Direct localhost:3000 + console/5xx logs",
    cells: {
      "cli-cdp": "Direct localhost; console logs require explicit subcommands",
      "nested-llm": "Direct localhost locally; inner LLM summarizes away stack traces",
      "cloud-fleet": "Requires reverse tunnel (ngrok/Cloudflare) to reach localhost",
      "mcp-protocol": "Direct localhost; full DevTools network and console inspection",
      "pixel-cua": "Pixel CUA is blind to HTTP 502/console; Skyvern/Chrome ext can inspect",
      "light-engine": "Direct localhost; no layout or paint error telemetry",
      "vapor-browser": "Direct localhost + passive 100-entry ring buffer + dialog auto-dismiss",
    },
  },
  {
    dimension: "Better than Vapor Browser at",
    isBuyerGuideRow: true,
    cells: {
      "cli-cdp": "Running locally on Linux workstations and reproducing Blink-only layout bugs",
      "nested-llm": "Standalone Python or Node automations where no outer coding agent exists",
      "cloud-fleet": "100 to 1,000+ parallel serverless scraping or QA jobs in cloud backends",
      "mcp-protocol": "Chrome DevTools CPU/heap flamecharts, extensions, and cross-browser E2E suites",
      "pixel-cua": "Canvas-only legacy web apps without DOM nodes, or full desktop OS GUI control",
      "light-engine": "High-throughput stateless text scraping on Linux servers under 50 MB RAM",
      "vapor-browser": "Baseline limits: Apple silicon macOS 14+ only; no Chrome extensions or Google OAuth WebViews",
    },
  },
];

const TABLE_STYLE: CSSProperties = {
  width: "100%",
  minWidth: "960px",
  borderCollapse: "collapse",
  fontSize: "12px",
  lineHeight: 1.5,
  color: "#141414",
};

const TH_STYLE: CSSProperties = {
  textAlign: "left",
  verticalAlign: "bottom",
  whiteSpace: "normal",
  padding: "10px 11px",
  borderBottom: "2px solid rgba(20, 20, 20, 0.24)",
  background: "rgba(20, 20, 20, 0.045)",
  color: "#141414",
  fontWeight: 700,
};

const TD_STYLE: CSSProperties = {
  textAlign: "left",
  verticalAlign: "top",
  padding: "9px 11px",
  borderBottom: "1px solid rgba(20, 20, 20, 0.12)",
  color: "#141414",
};

export function AgentBrowserComparisonMatrixFigure() {
  const [filter, setFilter] = useState<MatrixFilter>("all");

  const visibleColumns = MATRIX_COLUMNS.filter((col) => {
    if (filter === "all" || filter === "tradeoffs") return true;
    if (col.group === "vapor") return true;
    return col.group === filter;
  });

  const visibleRows =
    filter === "tradeoffs"
      ? MATRIX_ROWS.filter(
          (row) =>
            row.isBuyerGuideRow ||
            row.dimension === "Browser engine and host residency" ||
            row.dimension === "Stale-DOM and epoch safety" ||
            row.dimension === "Concurrent multi-agent sharing" ||
            row.dimension === "Human SSO, 2FA, and CAPTCHA handoff",
        )
      : MATRIX_ROWS;

  return (
    <figure className="vb-figure" id="fig-agent-browser-comparison-matrix">
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          <div className="vb-fig-kicker">Figure 3 · Reference buyer&apos;s matrix</div>
          <h3 className="vb-fig-title">
            Seven-column architectural comparison across 2026 agent browsers
          </h3>
          <p className="vb-fig-sub">
            Filter columns by deployment model or isolate the counter-indication rows showing where Playwright, Chrome DevTools MCP, cloud fleets, CUA, or Lightpanda are the stronger engineering choice.
          </p>
        </div>
        <div className="vb-fig-reading">
          <strong>7 architectures</strong>
          <span>13 evaluation dimensions</span>
        </div>
      </div>

      <div
        className="vb-controls"
        role="toolbar"
        aria-label="Filter comparison matrix columns and trade-off rows"
      >
        <button
          type="button"
          className="vb-chip"
          aria-pressed={filter === "all"}
          onClick={() => setFilter("all")}
        >
          Compare all 7 columns
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={filter === "local"}
          onClick={() => setFilter("local")}
        >
          Local CLI &amp; MCP tools
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={filter === "cloud-vision"}
          onClick={() => setFilter("cloud-vision")}
        >
          Cloud &amp; VLM loops
        </button>
        <button
          type="button"
          className="vb-chip"
          aria-pressed={filter === "tradeoffs"}
          onClick={() => setFilter("tradeoffs")}
        >
          Highlight where alternatives win
        </button>
      </div>

      <div className="vb-fig-body">
        <div className="vb-scroll">
          <table
            className="vb-table"
            style={{
              ...TABLE_STYLE,
              minWidth: filter === "local" || filter === "cloud-vision" ? "680px" : "980px",
            }}
          >
            <thead>
              <tr>
                <th scope="col" style={{ ...TH_STYLE, width: "170px" }}>
                  Evaluation dimension
                </th>
                {visibleColumns.map((col) => {
                  const isVapor = col.id === "vapor-browser";
                  return (
                    <th
                      key={col.id}
                      scope="col"
                      style={{
                        ...TH_STYLE,
                        background: isVapor
                          ? "rgba(36, 92, 79, 0.12)"
                          : TH_STYLE.background,
                        color: isVapor ? "#245c4f" : "#141414",
                      }}
                    >
                      <div>{col.header}</div>
                      <div
                        style={{
                          fontSize: "10.5px",
                          fontWeight: 400,
                          color: "#3f3f3c",
                          marginTop: "2px",
                        }}
                      >
                        {col.subheader}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const highlightRow = Boolean(row.isBuyerGuideRow);
                return (
                  <tr
                    key={row.dimension}
                    style={{
                      background: highlightRow
                        ? "rgba(158, 56, 20, 0.08)"
                        : "transparent",
                    }}
                  >
                    <th
                      scope="row"
                      style={{
                        ...TD_STYLE,
                        fontWeight: 700,
                        color: highlightRow ? "#9e3814" : "#141414",
                      }}
                    >
                      {row.dimension}
                    </th>
                    {visibleColumns.map((col) => {
                      const isVapor = col.id === "vapor-browser";
                      return (
                        <td
                          key={col.id}
                          style={{
                            ...TD_STYLE,
                            background: isVapor
                              ? highlightRow
                                ? "rgba(158, 56, 20, 0.11)"
                                : "rgba(36, 92, 79, 0.065)"
                              : "transparent",
                            fontWeight: highlightRow || isVapor ? 600 : 400,
                            color: highlightRow
                              ? "#141414"
                              : isVapor
                                ? "#141414"
                                : "#3f3f3c",
                          }}
                        >
                          {row.cells[col.id]}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <figcaption className="vb-fig-cap">
        Architectural matrix compiled against December 2026 releases, including Chrome 136/144 remote-debugging policy changes, Playwright MCP accessibility snapshots, and Vapor Browser v0.6.0. The bottom row names the workloads where another tool outperforms Vapor Browser.
      </figcaption>
    </figure>
  );
}
