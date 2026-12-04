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

function formatDaemonLabel(daemonAddr: string): string {
  const trimmed = daemonAddr.trim();
  if (trimmed.startsWith("vapord")) return trimmed;
  const colonIdx = trimmed.lastIndexOf(":");
  if (colonIdx !== -1 && colonIdx < trimmed.length - 1) {
    return `vapord ${trimmed.slice(colonIdx)}`;
  }
  return `vapord ${trimmed}`;
}

function isResetEligible(row: VaporPoolRow): boolean {
  return (
    row.readiness === "RESETTING" ||
    (row.readiness === "LIMITED" && row.used5hPct >= 95)
  );
}

function hasActiveLease(row: VaporPoolRow): boolean {
  return row.lease.trim() !== "" && row.lease.trim() !== "—";
}

export function VaporTui({ state }: VaporTuiProps) {
  const pooledPct = clampPct(state.pooledUsedPct);
  const fillWidth = Math.max(0, Math.min(140, (pooledPct / 100) * 140));
  const fillColor = gaugeFillColor(pooledPct);
  const daemonLabel = formatDaemonLabel(state.daemonAddr);
  const readyTone = state.readyAccounts > 0 ? "ok" : "warn";
  const activeLeases = state.rows.filter(hasActiveLease);

  return (
    <div className="mk-tui mk-vapor">
      {/* 3-row rounded-border Ratatui header box (crates/vapor-tui/src/ui.rs) */}
      <div className="mk-vapor-header-box">
        <div className="mk-vapor-header-left">
          <span className="mk-vapor-badge">VAPOR</span>
          <span className="mk-vapor-summary">rex home · local</span>
          <span className="mk-vapor-sep" aria-hidden="true">
            ·
          </span>
          <span className="mk-vapor-daemon-pill">{daemonLabel}</span>
          <span className="mk-vapor-gfx-pill">KITTY GFX</span>
          <span className="mk-vapor-sep" aria-hidden="true">
            ·
          </span>
          <span className="mk-vapor-ready mk-num" data-tone={readyTone}>
            {state.readyAccounts}/{state.totalAccounts} ready
          </span>
          <span className="mk-vapor-sep" aria-hidden="true">
            ·
          </span>
          <span className="mk-vapor-sess mk-num">
            {state.activeSessions} sess
          </span>
        </div>

        {/* Right-aligned smooth anti-aliased Kitty Graphics capacity gauge */}
        <div
          className="mk-vapor-header-gauge"
          aria-label={`Pooled capacity ${pooledPct}%`}
        >
          <span className="mk-vapor-epoch mk-num">ep#{state.swapEpoch}</span>
          <svg
            className="mk-vapor-gauge-svg"
            viewBox="0 0 140 12"
            preserveAspectRatio="none"
            shapeRendering="geometricPrecision"
            aria-hidden="true"
          >
            <rect
              x="0.5"
              y="1"
              width="139"
              height="10"
              rx="3"
              fill="var(--mk-surface)"
              stroke="var(--mk-border)"
              strokeWidth="0.75"
            />
            {fillWidth > 0 ? (
              <rect
                x="1"
                y="1.5"
                width={Math.max(0, fillWidth - 2)}
                height="9"
                rx="2.2"
                fill={fillColor}
              />
            ) : null}
            <line
              x1="35"
              y1="1.5"
              x2="35"
              y2="10.5"
              stroke="var(--mk-bg)"
              strokeWidth="0.9"
              opacity="0.45"
            />
            <line
              x1="70"
              y1="1.5"
              x2="70"
              y2="10.5"
              stroke="var(--mk-bg)"
              strokeWidth="0.9"
              opacity="0.45"
            />
            <line
              x1="105"
              y1="1.5"
              x2="105"
              y2="10.5"
              stroke="var(--mk-bg)"
              strokeWidth="0.9"
              opacity="0.45"
            />
          </svg>
          <span className="mk-vapor-gauge-pct mk-num">{pooledPct}%</span>
        </div>
      </div>

      {/* Rounded-border Account Pool & Quota table */}
      <section
        className="mk-vapor-panel mk-vapor-panel-active"
        aria-label="Account Pool & Quota"
      >
        <div className="mk-vapor-panel-legend">Account Pool &amp; Quota</div>
        <div className="mk-vapor-table-wrap">
          <table className="mk-vapor-table">
            <thead>
              <tr>
                <th className="mk-col-rank">#</th>
                <th>Provider</th>
                <th>Account</th>
                <th>Readiness</th>
                <th className="mk-col-num">5h Usage</th>
                <th className="mk-col-num">7d Usage</th>
                <th className="mk-col-num">Sess</th>
                <th className="mk-col-reset">Reset</th>
              </tr>
            </thead>
            <tbody>
              {state.rows.map((row, idx) => {
                const p5 = clampPct(row.used5hPct);
                const p7 = clampPct(row.used7dPct);
                const t5 = usageTone(p5);
                const t7 = usageTone(p7);
                const leased = hasActiveLease(row);
                const resetEligible = isResetEligible(row);

                return (
                  <tr
                    key={row.accountId}
                    className="mk-vapor-tr"
                    data-selected={row.selected ? "true" : undefined}
                  >
                    <td className="mk-col-rank mk-num">
                      {String(idx + 1).padStart(2, " ")}
                    </td>
                    <td>
                      <span
                        className="mk-provider-tag mk-provider-tag-sm"
                        data-provider={row.provider}
                      >
                        {row.provider}
                      </span>
                    </td>
                    <td className="mk-vapor-acct">{row.accountId}</td>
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
                    <td
                      className="mk-col-num mk-num mk-vapor-sess-cell"
                      data-active={leased ? "true" : undefined}
                    >
                      {leased ? "1(1F)" : "0"}
                    </td>
                    <td className="mk-col-reset">
                      {resetEligible ? (
                        <span className="mk-vapor-reset-badge">RESET</span>
                      ) : (
                        <span className="mk-vapor-reset-none">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Rounded-border Active Sessions sub-panel */}
      <section className="mk-vapor-panel mk-vapor-sessions-panel" aria-label="Active Sessions">
        <div className="mk-vapor-panel-legend">Active Sessions</div>
        {activeLeases.length === 0 ? (
          <div className="mk-vapor-sessions-empty">No active sessions.</div>
        ) : (
          <div className="mk-vapor-sessions-list">
            {activeLeases.map((row) => (
              <div key={`${row.lease}-${row.accountId}`} className="mk-vapor-session-row">
                <span className="mk-vapor-session-id mk-num">{row.lease}</span>
                <span className="mk-vapor-session-host">rex-home</span>
                <span
                  className="mk-provider-tag mk-provider-tag-sm"
                  data-provider={row.provider}
                >
                  {row.provider}
                </span>
                <span className="mk-vapor-session-acct">{row.accountId}</span>
                <span className="mk-vapor-session-tier">Frontier</span>
                <span className="mk-vapor-session-ttl mk-num">4m12s</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Status line + keybinding hint bar */}
      <div className="mk-vapor-footer">
        <div className="mk-vapor-status-line">
          <span className="mk-vapor-status-dot" aria-hidden="true">
            ●
          </span>
          <span className="mk-vapor-event-text">{state.lastEvent}</span>
        </div>
        <div className="mk-vapor-keybar">
          <span className="mk-vapor-key-item">
            <kbd className="mk-vapor-key">q</kbd> quit
          </span>
          <span className="mk-vapor-sep" aria-hidden="true">
            ·
          </span>
          <span className="mk-vapor-key-item">
            <kbd className="mk-vapor-key">Tab</kbd> pane
          </span>
          <span className="mk-vapor-sep" aria-hidden="true">
            ·
          </span>
          <span className="mk-vapor-key-item">
            <kbd className="mk-vapor-key">r</kbd> probe
          </span>
          <span className="mk-vapor-sep" aria-hidden="true">
            ·
          </span>
          <span className="mk-vapor-key-item">
            <kbd className="mk-vapor-key">c</kbd> claim-reset
          </span>
        </div>
      </div>
    </div>
  );
}
