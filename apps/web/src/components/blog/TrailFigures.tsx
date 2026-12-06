import { useState } from "react";
import {
  SvgMonoText,
  TufteChip,
  TufteFigure,
  TufteScrollTable,
  TufteStatStrip,
  VAPOR_FONT_FAMILY,
} from "./TuftePrimitives";

/* ==========================================================================
   Figure 1: TokenToFuelPrismFigure
   Interactive 3-mode comparison:
   (A) Same 110k-token turn across cache states & models (11 F to 140 F)
   (B) Recorded 214-turn Buildlog inversion (87,752.90 F = $877.53)
   (C) Published $200/mo full-use ceilings (SemiAnalysis, 2026-12-03)
   ========================================================================== */

type PrismMode = "turn" | "buildlog" | "ceilings";
type CacheFocus = "all" | "warm" | "cold" | "seed5m";

interface TurnModelRate {
  readonly id: string;
  readonly provider: string;
  readonly freshRateUsdPerM: number;
  readonly readRateUsdPerM: number;
  readonly writeRateUsdPerM: number;
  readonly outRateUsdPerM: number;
  readonly warmFuel: number;
  readonly coldFuel: number;
  readonly seed5mFuel: number;
  readonly note: string;
}

const TURN_MODELS: readonly TurnModelRate[] = [
  {
    id: "gpt-6.2-sol",
    provider: "OpenAI",
    freshRateUsdPerM: 2.0,
    readRateUsdPerM: 0.1,
    writeRateUsdPerM: 2.5,
    outRateUsdPerM: 10.0,
    warmFuel: 11,
    coldFuel: 30,
    seed5mFuel: 35,
    note: "$0.10/M cache read + $10/M output -> 11 F ($0.11) per warm step.",
  },
  {
    id: "claude-opus-5-5",
    provider: "Anthropic",
    freshRateUsdPerM: 4.0,
    readRateUsdPerM: 0.2,
    writeRateUsdPerM: 5.0,
    outRateUsdPerM: 20.0,
    warmFuel: 22,
    coldFuel: 60,
    seed5mFuel: 70,
    note: "$0.20/M cache read + $20/M output -> 22 F ($0.22) per warm step.",
  },
  {
    id: "claude-fable-5-2",
    provider: "Anthropic",
    freshRateUsdPerM: 8.0,
    readRateUsdPerM: 0.2,
    writeRateUsdPerM: 10.0,
    outRateUsdPerM: 40.0,
    warmFuel: 42,
    coldFuel: 120,
    seed5mFuel: 140,
    note: "140 F ($1.40) on 5m write; reaches 200 F ($2.00) on 1h TTL seed.",
  },
  {
    id: "gpt-6.2-astra",
    provider: "OpenAI",
    freshRateUsdPerM: 8.0,
    readRateUsdPerM: 0.4,
    writeRateUsdPerM: 10.0,
    outRateUsdPerM: 40.0,
    warmFuel: 44,
    coldFuel: 120,
    seed5mFuel: 140,
    note: "$0.40/M cache read + $40/M output -> 44 F ($0.44) warm vs. 140 F seed.",
  },
];

interface BuildlogHarnessRow {
  readonly id: string;
  readonly harness: string;
  readonly provider: string;
  readonly turns: number;
  readonly pricedCallsLabel: string;
  readonly totalTokensM: number;
  readonly cacheReadPct: number;
  readonly fuel: number;
  readonly usd: number;
  readonly detail: string;
}

const BUILDLOG_HARNESS_ROWS: readonly BuildlogHarnessRow[] = [
  {
    id: "antigravity",
    harness: "Antigravity",
    provider: "google",
    turns: 162,
    pricedCallsLabel: "4,035 / 4,035",
    totalTokensM: 958.72,
    cacheReadPct: 96.18,
    fuel: 34301.94,
    usd: 343.02,
    detail: "162 parent turns across Gemini 4 models; 100% call pricing coverage.",
  },
  {
    id: "claude",
    harness: "Claude Code",
    provider: "anthropic",
    turns: 9,
    pricedCallsLabel: "2,371 / 2,371",
    totalTokensM: 544.06,
    cacheReadPct: 98.52,
    fuel: 34201.84,
    usd: 342.02,
    detail: "9 deep parent turns burned $342.02; top turn used 7,764.58 F ($77.65).",
  },
  {
    id: "codex",
    harness: "Codex",
    provider: "openai",
    turns: 43,
    pricedCallsLabel: "3,236 / 4,539",
    totalTokensM: 905.96,
    cacheReadPct: 98.51,
    fuel: 19249.12,
    usd: 192.49,
    detail: "1.67x Claude's tokens (with 1,563 worker calls) at 43.7% lower fuel.",
  },
];

interface CeilingBenchmarkRow {
  readonly id: string;
  readonly plan: string;
  readonly provider: string;
  readonly model: string;
  readonly feeUsd: number;
  readonly monthlyApiUsd: number;
  readonly monthlyFuel: number;
  readonly multiple: number;
  readonly capNote: string;
}

const CEILING_ROWS: readonly CeilingBenchmarkRow[] = [
  {
    id: "claude-opus",
    plan: "Claude Ultra",
    provider: "Anthropic",
    model: "claude-opus-5-5",
    feeUsd: 200,
    monthlyApiUsd: 11726,
    monthlyFuel: 1172600,
    multiple: 58.63,
    capNote: "Full weekly and 5h utilization on Opus 5.5.",
  },
  {
    id: "google-neon",
    plan: "Google AI Ultra 20x",
    provider: "Google",
    model: "gemini-4-neon",
    feeUsd: 200,
    monthlyApiUsd: 10436,
    monthlyFuel: 1043600,
    multiple: 52.18,
    capNote: "Full-utilization ceiling on Gemini 4 Neon.",
  },
  {
    id: "openai-sol",
    plan: "ChatGPT Pro 200",
    provider: "OpenAI",
    model: "gpt-6.2-sol",
    feeUsd: 200,
    monthlyApiUsd: 4484,
    monthlyFuel: 448400,
    multiple: 22.42,
    capNote: "Cut ~25% from $5,980 on 2026-11-26 behind the same 0–100% bar.",
  },
  {
    id: "openai-astra",
    plan: "ChatGPT Pro 200",
    provider: "OpenAI",
    model: "gpt-6.2-astra",
    feeUsd: 200,
    monthlyApiUsd: 3538,
    monthlyFuel: 353800,
    multiple: 17.69,
    capNote: "Higher per-token rate exhausts weekly bar faster.",
  },
  {
    id: "google-carbon",
    plan: "Google AI Ultra 20x",
    provider: "Google",
    model: "gemini-4-carbon",
    feeUsd: 200,
    monthlyApiUsd: 3477,
    monthlyFuel: 347700,
    multiple: 17.39,
    capNote: "3.0x lower dollar ceiling than Neon on the same $200 plan.",
  },
  {
    id: "claude-fable",
    plan: "Claude Ultra",
    provider: "Anthropic",
    model: "claude-fable-5-2",
    feeUsd: 200,
    monthlyApiUsd: 2460,
    monthlyFuel: 246000,
    multiple: 12.3,
    capNote: "Capped by a separate 0.50 weekly share ceiling on Fable 5.2.",
  },
];

