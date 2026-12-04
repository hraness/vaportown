import { NerdGlyph } from "@vaportown/ui";
import type { AgyStep, AgyTuiState } from "../types.js";

export interface AntigravityTuiProps {
  readonly state: AgyTuiState;
}

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function quotaTone(pct: number): "ok" | "warn" | "err" {
  if (pct >= 90) return "err";
  if (pct >= 70) return "warn";
  return "ok";
}

function StepMarker({ status }: { readonly status: AgyStep["status"] }) {
  switch (status) {
    case "done":
      return (
        <span className="mk-agy-marker" data-status="done" aria-hidden="true">
          <NerdGlyph name="check" size="sm" className="mk-inline-glyph" />
        </span>
      );
    case "active":
      return (
        <span
          className="mk-agy-marker"
          data-status="active"
          aria-hidden="true"
        >
          ▸
        </span>
      );
    case "pending":
      return (
        <span
          className="mk-agy-marker"
          data-status="pending"
          aria-hidden="true"
        >
          ○
        </span>
      );
  }
}

export function AntigravityTui({ state }: AntigravityTuiProps) {
  const pct = clampPct(state.quotaPct);
  const qTone = quotaTone(pct);

  return (
    <div className="mk-tui mk-agy">
      <div className="mk-tui-head mk-agy-head">
        <div className="mk-tui-head-left">
          <span className="mk-provider-tag" data-provider="agy">
            agy
          </span>
          <span className="mk-tui-model">{state.model}</span>
          <span className="mk-tui-sep" aria-hidden="true">
            ·
          </span>
          <span className="mk-tui-account">{state.account}</span>
        </div>
        <div className="mk-tui-head-right">
          <span className="mk-tui-metric" data-tone={qTone}>
            <span className="mk-tui-metric-label">quota</span>
            <span className="mk-mini-bar" aria-hidden="true">
              <span
                className="mk-mini-bar-fill"
                style={{ width: `${pct}%` }}
              />
            </span>
            <span className="mk-num">{pct}%</span>
          </span>
        </div>
      </div>

      <div className="mk-agy-steps" role="list" aria-label="Execution steps">
        {state.steps.map((step, idx) => (
          <div
            key={`${step.status}-${idx}`}
            className="mk-agy-step"
            data-status={step.status}
            role="listitem"
          >
            <StepMarker status={step.status} />
            <span className="mk-agy-step-title">{step.title}</span>
          </div>
        ))}
      </div>

      <div className="mk-agy-tool">
        <span className="mk-agy-tool-tag">tool</span>
        <span className="mk-agy-tool-cmd">{state.activeTool}</span>
      </div>

      <div className="mk-agy-logs" aria-label="Stream output">
        {state.logLines.map((line, idx) => (
          <div key={idx} className="mk-agy-log-line">
            <span className="mk-agy-log-bar" aria-hidden="true">
              │
            </span>
            <span className="mk-agy-log-text">{line}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
