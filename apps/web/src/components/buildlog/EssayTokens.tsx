import type { CSSProperties } from "react";
import type { BuildlogTokenUsage, BuildlogWorkerTokenUsage } from "@vaportown/contracts";
import { number } from "./essay";

export const tokenNumber = (value: number | null) => value === null ? "—" :
  new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(value);

type Counter = Pick<BuildlogTokenUsage, "inputTokens" | "cachedInputTokens" | "outputTokens">;
export function measuredTraffic(rows: readonly Counter[]) {
  const measured = rows.filter(r => r.inputTokens !== null || r.outputTokens !== null);
  if (!measured.length || measured.some(row => row.inputTokens === null || row.outputTokens === null)) return null;
  const input = measured.reduce((sum, row) => sum + row.inputTokens!, 0);
  const output = measured.reduce((sum, row) => sum + row.outputTokens!, 0);
  const cache = measured.every(row => row.cachedInputTokens !== null)
    ? measured.reduce((sum, row) => sum + row.cachedInputTokens!, 0) : null;
  return { input, output, cache, total: input + output };
}

export function EssayTokenFlow({ parents, workers }: {
  parents: readonly BuildlogTokenUsage[]; workers: readonly BuildlogWorkerTokenUsage[];
}) {
  const parent = measuredTraffic(parents), worker = measuredTraffic(workers);
  const traffic = measuredTraffic([...parents, ...workers]);
  if (!traffic) return <p className="be-caption">Token traffic is unavailable for this capture.</p>;
  const parts = traffic.cache !== null ? [
    { key: "cached", label: "Cached input", value: traffic.cache, color: "#42736a" },
    { key: "other", label: "Other input", value: traffic.input - traffic.cache, color: "#b58c56" },
  ] : [{ key: "input", label: "Input", value: traffic.input, color: "#42736a" }];
  parts.push({ key: "output", label: "Output", value: traffic.output, color: "#8b493e" });
  return <figure className="be-token-flow" aria-label="Composition of measured token traffic">
    <div className="be-flow-total">{tokenNumber(traffic.total)} <small>measured tokens · input + output</small></div>
    <div className="be-flow-bar" aria-hidden="true">{parts.map(part => <i key={part.key} style={{ width: (traffic.total ? 100 * part.value / traffic.total : 0) + "%", background: part.color }} />)}</div>
    <dl className="be-flow-key">{parts.map(part => <div data-token-part={part.key} key={part.key} style={{ "--swatch": part.color } as CSSProperties}>
      <dt>{part.label}</dt><dd title={number(part.value)}>{tokenNumber(part.value)}</dd>
    </div>)}</dl>
    <figcaption>{parent && <><strong>{tokenNumber(parent.total)}</strong> in measured parent conversations. </>}
      {worker && <><strong>{tokenNumber(worker.total)}</strong> in their linked workers. </>}
      Each model call can read earlier context again. A long-running conversation can process far more input than the operator typed.</figcaption>
  </figure>;
}