export function TokenToFuelPrismFigure() {
  const [mode, setMode] = useState<PrismMode>("turn");
  const [cacheFocus, setCacheFocus] = useState<CacheFocus>("all");

  const readingValue =
    mode === "turn"
      ? "11 F to 140 F"
      : mode === "buildlog"
        ? "87,752.90 F"
        : "12.30x to 58.63x";

  const readingLabel =
    mode === "turn"
      ? "Same 110k tokens ($0.11 to $1.40)"
      : mode === "buildlog"
        ? "$877.53 across 214 Buildlog turns"
        : "$200/mo full-use API value (2026-12-03)";

  const turnBarMaxW = 300;

  return (
    <TufteFigure
      id="fig-token-to-fuel-prism"
      kicker="Figure 1 · Token-to-fuel valuation prism"
      title="Why raw token totals and 0–100% subscription bars hide API cost"
      subtitle="Switch between one 110,000-token step, Vapor's 214-turn Buildlog, and published $200/month ceilings. Every bar starts at zero (Lie Factor = 1.0; 1 fuel = $0.01 USD)."
      readingValue={readingValue}
      readingLabel={readingLabel}
      controls={
        <>
          <TufteChip
            active={mode === "turn"}
            onClick={() => setMode("turn")}
          >
            A · Same 110k-token turn
          </TufteChip>
          <TufteChip
            active={mode === "buildlog"}
            onClick={() => setMode("buildlog")}
          >
            B · 214-turn Buildlog ($877.53)
          </TufteChip>
          <TufteChip
            active={mode === "ceilings"}
            onClick={() => setMode("ceilings")}
          >
            C · $200/mo ceilings (SemiAnalysis)
          </TufteChip>
        </>
      }
      caption={
        mode === "turn" ? (
          <>
            <strong>Basis and denominator:</strong> Reference prices come from{" "}
            <code>models.dev/2026-12-06/standard-text-v1</code> in{" "}
            <code>trail/rates.json</code> (decompressed{" "}
            <code>models.dev/api.json</code> SHA-256{" "}
            <code>
              0b41ca664ee6410b45e1bb47706c0d4e0c7144d502ed0367e93fd5c890876e3e
            </code>
            ). Each bar prices one <code>100,000</code>-input,{" "}
            <code>10,000</code>-output call below the <code>200K</code> and{" "}
            <code>272K</code> context cliffs. On <code>claude-fable-5-2</code>,
            a 1-hour cache TTL raises the seed step to <code>200 F</code> (
            <code>$2.00</code>).
          </>
        ) : mode === "buildlog" ? (
          <>
            <strong>Buildlog denominator:</strong> Exported from the{" "}
            <code>43.65 GB</code> ledger via{" "}
            <code>trail export --format buildlog</code> in <code>0.604s</code> (
            <code>buildlog/trail.cache.json</code>, <code>n = 214</code> parent
            turns). Trail priced <code>9,642</code> of <code>10,945</code> API
            calls across <code>2,400,007,615</code> inclusive input tokens (
            <code>97.58%</code> cache reads) and <code>8,731,478</code> output
            tokens. Unpriced Codex calls are older rows without per-call model
            receipts.
          </>
        ) : (
          <>
            <strong>Benchmark denominator:</strong> SemiAnalysis (
            <code>2026-12-03</code>, bundled in{" "}
            <code>trail/benchmarks.json</code>) measured full-utilization
            monthly API ceilings for <code>$200/month</code> individual tiers at
            standard list rates. Personal multiples depend on how close your
            sessions run to 5-hour and weekly resets before windows expire.
          </>
        )
      }
    >
      {mode === "turn" && (
        <>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: 6,
              marginBottom: 12,
            }}
            role="group"
            aria-label="Filter cache state"
          >
            <span
              style={{
                fontSize: "11px",
                fontWeight: 700,
                color: "var(--vb-muted)",
                marginRight: 4,
              }}
            >
              Highlight state:
            </span>
            <TufteChip
              active={cacheFocus === "all"}
              onClick={() => setCacheFocus("all")}
            >
              All 3 states
            </TufteChip>
            <TufteChip
              active={cacheFocus === "warm"}
              onClick={() => setCacheFocus("warm")}
            >
              Typical step: 100k cache read + 10k out
            </TufteChip>
            <TufteChip
              active={cacheFocus === "cold"}
              onClick={() => setCacheFocus("cold")}
            >
              Cold: 100k fresh + 10k out
            </TufteChip>
            <TufteChip
              active={cacheFocus === "seed5m"}
              onClick={() => setCacheFocus("seed5m")}
            >
              5m seed: 100k write + 10k out
            </TufteChip>
          </div>

          <TufteStatStrip
            ariaLabel="110,000-token step valuation summary"
            items={[
              {
                label: "Lowest warm step",
                value: "11 F ($0.11)",
                detail: "gpt-6.2-sol · 100k read + 10k out",
              },
              {
                label: "Opus 5.5 warm step",
                value: "22 F ($0.22)",
                detail: "claude-opus-5-5 · 2.7x cheaper than cold",
              },
              {
                label: "Highest 5m cache seed",
                value: "140 F ($1.40)",
                detail: "gpt-6.2-astra & claude-fable-5-2",
              },
              {
                label: "Same-count price spread",
                value: "12.7x",
                detail: "11 F to 140 F (18.2x with 1h TTL)",
              },
            ]}
          />

          <div className="vb-scroll">
            <svg
              viewBox="0 0 700 284"
              role="img"
              aria-label="Zero-baseline bar chart comparing fuel cost of one 110,000-token call across four models and three cache states, spanning 11 F to 140 F."
            >
              <SvgMonoText
                x={8}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="#4b4b48"
              >
                Model (100k in + 10k out)
              </SvgMonoText>
              <SvgMonoText
                x={204}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="#4b4b48"
              >
                Priced fuel on locked 0 to 140 F scale (1 F = $0.01)
              </SvgMonoText>

              {[0, 35, 70, 105, 140].map((tick) => {
                const x = 204 + (tick / 140) * turnBarMaxW;
                return (
                  <g key={tick}>
                    <line
                      x1={x}
                      y1={24}
                      x2={x}
                      y2={252}
                      stroke={
                        tick === 0
                          ? "rgba(20,20,20,0.34)"
                          : "rgba(20,20,20,0.09)"
                      }
                      strokeWidth={1}
                    />
                    <SvgMonoText
                      x={x}
                      y={268}
                      fontSize={9.5}
                      fill="#4b4b48"
                      textAnchor="middle"
                    >
                      {`${tick} F`}
                    </SvgMonoText>
                  </g>
                );
              })}

              {TURN_MODELS.map((row, idx) => {
                const baseY = 34 + idx * 55;
                const scale = turnBarMaxW / 140;
                const warmW = row.warmFuel * scale;
                const coldW = row.coldFuel * scale;
                const seedW = row.seed5mFuel * scale;
                const dimWarm = cacheFocus !== "all" && cacheFocus !== "warm";
                const dimCold = cacheFocus !== "all" && cacheFocus !== "cold";
                const dimSeed = cacheFocus !== "all" && cacheFocus !== "seed5m";

                return (
                  <g key={row.id}>
                    {idx > 0 && (
                      <line
                        x1={8}
                        y1={baseY - 6}
                        x2={692}
                        y2={baseY - 6}
                        stroke="rgba(20,20,20,0.08)"
                      />
                    )}
                    <text
                      x={8}
                      y={baseY + 13}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={11}
                      fontWeight={700}
                      fill="#141414"
                    >
                      {row.id}
                    </text>
                    <text
                      x={8}
                      y={baseY + 28}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.5}
                      fill="#4b4b48"
                    >
                      {`${row.provider} · $${row.freshRateUsdPerM}/$${row.outRateUsdPerM} per M`}
                    </text>

                    {/* Bar 1: Warm cache read */}
                    <rect
                      x={204}
                      y={baseY + 1}
                      width={warmW}
                      height={11}
                      rx={2}
                      fill="#1d574b"
                      opacity={dimWarm ? 0.22 : 1}
                    />
                    <text
                      x={204 + warmW + 6}
                      y={baseY + 10}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.5}
                      fontWeight={700}
                      fill="#1d574b"
                      opacity={dimWarm ? 0.38 : 1}
                    >
                      {`Warm read: ${row.warmFuel} F ($${(row.warmFuel / 100).toFixed(2)})`}
                    </text>

                    {/* Bar 2: Cold fresh input */}
                    <rect
                      x={204}
                      y={baseY + 15}
                      width={coldW}
                      height={11}
                      rx={2}
                      fill="#141414"
                      opacity={dimCold ? 0.22 : 0.85}
                    />
                    <text
                      x={204 + coldW + 6}
                      y={baseY + 24}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.5}
                      fontWeight={600}
                      fill="#141414"
                      opacity={dimCold ? 0.38 : 1}
                    >
                      {`Cold fresh: ${row.coldFuel} F ($${(row.coldFuel / 100).toFixed(2)})`}
                    </text>

                    {/* Bar 3: 5m cache write seed */}
                    <rect
                      x={204}
                      y={baseY + 29}
                      width={seedW}
                      height={11}
                      rx={2}
                      fill="#963612"
                      opacity={dimSeed ? 0.22 : 1}
                    />
                    <text
                      x={204 + seedW + 6}
                      y={baseY + 38}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.5}
                      fontWeight={700}
                      fill="#963612"
                      opacity={dimSeed ? 0.38 : 1}
                    >
                      {`5m seed: ${row.seed5mFuel} F ($${(row.seed5mFuel / 100).toFixed(2)})`}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </>
      )}

      {mode === "buildlog" && (
        <>
          <TufteStatStrip
            ariaLabel="214-turn Buildlog fuel summary"
            items={[
              {
                label: "Total Buildlog fuel",
                value: "87,752.90 F",
                detail: "$877.53 across 9,642 priced calls",
              },
              {
                label: "Cache-read share",
                value: "97.58%",
                detail: "2.342B of 2.400B inclusive input tokens",
              },
              {
                label: "Codex vs. Claude inversion",
                value: "1.67x tokens, -43.7% F",
                detail: "905.96M ($192.49) vs. 544.06M ($342.02)",
              },
              {
                label: "Wave 12 four-turn burst",
                value: "19,942.47 F",
                detail: "$199.42 (22.7% of Buildlog total)",
              },
            ]}
          />

          <div className="vb-scroll">
            <svg
              viewBox="0 0 700 212"
              role="img"
              aria-label="Paired zero-baseline bars comparing total tokens versus priced fuel across Antigravity, Claude Code, and Codex in the 214-turn Buildlog."
            >
              <SvgMonoText
                x={8}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="#4b4b48"
              >
                Harness & turn count
              </SvgMonoText>
              <SvgMonoText
                x={178}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="#4b4b48"
              >
                Total tokens (0 to 1,000M)
              </SvgMonoText>
              <SvgMonoText
                x={428}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="#963612"
              >
                Priced fuel (0 to 36,000 F)
              </SvgMonoText>

              <line
                x1={8}
                y1={24}
                x2={692}
                y2={24}
                stroke="rgba(20,20,20,0.22)"
              />
              <line
                x1={178}
                y1={24}
                x2={178}
                y2={186}
                stroke="rgba(20,20,20,0.28)"
              />
              <line
                x1={428}
                y1={24}
                x2={428}
                y2={186}
                stroke="rgba(150,54,18,0.34)"
              />

              {BUILDLOG_HARNESS_ROWS.map((row, idx) => {
                const y = 38 + idx * 50;
                const tokenW = (row.totalTokensM / 1000) * 165;
                const fuelW = (row.fuel / 36000) * 155;
                const isCodex = row.id === "codex";

                return (
                  <g key={row.id}>
                    {idx > 0 && (
                      <line
                        x1={8}
                        y1={y - 8}
                        x2={692}
                        y2={y - 8}
                        stroke="rgba(20,20,20,0.08)"
                      />
                    )}
                    <text
                      x={8}
                      y={y + 11}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={11}
                      fontWeight={700}
                      fill="#141414"
                    >
                      {row.harness}
                    </text>
                    <text
                      x={8}
                      y={y + 26}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9.5}
                      fill="#4b4b48"
                    >
                      {`${row.turns} turns · ${row.cacheReadPct}% cached`}
                    </text>

                    {/* Token volume bar (0..1000M) */}
                    <rect
                      x={178}
                      y={y + 4}
                      width={tokenW}
                      height={16}
                      rx={2}
                      fill="#4b4b48"
                    />
                    <text
                      x={178 + tokenW + 6}
                      y={y + 16}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={10}
                      fontWeight={700}
                      fill="#141414"
                    >
                      {`${row.totalTokensM.toFixed(2)}M`}
                    </text>

                    {/* Priced fuel bar (0..36,000 F) */}
                    <rect
                      x={428}
                      y={y + 4}
                      width={fuelW}
                      height={16}
                      rx={2}
                      fill={isCodex ? "#1d574b" : "#963612"}
                    />
                    <text
                      x={428 + fuelW + 6}
                      y={y + 16}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={10}
                      fontWeight={700}
                      fill={isCodex ? "#1d574b" : "#963612"}
                    >
                      {`$${row.usd.toFixed(2)}`}
                    </text>
                    <text
                      x={428}
                      y={y + 31}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9}
                      fill="#4b4b48"
                    >
                      {`${row.fuel.toLocaleString("en-US", { minimumFractionDigits: 2 })} F · calls ${row.pricedCallsLabel}`}
                    </text>
                  </g>
                );
              })}

              <SvgMonoText x={178} y={202} fontSize={9.5} fill="#4b4b48">
                0M baseline (inclusive input + output)
              </SvgMonoText>
              <SvgMonoText x={428} y={202} fontSize={9.5} fill="#963612">
                0 F baseline (PR p50 $1.94, p90 $11.61)
              </SvgMonoText>
            </svg>
          </div>
        </>
      )}

      {mode === "ceilings" && (
        <>
          <TufteStatStrip
            ariaLabel="Published $200 subscription ceiling summary"
            items={[
              {
                label: "Highest $200/mo ceiling",
                value: "$11,726 (58.63x)",
                detail: "Claude Ultra on claude-opus-5-5",
              },
              {
                label: "Same-plan Fable cap",
                value: "$2,460 (12.30x)",
                detail: "Claude Ultra on claude-fable-5-2 (0.50 cap)",
              },
              {
                label: "Google AI Ultra 20x",
                value: "52.18x vs. 17.39x",
                detail: "$10,436 Neon vs. $3,477 Carbon",
              },
              {
                label: "ChatGPT Pro 200",
                value: "22.42x vs. 17.69x",
                detail: "$4,484 Sol vs. $3,538 Astra",
              },
            ]}
          />

          <div className="vb-scroll">
            <svg
              viewBox="0 0 700 256"
              role="img"
              aria-label="Zero-baseline bar chart of SemiAnalysis December 3, 2026 monthly API ceilings for $200 subscriptions, from $2,460 (12.30x) to $11,726 (58.63x)."
            >
              <SvgMonoText
                x={8}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="#4b4b48"
              >
                $200/mo tier & model
              </SvgMonoText>
              <SvgMonoText
                x={238}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="#4b4b48"
              >
                Monthly API ceiling on locked $0 to $12,000 scale
              </SvgMonoText>

              {[0, 3000, 6000, 9000, 12000].map((usd) => {
                const x = 238 + (usd / 12000) * 320;
                return (
                  <g key={usd}>
                    <line
                      x1={x}
                      y1={24}
                      x2={x}
                      y2={224}
                      stroke={
                        usd === 0
                          ? "rgba(20,20,20,0.34)"
                          : "rgba(20,20,20,0.09)"
                      }
                    />
                    <SvgMonoText
                      x={x}
                      y={242}
                      fontSize={9.5}
                      fill="#4b4b48"
                      textAnchor="middle"
                    >
                      {`$${(usd / 1000).toFixed(0)}k`}
                    </SvgMonoText>
                  </g>
                );
              })}

              {/* $200 (1x fee) vertical marker */}
              {(() => {
                const feeX = 238 + (200 / 12000) * 320;
                return (
                  <g>
                    <line
                      x1={feeX}
                      y1={24}
                      x2={feeX}
                      y2={224}
                      stroke="#963612"
                      strokeDasharray="3 2"
                      strokeWidth={1.2}
                    />
                    <SvgMonoText
                      x={feeX + 4}
                      y={222}
                      fontSize={8.5}
                      fontWeight={700}
                      fill="#963612"
                    >
                      $200 fee (1x)
                    </SvgMonoText>
                  </g>
                );
              })()}

              {CEILING_ROWS.map((row, idx) => {
                const y = 32 + idx * 31;
                const barW = (row.monthlyApiUsd / 12000) * 320;
                const barColor =
                  row.provider === "Anthropic"
                    ? "#963612"
                    : row.provider === "Google"
                      ? "#1d574b"
                      : "#141414";

                return (
                  <g key={row.id}>
                    <text
                      x={8}
                      y={y + 11}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={10.5}
                      fontWeight={700}
                      fill="#141414"
                    >
                      {row.model}
                    </text>
                    <text
                      x={8}
                      y={y + 23}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9}
                      fill="#4b4b48"
                    >
                      {row.plan}
                    </text>
                    <rect
                      x={238}
                      y={y + 4}
                      width={barW}
                      height={14}
                      rx={2}
                      fill={barColor}
                    />
                    <text
                      x={238 + barW + 6}
                      y={y + 15}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={10}
                      fontWeight={700}
                      fill={barColor}
                    >
                      {`$${row.monthlyApiUsd.toLocaleString("en-US")} (${row.multiple.toFixed(2)}x)`}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <TufteScrollTable>
            <table className="vb-table" style={{ marginTop: 10 }}>
              <thead>
                <tr>
                  <th>Plan ($200/mo)</th>
                  <th>Model</th>
                  <th className="vb-num">Monthly API ceiling</th>
                  <th className="vb-num">Multiple</th>
                  <th>Constraint & metering note</th>
                </tr>
              </thead>
              <tbody>
                {CEILING_ROWS.map((row) => (
                  <tr key={row.id}>
                    <td>{row.plan}</td>
                    <td>
                      <code>{row.model}</code>
                    </td>
                    <td className="vb-num">
                      ${row.monthlyApiUsd.toLocaleString("en-US")} (
                      {row.monthlyFuel.toLocaleString("en-US")} F)
                    </td>
                    <td
                      className="vb-num"
                      style={{ fontWeight: 700, color: "var(--vb-rust-ink)" }}
                    >
                      {row.multiple.toFixed(2)}x
                    </td>
                    <td style={{ color: "var(--vb-muted)" }}>{row.capNote}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TufteScrollTable>
        </>
      )}
    </TufteFigure>
  );
}

/* ==========================================================================
   Figure 2: TranscriptSieveFigure
   Interactive 4-stage single-counting & privacy sieve across the 43.65 GB
   workstation archive + subagent fork-history inspector for session 01a249ea.
   ========================================================================== */

type SieveTab = "archive" | "forktree";

interface SieveStageSpec {
  readonly id: string;
  readonly index: string;
  readonly name: string;
  readonly inputDenominator: string;
  readonly outputResult: string;
  readonly numerator: number;
  readonly denominator: number;
  readonly ratioBadge: string;
  readonly mechanism: string;
  readonly codeAnchor: string;
  readonly bugPrevented: string;
}

const SIEVE_STAGES: readonly SieveStageSpec[] = [
  {
    id: "quarantine",
    index: "S1",
    name: "Wrapper strip and inbound-mail quarantine",
    inputDenominator: "8,989,511 raw JSONL rows (43.65 GB)",
    outputResult: "8,989,507 decoded rows · 0 B prompt text stored",
    numerator: 8989507,
    denominator: 8989511,
    ratioBadge: "99.99996% of rows",
    mechanism:
      "Scans JSONL lines up to 16 MiB without following symlinks. INJECTED drops AGENTS.md preambles, <system-reminder> tags, and compaction summaries. MAIL blocks email headers, and prompt columns stay NULL.",
    codeAnchor: "trail/parser.py · INJECTED, MAIL, Decoder.exchange()",
    bugPrevented:
      "Keeps gigabytes of tool diffs, system prompts, and untrusted email bodies out of the SQLite ledger.",
  },
  {
    id: "fork-guard",
    index: "S2",
    name: "Subagent fork-history guard and active-source election",
    inputDenominator: "7,808 JSONL files across 3 harnesses",
    outputResult: "7,470 active sources · 99,104 exchanges",
    numerator: 7470,
    denominator: 7808,
    ratioBadge: "95.67% of files",
    mechanism:
      "Codex child rollouts copy parent events up to subagent_history_start_ordinal with new timestamps. Trail holds guarded = True until thread_settings_applied matches self.s['own']. Claude skips parent isSidechain rows, and active = 1 picks the fullest archive copy.",
    codeAnchor: "trail/parser.py:394-416 · trail/index.py · active = 1",
    bugPrevented:
      "Stops N forked subagents from pricing shared parent context N + 1 times and skips duplicate archived sessions.",
  },
  {
    id: "monotonic-upsert",
    index: "S3",
    name: "Monotonic streaming UPSERT and receipt priority",
    inputDenominator: "8,989,507 decoded JSONL rows",
    outputResult: "933,936 deduplicated API calls (10.39% of rows)",
    numerator: 933936,
    denominator: 8989507,
    ratioBadge: "10.39% of rows",
    mechanism:
      "Streaming logs emit partial token updates for the same call_id. ON CONFLICT(src, call_id) DO UPDATE overwrites counters only when all four token buckets increase monotonically. The trail_usage view prefers per-response receipts over cumulative total_delta records.",
    codeAnchor: "trail/parser.py:277-288 · trail/index.py:78-91 (trail_usage)",
    bugPrevented:
      "Eliminates 5x to 20x inflation from summing streaming chunks or mixing per-turn receipts with session-wide deltas.",
  },
  {
    id: "decimal-pricing",
    index: "S4",
    name: "Pinned Decimal pricing with explicit unpriced coverage",
    inputDenominator: "933,936 deduplicated calls (141.61B tokens)",
    outputResult: "399,711 priced = 3,697,651.68 F ($36,976.52)",
    numerator: 399711,
    denominator: 933936,
    ratioBadge: "42.80% of calls",
    mechanism:
      "Multiplies mutually exclusive input, cache_read, cache_write, and output counts via decimal.Decimal (ROUND_HALF_UP) into integer microfuel. Returns None when legacy rows lack a model ID or a cumulative total_delta crosses a context cliff.",
    codeAnchor: "trail/pricing.py · price_call() · BASIS = standard-text-v1",
    bugPrevented:
      "Refuses to invent dollar totals for legacy openai/unknown rows or ambiguous tier crossings, reporting priced_calls beside calls.",
  },
];

interface SubagentNodeSpec {
  readonly id: string;
  readonly rolePath: string;
  readonly nickname: string;
  readonly sessionPrefix: string;
  readonly spawnedAtUtc: string;
  readonly ownStartOrdinal: string;
  readonly mission: string;
  readonly naiveCount: string;
  readonly trailCount: string;
}

const SUBAGENT_NODES: readonly SubagentNodeSpec[] = [
  {
    id: "parent",
    rolePath: "/root (parent)",
    nickname: "Coordinator",
    sessionPrefix: "01a249ea-fd4c",
    spawnedAtUtc: "05:54:26Z",
    ownStartOrdinal: "ordinal 0 (Prompt 1 at row [11], Proposal at [164])",
    mission:
      "Authored the design proposal 4m 03s after Prompt 1, shipped vapor-trail v0.1.0 and v0.1.1, and integrated Vapor, Vapor.app, and /buildlog.",
    naiveCount: "Counted 1x in parent + copied into 3 child rollouts = 4x pre-fork tokens.",
    trailCount: "guarded = False from ordinal 0; pre-fork parent calls counted 1x.",
  },
  {
    id: "tesla",
    rolePath: "/root/economics",
    nickname: "Tesla",
    sessionPrefix: "01a249eb-1f76",
    spawnedAtUtc: "05:54:35Z",
    ownStartOrdinal: "thread_settings_applied at ordinal 15",
    mission:
      "Audited SemiAnalysis December 3 subsidy tables, models.dev schemas, Codex rate_limits RPCs, Claude auth files, and shared ChatGPT+Codex quota pools.",
    naiveCount: "Re-prices all 15 inherited parent rows under fresh child timestamps.",
    trailCount: "Skips ordinals 0..14 while guarded = True; prices only Tesla's own calls.",
  },
  {
    id: "locke",
    rolePath: "/root/transcripts",
    nickname: "Locke",
    sessionPrefix: "01a249eb-2c07",
    spawnedAtUtc: "05:54:35Z",
    ownStartOrdinal: "thread_settings_applied at ordinal 15",
    mission:
      "Audited Letta @letta-ai/trajectory and Atuin Threads, proving normalized text length cannot recover billed tokens after tool output truncation.",
    naiveCount: "Re-prices all 15 inherited parent rows a third time.",
    trailCount: "Unlocks at ordinal 15 when thread_id matches self.s['own'].",
  },
  {
    id: "boole",
    rolePath: "/root/studio",
    nickname: "Boole",
    sessionPrefix: "01a249eb-3b28",
    spawnedAtUtc: "05:54:35Z",
    ownStartOrdinal: "thread_settings_applied at ordinal 15",
    mission:
      "Audited /buildlog contracts, vapord quota probes (crates/vapord/src/probe.rs), and account pool ranking (crates/vapor-core/src/ranking.rs).",
    naiveCount: "Re-prices all 15 inherited parent rows a fourth time.",
    trailCount: "Ignores copied prefix; records Boole's worker calls once under parent link.",
  },
];

export function TranscriptSieveFigure() {
  const [tab, setTab] = useState<SieveTab>("archive");
  const [stageId, setStageId] = useState<string>("fork-guard");
  const [nodeId, setNodeId] = useState<string>("tesla");

  const activeStage =
    SIEVE_STAGES.find((item) => item.id === stageId) ?? SIEVE_STAGES[1]!;
  const activeNode =
    SUBAGENT_NODES.find((item) => item.id === nodeId) ?? SUBAGENT_NODES[1]!;

  return (
    <TufteFigure
      id="fig-transcript-sieve"
      kicker="Figure 2 · Four-stage single-counting & privacy sieve"
      title="Turning 43.65 GB of local harness logs into single-counted receipts"
      subtitle="Inspect the four reconciliation stages across 8,989,511 workstation JSONL rows. Switch tabs to trace how subagent_history_start_ordinal blocks 4x parent-history inflation."
      readingValue={tab === "archive" ? "0 B prompts" : "1x vs. 4x"}
      readingLabel={
        tab === "archive"
          ? "$36,976.52 priced across 7,808 files"
          : "Fork-ordinal guard on session 01a249ea"
      }
      controls={
        <>
          <TufteChip
            active={tab === "archive"}
            onClick={() => setTab("archive")}
          >
            43.65 GB workstation sieve (4 stages)
          </TufteChip>
          <TufteChip
            active={tab === "forktree"}
            onClick={() => setTab("forktree")}
          >
            Dec 6 subagent fork tree (01a249ea)
          </TufteChip>
        </>
      }
      caption={
        tab === "archive" ? (
          <>
            <strong>Workstation ledger denominator:</strong> Measured on{" "}
            <code>~/.local/share/vapor-trail/trail.sqlite3</code> (mode{" "}
            <code>0600</code>, <code>application_id = 0x54524C31</code>,{" "}
            <code>user_version = 5</code>) across <code>7,808</code> JSONL
            files. Trail reconciled <code>141.61B</code> disjoint tokens across{" "}
            <code>933,936</code> calls and priced <code>399,711</code> calls at{" "}
            <code>3,697,651.68 F</code> (<code>$36,976.52</code>;{" "}
            <code>4.45%</code> of raw rows, <code>42.80%</code> of calls).
          </>
        ) : (
          <>
            <strong>Rollout trace:</strong> Session <code>01a249ea</code>{" "}
            spawned three Codex subagents (<code>Tesla</code>,{" "}
            <code>Locke</code>, and <code>Boole</code>) five seconds after
            Prompt 1 on <code>2026-12-06</code>. Each child file starts with
            copied parent rows up to <code>subagent_history_start_ordinal</code>{" "}
            stamped with new clock times.
          </>
        )
      }
    >
      {tab === "archive" ? (
        <>
          <TufteStatStrip
            ariaLabel="43.65 GB archive reconciliation metrics"
            items={[
              {
                label: "Raw JSONL corpus",
                value: "43.65 GB",
                detail: "7,808 files · 8,989,511 rows (4 skipped)",
              },
              {
                label: "Reduced exchanges",
                value: "99,104",
                detail: "Prompt & final = NULL on disk by default",
              },
              {
                label: "Deduplicated calls",
                value: "933,936",
                detail: "10.39% of rows · 141.61B disjoint tokens",
              },
              {
                label: "Verified priced total",
                value: "$36,976.52",
                detail: "399,711 calls (42.80% of calls, 4.45% of rows)",
              },
            ]}
          />

          <div className="vb-funnel-grid">
            <div
              className="vb-funnel-list"
              role="group"
              aria-label="Select transcript sieve stage"
            >
              {SIEVE_STAGES.map((stage) => {
                const isSelected = stage.id === activeStage.id;
                const exactPct = (stage.numerator / stage.denominator) * 100;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    className="vb-funnel-btn"
                    aria-pressed={isSelected}
                    onClick={() => setStageId(stage.id)}
                  >
                    <span className="vb-funnel-btn-top">
                      <strong>
                        {stage.index} · {stage.name}
                      </strong>
                      <span className="vb-funnel-pct">{stage.ratioBadge}</span>
                    </span>
                    <span className="vb-funnel-sub">{stage.outputResult}</span>
                    <span className="vb-funnel-track" aria-hidden="true">
                      <span
                        className="vb-funnel-fill"
                        style={{ width: `${exactPct.toFixed(5)}%` }}
                      />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="vb-detail-card">
              <div className="vb-fig-kicker">
                {activeStage.index} · {activeStage.codeAnchor}
              </div>
              <h4>{activeStage.name}</h4>
              <p>{activeStage.mechanism}</p>

              <dl className="vb-kv-grid">
                <div>
                  <dt>Stage input denominator</dt>
                  <dd>{activeStage.inputDenominator}</dd>
                </div>
                <div>
                  <dt>Stage output ({activeStage.ratioBadge})</dt>
                  <dd>{activeStage.outputResult}</dd>
                </div>
              </dl>

              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: 6,
                  background: "var(--vb-surface)",
                  borderLeft: "2px solid var(--vb-rust-ink)",
                  fontSize: "11.5px",
                  lineHeight: 1.55,
                }}
              >
                <strong style={{ color: "var(--vb-rust-ink)" }}>
                  Accounting hazard blocked:{" "}
                </strong>
                <span>{activeStage.bugPrevented}</span>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="vb-scroll" style={{ marginBottom: 14 }}>
            <svg
              viewBox="0 0 700 206"
              role="img"
              aria-label="Timeline of Codex parent session 01a249ea and forked child subagents Tesla, Locke, and Boole, showing inherited ordinals 0 through 14 ignored in children."
            >
              <defs>
                <pattern
                  id="trail-fork-hatch"
                  width="6"
                  height="6"
                  patternTransform="rotate(45 0 0)"
                  patternUnits="userSpaceOnUse"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="6"
                    stroke="rgba(150,54,18,0.42)"
                    strokeWidth="1.5"
                  />
                </pattern>
              </defs>

              <SvgMonoText
                x={8}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="#4b4b48"
              >
                Rollout file (2026-12-06)
              </SvgMonoText>
              <SvgMonoText
                x={208}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="#963612"
              >
                Ordinals 0..14 (pre-fork prefix)
              </SvgMonoText>
              <SvgMonoText
                x={414}
                y={16}
                fontSize={10}
                fontWeight={700}
                fill="#1d574b"
              >
                Ordinal 15+ (own post-fork calls)
              </SvgMonoText>

              <line
                x1={8}
                y1={24}
                x2={692}
                y2={24}
                stroke="rgba(20,20,20,0.2)"
              />
              <line
                x1={406}
                y1={24}
                x2={406}
                y2={184}
                stroke="#963612"
                strokeDasharray="3 3"
                strokeWidth={1.2}
              />
              <SvgMonoText
                x={406}
                y={198}
                fontSize={9}
                fontWeight={700}
                fill="#963612"
                textAnchor="middle"
              >
                subagent_history_start_ordinal + thread_settings_applied
              </SvgMonoText>

              {SUBAGENT_NODES.map((node, idx) => {
                const y = 34 + idx * 38;
                const isSelected = node.id === activeNode.id;
                const isParent = node.id === "parent";

                return (
                  <g
                    key={node.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={`Inspect ${node.nickname} (${node.rolePath})`}
                    onClick={() => setNodeId(node.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setNodeId(node.id);
                      }
                    }}
                    style={{ cursor: "pointer" }}
                  >
                    <rect
                      x={0}
                      y={y - 4}
                      width={700}
                      height={32}
                      rx={4}
                      fill={
                        isSelected ? "rgba(232,93,42,0.10)" : "transparent"
                      }
                    />
                    <text
                      x={8}
                      y={y + 10}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={10.5}
                      fontWeight={700}
                      fill="#141414"
                    >
                      {`${node.nickname} · ${node.rolePath}`}
                    </text>
                    <text
                      x={8}
                      y={y + 22}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9}
                      fill="#4b4b48"
                    >
                      {`${node.sessionPrefix} · ${node.spawnedAtUtc}`}
                    </text>

                    {/* Pre-fork segment */}
                    <rect
                      x={208}
                      y={y + 2}
                      width={190}
                      height={18}
                      rx={2}
                      fill={isParent ? "#141414" : "url(#trail-fork-hatch)"}
                      stroke={
                        isParent
                          ? "#141414"
                          : "rgba(150,54,18,0.55)"
                      }
                    />
                    <text
                      x={303}
                      y={y + 14}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9}
                      fontWeight={700}
                      fill={isParent ? "#ffffff" : "#963612"}
                      textAnchor="middle"
                    >
                      {isParent
                        ? "Counted 1x (origin)"
                        : "guarded=True (ignored)"}
                    </text>

                    {/* Post-fork segment: wide dark bar so #ffffff text never bleeds onto light ground */}
                    <rect
                      x={414}
                      y={y + 2}
                      width={isParent ? 268 : 236}
                      height={18}
                      rx={2}
                      fill="#1d574b"
                    />
                    <text
                      x={422}
                      y={y + 14}
                      fontFamily={VAPOR_FONT_FAMILY}
                      fontSize={9}
                      fontWeight={700}
                      fill="#ffffff"
                    >
                      {isParent
                        ? "Proposal + v0.1.0/v0.1.1 (counted 1x)"
                        : `${node.nickname} research calls (counted 1x)`}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div
            style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}
            role="group"
            aria-label="Inspect rollout thread"
          >
            {SUBAGENT_NODES.map((node) => (
              <TufteChip
                key={node.id}
                active={node.id === activeNode.id}
                onClick={() => setNodeId(node.id)}
              >
                {node.nickname} ({node.rolePath})
              </TufteChip>
            ))}
          </div>

          <div className="vb-detail-card">
            <div className="vb-fig-kicker">
              {activeNode.sessionPrefix} · spawned {activeNode.spawnedAtUtc} ·{" "}
              {activeNode.ownStartOrdinal}
            </div>
            <h4>
              {activeNode.nickname} ({activeNode.rolePath})
            </h4>
            <p>{activeNode.mission}</p>
            <dl className="vb-kv-grid">
              <div>
                <dt>Naive JSONL line sum</dt>
                <dd style={{ color: "var(--vb-rust-ink)" }}>
                  {activeNode.naiveCount}
                </dd>
              </div>
              <div>
                <dt>Trail Decoder.codex() guard</dt>
                <dd style={{ color: "var(--vb-teal-ink)", fontWeight: 600 }}>
                  {activeNode.trailCount}
                </dd>
              </div>
            </dl>
          </div>
        </>
      )}
    </TufteFigure>
  );
}

/* ==========================================================================
   Figure 3: QuotaForecastStatesFigure
   Interactive horizon & P10-P90 pace-cone plot modeled on trail/quota.py and
   Sources/VaporMacCore/TrailRunways.swift across all 3 native UI states.
   ========================================================================== */

type ForecastStateId = "hours-range" | "reset-first" | "unavailable";

interface SpanSegment {
  readonly t0: number;
  readonly u0: number;
  readonly t1: number;
  readonly u1: number;
}

interface ForecastScenarioSpec {
  readonly id: ForecastStateId;
  readonly chipLabel: string;
  readonly bucket: "weekly" | "primary";
  readonly usedPct: number;
  readonly remainingPct: number;
  readonly resetHours: number;
  readonly spansCount: number;
  readonly heldOutCount: number;
  readonly coverageLabel: string;
  readonly lowHours: number | null;
  readonly medianHours: number | null;
  readonly highHours: number | null;
  readonly resetFirst: boolean | null;
  readonly macCopy: string;
  readonly tuiCopy: string;
  readonly guardExplanation: string;
  readonly historySegments: readonly SpanSegment[];
}

const FORECAST_SCENARIOS: readonly ForecastScenarioSpec[] = [
  {
    id: "hours-range",
    chipLabel: "State 1 · Hours range (1–4.5h)",
    bucket: "weekly",
    usedPct: 82,
    remainingPct: 18,
    resetHours: 21.5,
    spansCount: 8,
    heldOutCount: 5,
    coverageLabel: "0.80 (>= 0.60 gate)",
    lowHours: 1.0,
    medianHours: 2.2,
    highHours: 4.5,
    resetFirst: false,
    macCopy: "Trail · Weekly quota had 1–4.5h left at the last observed pace.",
    tuiCopy: "weekly meter · 1.0–4.5h at recent pace",
    guardExplanation:
      "Eight >= 2pp spans in the 28-day window pass the 15-minute Vapor.app freshness gate. At 82% used, the P90 fast-burn slope hits 100% in 1.0h and P10 hits 100% in 4.5h, ahead of the +21.5h reset.",
    historySegments: [
      { t0: -6.0, u0: 44, t1: -4.6, u1: 52 },
      { t0: -4.6, u0: 52, t1: -3.2, u1: 60 },
      { t0: -3.2, u0: 60, t1: -1.7, u1: 73 },
      { t0: -1.7, u0: 73, t1: 0.0, u1: 82 },
    ],
  },
  {
    id: "reset-first",
    chipLabel: "State 2 · Reset before exhaustion",
    bucket: "primary",
    usedPct: 38,
    remainingPct: 62,
    resetHours: 1.0,
    spansCount: 7,
    heldOutCount: 4,
    coverageLabel: "0.75 (>= 0.60 gate)",
    lowHours: 1.4,
    medianHours: 2.6,
    highHours: 4.8,
    resetFirst: true,
    macCopy: "Trail · Primary quota should reset before it runs out.",
    tuiCopy: "primary meter resets before projected exhaustion",
    guardExplanation:
      "TrailRunways.swift verifies resetFirst == (hours[0] >= Double(resetsAt - observedAt) / 3600). Even the fast-burn P90 bound (low = 1.4h) outlasts the +1.0h reset wall, reaching 82.3% used before dropping to 0%.",
    historySegments: [
      { t0: -4.5, u0: 4, t1: -3.1, u1: 14 },
      { t0: -3.1, u0: 14, t1: -1.6, u1: 25 },
      { t0: -1.6, u0: 25, t1: 0.0, u1: 38 },
    ],
  },
  {
    id: "unavailable",
    chipLabel: "State 3 · Estimate unavailable",
    bucket: "weekly",
    usedPct: 14,
    remainingPct: 86,
    resetHours: 18.0,
    spansCount: 2,
    heldOutCount: 0,
    coverageLabel: "n/a (< 3 spans)",
    lowHours: null,
    medianHours: null,
    highHours: null,
    resetFirst: null,
    macCopy: "Trail estimate unavailable",
    tuiCopy: "runway unknown",
    guardExplanation:
      "Only two >= 2pp spans exist in this plan window, below the three-span minimum (or the meter is older than 15 minutes). Trail withholds extrapolation from sparse or stale observations.",
    historySegments: [
      { t0: -4.2, u0: 6, t1: -2.0, u1: 10 },
      { t0: -2.0, u0: 10, t1: 0.0, u1: 14 },
    ],
  },
];

export function QuotaForecastStatesFigure() {
  const [stateId, setStateId] = useState<ForecastStateId>("hours-range");
  const scenario =
    FORECAST_SCENARIOS.find((item) => item.id === stateId) ??
    FORECAST_SCENARIOS[0]!;

  // Locked SVG coordinate system:
  // Time t in [-6h, +24h] (30h span) -> x in [56, 656] (600px => 20px per hour, Lie Factor = 1.0)
  // Used % in [0%, 100%] -> y in [186, 26] (160px => 1.6px per percentage point, Lie Factor = 1.0)
  const xForHour = (h: number) => 56 + ((h + 6) / 30) * 600;
  const yForUsed = (pct: number) => 186 - (pct / 100) * 160;

  const nowX = xForHour(0);
  const nowY = yForUsed(scenario.usedPct);
  const resetX = xForHour(scenario.resetHours);

  return (
    <TufteFigure
      id="fig-quota-forecast-states"
      kicker="Figure 3 · Empirical P10–P90 pace cone & native UI states"
      title="Three quota forecast states across Vapor.app and vapor tui"
      subtitle="Select a state to inspect observed >= 2pp drawdown spans (t < 0h) and the P10–P90 exhaustion cone. Panels below show the exact strings rendered in Vapor.app v0.10.3 and vapor tui v0.6.2."
      readingValue={`${scenario.usedPct}% used`}
      readingLabel={`Resets in +${scenario.resetHours}h · ${scenario.spansCount} spans`}
      controls={
        <>
          {FORECAST_SCENARIOS.map((item) => (
            <TufteChip
              key={item.id}
              active={item.id === scenario.id}
              onClick={() => setStateId(item.id)}
            >
              {item.chipLabel}
            </TufteChip>
          ))}
        </>
      }
      caption={
        <>
          <strong>Forecast qualification gates:</strong>{" "}
          <code>trail/quota.py</code> groups 28-day readings into{" "}
          <code>&gt;= 2pp</code> spans and requires <code>&gt;= 3</code> spans
          for P10–P90 runway ranges. Answering{" "}
          <code>fit: &quot;yes&quot; | &quot;no&quot;</code> requires{" "}
          <code>held_out &gt;= 3</code>, <code>interval_coverage &gt;= 0.60</code>
          , and <code>unexplained &lt;= 0.25 * total_delta</code>.{" "}
          <code>TrailRunways.swift</code> also enforces{" "}
          <code>now - stamp &lt;= 900</code> seconds and matching{" "}
          <code>resetsAt</code> timestamps.
        </>
      }
    >
      <div className="vb-scroll" style={{ marginBottom: 14 }}>
        <svg
          viewBox="0 0 680 218"
          role="img"
          aria-label={`Quota drawdown horizon plot on locked -6h to +24h and 0% to 100% axes for ${scenario.chipLabel}, showing ${scenario.macCopy}`}
        >
          {/* Horizontal percentage gridlines (0%, 50%, 100% ceiling) */}
          {[0, 50, 100].map((pct) => {
            const y = yForUsed(pct);
            return (
              <g key={pct}>
                <line
                  x1={56}
                  y1={y}
                  x2={656}
                  y2={y}
                  stroke={
                    pct === 100
                      ? "rgba(150,54,18,0.5)"
                      : pct === 0
                        ? "rgba(20,20,20,0.32)"
                        : "rgba(20,20,20,0.09)"
                  }
                  strokeDasharray={pct === 100 ? "4 3" : undefined}
                />
                <SvgMonoText
                  x={48}
                  y={y + 4}
                  fontSize={9.5}
                  fontWeight={pct === 100 ? 700 : 400}
                  fill={pct === 100 ? "#963612" : "#4b4b48"}
                  textAnchor="end"
                >
                  {`${pct}%`}
                </SvgMonoText>
              </g>
            );
          })}

          <SvgMonoText x={62} y={20} fontSize={9.5} fontWeight={700} fill="#963612">
            100% quota exhaustion ceiling
          </SvgMonoText>

          {/* Time ticks (-6h, 0h Now, +6h, +12h, +18h, +24h) */}
          {[-6, 0, 6, 12, 18, 24].map((h) => {
            const x = xForHour(h);
            return (
              <g key={h}>
                <line
                  x1={x}
                  y1={26}
                  x2={x}
                  y2={186}
                  stroke={
                    h === 0
                      ? "rgba(20,20,20,0.34)"
                      : "rgba(20,20,20,0.07)"
                  }
                />
                <SvgMonoText
                  x={x}
                  y={204}
                  fontSize={9.5}
                  fontWeight={h === 0 ? 700 : 400}
                  fill={h === 0 ? "#141414" : "#4b4b48"}
                  textAnchor="middle"
                >
                  {h === 0 ? "Now (0h)" : h > 0 ? `+${h}h` : `${h}h`}
                </SvgMonoText>
              </g>
            );
          })}

          {/* Shaded past observation zone */}
          <rect
            x={56}
            y={26}
            width={nowX - 56}
            height={160}
            fill="rgba(20,20,20,0.03)"
          />

          {/* Historical >= 2pp spans */}
          {scenario.historySegments.map((seg, idx) => (
            <g key={idx}>
              <line
                x1={xForHour(seg.t0)}
                y1={yForUsed(seg.u0)}
                x2={xForHour(seg.t1)}
                y2={yForUsed(seg.u1)}
                stroke="#141414"
                strokeWidth={2}
              />
              <circle
                cx={xForHour(seg.t0)}
                cy={yForUsed(seg.u0)}
                r={3}
                fill="#141414"
              />
            </g>
          ))}

          {/* Reset wall vertical marker */}
          <line
            x1={resetX}
            y1={26}
            x2={resetX}
            y2={186}
            stroke="#1d574b"
            strokeWidth={2}
            strokeDasharray="5 3"
          />
          <SvgMonoText
            x={scenario.resetHours > 19 ? resetX - 6 : resetX + 6}
            y={42}
            fontSize={9.5}
            fontWeight={700}
            fill="#1d574b"
            textAnchor={scenario.resetHours > 19 ? "end" : "start"}
          >
            {`Reset wall (+${scenario.resetHours}h)`}
          </SvgMonoText>

          {/* State 1: Cone hits 100% ceiling before reset */}
          {scenario.id === "hours-range" &&
            scenario.lowHours !== null &&
            scenario.highHours !== null &&
            scenario.medianHours !== null && (
              <g>
                <polygon
                  points={`${nowX},${nowY} ${xForHour(scenario.lowHours)},${yForUsed(100)} ${xForHour(scenario.highHours)},${yForUsed(100)}`}
                  fill="rgba(232,93,42,0.18)"
                  stroke="rgba(150,54,18,0.55)"
                  strokeWidth={1}
                />
                <line
                  x1={nowX}
                  y1={nowY}
                  x2={xForHour(scenario.medianHours)}
                  y2={yForUsed(100)}
                  stroke="#963612"
                  strokeWidth={2}
                />
                <line
                  x1={xForHour(scenario.lowHours)}
                  y1={yForUsed(100)}
                  x2={xForHour(scenario.highHours)}
                  y2={yForUsed(100)}
                  stroke="#963612"
                  strokeWidth={3.5}
                />
                <SvgMonoText
                  x={xForHour(scenario.highHours) + 8}
                  y={yForUsed(96)}
                  fontSize={10}
                  fontWeight={700}
                  fill="#963612"
                >
                  P90–P10 hits 100% in 1.0–4.5h
                </SvgMonoText>
              </g>
            )}

          {/* State 2: Cone crosses reset wall before hitting 100% */}
          {scenario.id === "reset-first" &&
            scenario.lowHours !== null &&
            scenario.highHours !== null &&
            scenario.medianHours !== null &&
            (() => {
              const fastUsedAtReset =
                scenario.usedPct +
                (scenario.remainingPct / scenario.lowHours) *
                  scenario.resetHours;
              const slowUsedAtReset =
                scenario.usedPct +
                (scenario.remainingPct / scenario.highHours) *
                  scenario.resetHours;
              const medUsedAtReset =
                scenario.usedPct +
                (scenario.remainingPct / scenario.medianHours) *
                  scenario.resetHours;
              return (
                <g>
                  <polygon
                    points={`${nowX},${nowY} ${resetX},${yForUsed(fastUsedAtReset)} ${resetX},${yForUsed(slowUsedAtReset)}`}
                    fill="rgba(29,87,75,0.18)"
                    stroke="rgba(29,87,75,0.55)"
                    strokeWidth={1}
                  />
                  <line
                    x1={nowX}
                    y1={nowY}
                    x2={resetX}
                    y2={yForUsed(medUsedAtReset)}
                    stroke="#1d574b"
                    strokeWidth={2}
                  />
                  {/* Reset drop to 0% */}
                  <line
                    x1={resetX}
                    y1={yForUsed(medUsedAtReset)}
                    x2={resetX}
                    y2={yForUsed(0)}
                    stroke="#1d574b"
                    strokeWidth={2}
                  />
                  <circle
                    cx={resetX}
                    cy={yForUsed(0)}
                    r={3.5}
                    fill="#1d574b"
                  />
                  <SvgMonoText
                    x={resetX + 8}
                    y={yForUsed(fastUsedAtReset) + 4}
                    fontSize={10}
                    fontWeight={700}
                    fill="#1d574b"
                  >
                    P90 bound (1.4h) reaches +1.0h reset at 82% used, then drops to 0%
                  </SvgMonoText>
                </g>
              );
            })()}

          {/* State 3: Unavailable (no cone drawn) */}
          {scenario.id === "unavailable" && (
            <g>
              <rect
                x={nowX + 14}
                y={114}
                width={318}
                height={42}
                rx={4}
                fill="rgba(255,255,255,0.88)"
                stroke="rgba(20,20,20,0.24)"
              />
              <SvgMonoText
                x={nowX + 24}
                y={132}
                fontSize={10}
                fontWeight={700}
                fill="#141414"
              >
                No cone drawn: only 2 spans &gt;= 2pp
              </SvgMonoText>
              <SvgMonoText
                x={nowX + 24}
                y={147}
                fontSize={9.5}
                fill="#4b4b48"
              >
                Requires &gt;= 3 spans and fresh meter (&lt;= 15m)
              </SvgMonoText>
            </g>
          )}

          {/* Current observation anchor */}
          <circle
            cx={nowX}
            cy={nowY}
            r={4.5}
            fill="#e85d2a"
            stroke="#ffffff"
            strokeWidth={1.5}
          />
          <SvgMonoText
            x={nowX - 8}
            y={nowY - 8}
            fontSize={9.5}
            fontWeight={700}
            fill="#141414"
            textAnchor="end"
          >
            {`${scenario.usedPct}%`}
          </SvgMonoText>
        </svg>
      </div>

      <div className="vb-state-readout">
        <div className="vb-detail-card">
          <div className="vb-fig-kicker">
            Rendered native copy · Vapor.app v0.10.3 &amp; vapor tui v0.6.2
          </div>
          <div style={{ marginTop: 8, marginBottom: 10 }}>
            <div
              style={{
                fontSize: "10.5px",
                fontWeight: 700,
                color: "var(--vb-muted)",
                marginBottom: 3,
              }}
            >
              macOS Settings (AccountsSection.swift):
            </div>
            <code
              style={{
                display: "block",
                padding: "7px 10px",
                borderRadius: 5,
                background: "var(--vb-surface)",
                border: "1px solid var(--vb-border-strong)",
                fontSize: "11.5px",
                fontWeight: 600,
                overflowWrap: "anywhere",
              }}
            >
              {scenario.macCopy}
            </code>
          </div>
          <div>
            <div
              style={{
                fontSize: "10.5px",
                fontWeight: 700,
                color: "var(--vb-muted)",
                marginBottom: 3,
              }}
            >
              Terminal pool view (crates/vapor-tui/src/ui.rs):
            </div>
            <code
              style={{
                display: "block",
                padding: "7px 10px",
                borderRadius: 5,
                background: "#171717",
                color: "#f2f2f0",
                fontSize: "11.5px",
                overflowWrap: "anywhere",
              }}
            >
              {scenario.tuiCopy}
            </code>
          </div>
        </div>

        <div className="vb-detail-card">
          <div className="vb-fig-kicker">
            Walk-forward validation &amp; invariant check
          </div>
          <p style={{ marginTop: 6 }}>{scenario.guardExplanation}</p>
          <dl className="vb-kv-grid" style={{ marginBottom: 0 }}>
            <div>
              <dt>Observed &gt;= 2pp spans</dt>
              <dd>
                {scenario.spansCount} spans ({scenario.heldOutCount} held out)
              </dd>
            </div>
            <div>
              <dt>Held-out P10–P90 coverage</dt>
              <dd>{scenario.coverageLabel}</dd>
            </div>
          </dl>
        </div>
      </div>
    </TufteFigure>
  );
}
