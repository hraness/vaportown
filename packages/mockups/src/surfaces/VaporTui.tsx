import type { VaporPoolRow, VaporTuiState } from "../types.js";

export interface VaporTuiProps {
  readonly state: VaporTuiState;
}

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function usageTone(pct: number): "ok" | "warn" | "err" {
  if (pct >= 88) return "err";
  if (pct >= 68) return "warn";
  return "ok";
}

function readinessTone(
  readiness: VaporPoolRow["readiness"],
): "ok" | "accent" | "err" | "warn" {
  switch (readiness) {
    case "READY":
      return "ok";
    case "ACTIVE":
      return "accent";
    case "LIMITED":
      return "err";
    case "RESETTING":
      return "warn";
  }
}

function blockGauge(pct: number, cells: number): {
  readonly filled: string;
  readonly empty: string;
} {
  const clamped = clampPct(pct);
  const filledCount = Math.round((clamped / 100) * cells);
  return {
    filled: "█".repeat(filledCount),
    empty: "░".repeat(Math.max(0, cells - filledCount)),
  };
}

function padRight(str: string, len: number): string {
  if (str.length >= len) return str.slice(0, len);
  return str + " ".repeat(len - str.length);
}

function padLeft(str: string, len: number): string {
  if (str.length >= len) return str.slice(0, len);
  return " ".repeat(len - str.length) + str;
}

export function VaporTui({ state }: VaporTuiProps) {
  const pooledPct = clampPct(state.pooledUsedPct);
  const pooledTone = usageTone(pooledPct);
  const pooledGauge = blockGauge(pooledPct, 16);

  return (
    <div className="mk-tui mk-vp">
      {/* Authentic ratatui Unicode box-drawing header */}
      <div className="mk-vp-box">
        <div className="mk-vp-edge" aria-hidden="true">
          <span>┌─ </span>
          <span className="mk-vp-title">vapor pool</span>
          <span> </span>
          <span className="mk-vp-fill">{"─".repeat(88)}</span>
          <span>┐</span>
        </div>
        <div className="mk-vp-row">
          <span className="mk-vp-side" aria-hidden="true">
            │
          </span>
          <span className="mk-vp-cell-line mk-num">
            <span className="mk-vp-ok">●</span>{" "}
            <span>{state.daemonAddr}</span>
            <span className="mk-vp-dim"> · </span>
            <span className="mk-vp-ok">
              {state.readyAccounts}/{state.totalAccounts} ready
            </span>
            <span className="mk-vp-dim"> · </span>
            <span>{state.activeSessions} sess</span>
            <span className="mk-vp-dim"> · ep#{state.swapEpoch}</span>
          </span>
          <span className="mk-vp-side" aria-hidden="true">
            │
          </span>
        </div>
        <div className="mk-vp-row">
          <span className="mk-vp-side" aria-hidden="true">
            │
          </span>
          <span className="mk-vp-cell-line mk-num">
            <span className="mk-vp-dim">capacity  </span>
            <span className="mk-vp-gauge" data-tone={pooledTone}>
              <span className="mk-vp-gauge-fill">{pooledGauge.filled}</span>
              <span className="mk-vp-gauge-empty">{pooledGauge.empty}</span>
            </span>{" "}
            <span className="mk-vp-gauge-pct" data-tone={pooledTone}>
              {padLeft(`${pooledPct}%`, 4)}
            </span>
          </span>
          <span className="mk-vp-side" aria-hidden="true">
            │
          </span>
        </div>
        <div className="mk-vp-edge" aria-hidden="true">
          <span>└</span>
          <span className="mk-vp-fill">{"─".repeat(96)}</span>
          <span>┘</span>
        </div>
      </div>

      {/* Authentic ratatui Unicode box-drawing account pool table */}
      <div className="mk-vp-box mk-vp-box-grow">
        <div className="mk-vp-edge" aria-hidden="true">
          <span>┌─ </span>
          <span className="mk-vp-title">accounts</span>
          <span> </span>
          <span className="mk-vp-fill">{"─".repeat(88)}</span>
          <span>┐</span>
        </div>

        <div className="mk-vp-row mk-vp-thead">
          <span className="mk-vp-side" aria-hidden="true">
            │
          </span>
          <span className="mk-vp-table-line mk-vp-dim">
            {"  "}
            {padRight("PROV", 7)}
            {padRight("ACCOUNT", 15)}
            {padRight("STATE", 10)}
            {padRight("5H QUOTA", 16)}
            {padLeft("7D", 4)}
            {"  "}
            {padRight("LEASE", 6)}
          </span>
          <span className="mk-vp-side" aria-hidden="true">
            │
          </span>
        </div>

        <div className="mk-vp-tbody">
          {state.rows.map((row, idx) => {
            const p5 = clampPct(row.used5hPct);
            const p7 = clampPct(row.used7dPct);
            const g5 = blockGauge(p5, 10);
            const t5 = usageTone(p5);
            const rTone = readinessTone(row.readiness);

            return (
              <div
                key={row.accountId}
                className="mk-vp-row mk-vp-tr"
                data-selected={row.selected ? "true" : undefined}
              >
                <span className="mk-vp-side" aria-hidden="true">
                  │
                </span>
                <span className="mk-vp-table-line mk-num">
                  <span className={row.selected ? "mk-vp-accent" : "mk-vp-dim"}>
                    {row.selected ? "▸ " : `${idx + 1} `}
                  </span>
                  <span
                    className="mk-vp-prov"
                    data-provider={row.provider}
                  >
                    {padRight(row.provider, 7)}
                  </span>
                  <span className="mk-vp-acct">
                    {padRight(row.accountId, 15)}
                  </span>
                  <span className="mk-vp-state" data-tone={rTone}>
                    {padRight(row.readiness, 10)}
                  </span>
                  <span className="mk-vp-gauge" data-tone={t5}>
                    <span className="mk-vp-gauge-fill">{g5.filled}</span>
                    <span className="mk-vp-gauge-empty">{g5.empty}</span>
                  </span>
                  <span className="mk-vp-pct" data-tone={t5}>
                    {padLeft(`${p5}%`, 5)}{" "}
                  </span>
                  <span className="mk-vp-dim">
                    {padLeft(`${p7}%`, 4)}
                    {"  "}
                  </span>
                  <span
                    className={
                      row.lease !== "—" ? "mk-vp-fg" : "mk-vp-dim"
                    }
                  >
                    {padRight(row.lease, 6)}
                  </span>
                </span>
                <span className="mk-vp-side" aria-hidden="true">
                  │
                </span>
              </div>
            );
          })}
        </div>

        <div className="mk-vp-edge" aria-hidden="true">
          <span>└</span>
          <span className="mk-vp-fill">{"─".repeat(96)}</span>
          <span>┘</span>
        </div>
      </div>

      {/* Event line + pure terminal keybind footer */}
      <div className="mk-vp-footer">
        <div className="mk-vp-event">
          <span className="mk-vp-ok" aria-hidden="true">
            ●
          </span>{" "}
          <span>{state.lastEvent}</span>
        </div>
        <div className="mk-vp-keys">
          <span className="mk-vp-key">[r]</span> rotate{"  "}
          <span className="mk-vp-key">[p]</span> pause{"  "}
          <span className="mk-vp-key">[c]</span> claim{"  "}
          <span className="mk-vp-key">[q]</span> quit
        </div>
      </div>
    </div>
  );
}
