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

function gaugeFillColor(pct: number): string {
  if (pct >= 88) return "var(--mk-err)";
  if (pct >= 68) return "var(--mk-warn)";
  return "var(--mk-ok)";
}

export function VaporTui({ state }: VaporTuiProps) {
  const pooledPct = clampPct(state.pooledUsedPct);
  const fillWidth = Math.max(0, Math.min(360, (pooledPct / 100) * 360));
  const fillColor = gaugeFillColor(pooledPct);

  return (
    <div className="mk-tui mk-vapor">
      {/* 3-row crates/vapor-tui header */}
      <div className="mk-vapor-header">
        <div className="mk-vapor-row-1">
          <span className="mk-vapor-title">vapor-tui</span>
          <span className="mk-vapor-daemon">{state.daemonAddr}</span>
          <span className="mk-vapor-epoch mk-num">
            epoch #{state.swapEpoch}
          </span>
        </div>

        {/* Row 2: Anti-aliased inline SVG Kitty Graphics capacity gauge */}
        <div
          className="mk-vapor-row-2"
          aria-label={`Pooled capacity ${pooledPct}%`}
        >
          <span className="mk-vapor-gauge-label">pool</span>
          <svg
            className="mk-vapor-gauge-svg"
            viewBox="0 0 360 12"
            preserveAspectRatio="none"
            shapeRendering="geometricPrecision"
            aria-hidden="true"
          >
            <rect
              x="0"
              y="1"
              width="360"
              height="10"
              rx="2"
              fill="var(--mk-surface)"
              stroke="var(--mk-border)"
              strokeWidth="0.75"
            />
            {fillWidth > 0 ? (
              <rect
                x="0.5"
                y="1.5"
                width={Math.max(0, fillWidth - 1)}
                height="9"
                rx="1.5"
                fill={fillColor}
              />
            ) : null}
            <line
              x1="90"
              y1="1"
              x2="90"
              y2="11"
              stroke="var(--mk-bg)"
              strokeWidth="1"
              opacity="0.45"
            />
            <line
              x1="180"
              y1="1"
              x2="180"
              y2="11"
              stroke="var(--mk-bg)"
              strokeWidth="1"
              opacity="0.45"
            />
            <line
              x1="270"
              y1="1"
              x2="270"
              y2="11"
              stroke="var(--mk-bg)"
              strokeWidth="1"
              opacity="0.45"
            />
          </svg>
          <span className="mk-vapor-gauge-pct mk-num">{pooledPct}%</span>
        </div>

        {/* Row 3: Pooled telemetry stats */}
        <div className="mk-vapor-row-3 mk-num">
          <span className="mk-vapor-stat">
            <span className="mk-vapor-stat-k">sessions</span>
            <span className="mk-vapor-stat-v">{state.activeSessions}</span>
          </span>
          <span className="mk-vapor-stat">
            <span className="mk-vapor-stat-k">ready</span>
            <span className="mk-vapor-stat-v">
              {state.readyAccounts}/{state.totalAccounts}
            </span>
          </span>
          <span className="mk-vapor-stat">
            <span className="mk-vapor-stat-k">swaps</span>
            <span className="mk-vapor-stat-v">{state.swapEpoch}</span>
          </span>
        </div>
      </div>

      {/* Ranked account table */}
      <div className="mk-vapor-table-wrap">
        <table className="mk-vapor-table">
          <thead>
            <tr>
              <th>account</th>
              <th>prov</th>
              <th>state</th>
              <th className="mk-col-num">5h</th>
              <th className="mk-col-num">7d</th>
              <th>lease</th>
            </tr>
          </thead>
          <tbody>
            {state.rows.map((row) => {
              const p5 = clampPct(row.used5hPct);
              const p7 = clampPct(row.used7dPct);
              const t5 = usageTone(p5);
              const t7 = usageTone(p7);

              return (
                <tr
                  key={row.accountId}
                  className="mk-vapor-tr"
                  data-selected={row.selected ? "true" : undefined}
                >
                  <td className="mk-vapor-acct">
                    <span className="mk-vapor-sel-mark" aria-hidden="true">
                      {row.selected ? "▸" : " "}
                    </span>
                    <span>{row.accountId}</span>
                  </td>
                  <td>
                    <span
                      className="mk-provider-tag mk-provider-tag-sm"
                      data-provider={row.provider}
                    >
                      {row.provider}
                    </span>
                  </td>
                  <td>
                    <span
                      className="mk-readiness-pill"
                      data-tone={readinessTone(row.readiness)}
                    >
                      {row.readiness}
                    </span>
                  </td>
                  <td className="mk-col-num">
                    <span className="mk-vapor-bar-cell" data-tone={t5}>
                      <span className="mk-mini-bar" aria-hidden="true">
                        <span
                          className="mk-mini-bar-fill"
                          style={{ width: `${p5}%` }}
                        />
                      </span>
                      <span className="mk-num">{p5}%</span>
                    </span>
                  </td>
                  <td className="mk-col-num">
                    <span className="mk-vapor-bar-cell" data-tone={t7}>
                      <span className="mk-mini-bar" aria-hidden="true">
                        <span
                          className="mk-mini-bar-fill"
                          style={{ width: `${p7}%` }}
                        />
                      </span>
                      <span className="mk-num">{p7}%</span>
                    </span>
                  </td>
                  <td className="mk-vapor-lease">{row.lease}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Footer with lastEvent */}
      <div className="mk-vapor-footer">
        <span className="mk-vapor-event-tag">event</span>
        <span className="mk-vapor-event-text">{state.lastEvent}</span>
        <span className="mk-vapor-keys">j/k · s swap · q</span>
      </div>
    </div>
  );
}
