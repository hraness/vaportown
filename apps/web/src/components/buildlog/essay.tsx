import { useEffect, useRef, useState } from "react";
import type { BuildlogEssayProvider } from "@vaportown/domain";

export const PROVIDERS: Record<BuildlogEssayProvider, { label: string; color: string }> = {
  antigravity: { label: "Antigravity", color: "#a54f2d" },
  codex: { label: "Codex", color: "#2e6672" },
  claude: { label: "Claude", color: "#74618a" },
};
export const number = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 0 });
export const compact = (value: number) => value >= 1000 ? `${Number((value / 1000).toFixed(1))}k` : number(value);
export const measured = (value: number | null) => value === null ? "—" : number(value);
export function duration(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 1) return `${Math.round(minutes * 60)}s`;
  if (minutes < 60) return `${Number(minutes.toFixed(1))}m`;
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  return m === 60 ? `${h + 1}h` : m ? `${h}h ${m}m` : `${h}h`;
}
export function clock(ms: number, offset: number): string {
  return new Date(ms + offset * 60_000).toISOString().slice(11, 16);
}
export function localDate(ms: number, offset: number): string {
  return new Date(ms + offset * 60_000).toISOString().slice(0, 10);
}
export function usePlotWidth(initial = 800) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(initial);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(240, Math.round(entry.contentRect.width)));
    });
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}
export function Sparkline({ values, label }: { values: readonly number[]; label: string }) {
  const max = Math.max(1, ...values), min = Math.min(0, ...values);
  const points = values.map((value, i) => `${2 + i / Math.max(1, values.length - 1) * 100},${25 - (value - min) / Math.max(1, max - min) * 22}`).join(" ");
  return <svg className="be-spark" viewBox="0 0 104 28" role="img" aria-label={label}>
    <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.6" />
  </svg>;
}
export function ProviderMark({ provider, x = 0, y = 0, size = 4, selected = false }: {
  provider: BuildlogEssayProvider; x?: number; y?: number; size?: number; selected?: boolean;
}) {
  const properties = { fill: PROVIDERS[provider].color, stroke: selected ? "currentColor" : "var(--be-paper)", strokeWidth: selected ? 2 : 1 };
  if (provider === "codex") return <rect x={x - size} y={y - size} width={size * 2} height={size * 2} rx="1" {...properties} />;
  if (provider === "claude") return <path d={`M${x},${y - size - 1}l${size + 1},${size + 1}l-${size + 1},${size + 1}l-${size + 1},-${size + 1}Z`} {...properties} />;
  return <circle cx={x} cy={y} r={size} {...properties} />;
}
