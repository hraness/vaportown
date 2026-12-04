import { NerdGlyph } from "@vaportown/ui";
import type { CodexDiffLine, CodexTuiState } from "../types.js";

export interface CodexTuiProps {
  readonly state: CodexTuiState;
}

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function quotaTone(pct: number): "ok" | "warn" | "err" {
  if (pct >= 90) return "err";
  if (pct >= 70) return "warn";
  return "ok";
}

function diffMarker(kind: CodexDiffLine["kind"]): string {
  switch (kind) {
    case "add":
      return "+";
    case "del":
      return "-";
    case "hunk":
      return "@";
    case "ctx":
      return " ";
  }
}

interface NumberedDiffLine {
  readonly kind: CodexDiffLine["kind"];
  readonly text: string;
  readonly lineNum: string;
}

function numberDiffLines(
  lines: readonly CodexDiffLine[],
): readonly NumberedDiffLine[] {
  let oldLine = 42;
  let newLine = 42;
  const result: NumberedDiffLine[] = [];

  for (const line of lines) {
    if (line.kind === "hunk") {
      const match = /@@\s*-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s*@@/.exec(
        line.text,
      );
      if (match) {
        const parsedOld = Number.parseInt(match[1] ?? "", 10);
        const parsedNew = Number.parseInt(match[2] ?? "", 10);
        if (!Number.isNaN(parsedOld)) oldLine = parsedOld;
        if (!Number.isNaN(parsedNew)) newLine = parsedNew;
      }
      result.push({ kind: line.kind, text: line.text, lineNum: "··" });
      continue;
    }

    if (line.kind === "del") {
      result.push({
        kind: line.kind,
        text: line.text,
        lineNum: String(oldLine),
      });
      oldLine += 1;
      continue;
    }

    if (line.kind === "add") {
      result.push({
        kind: line.kind,
        text: line.text,
        lineNum: String(newLine),
      });
      newLine += 1;
      continue;
    }

    result.push({
      kind: line.kind,
      text: line.text,
      lineNum: String(newLine),
    });
    oldLine += 1;
    newLine += 1;
  }

  return result;
}

export function CodexTui({ state }: CodexTuiProps) {
  const pct = clampPct(state.quota5hPct);
  const qTone = quotaTone(pct);
  const numberedDiff = numberDiffLines(state.diff);

  let additions = 0;
  let deletions = 0;
  for (const line of state.diff) {
    if (line.kind === "add") additions += 1;
    else if (line.kind === "del") deletions += 1;
  }

  return (
    <div className="mk-tui mk-codex">
      <div className="mk-tui-head mk-codex-head">
        <div className="mk-tui-head-left">
          <span className="mk-provider-tag" data-provider="codex">
            codex
          </span>
          <span className="mk-tui-model">{state.model}</span>
          <span className="mk-tui-sep" aria-hidden="true">
            ·
          </span>
          <span className="mk-tui-account">{state.account}</span>
          <span className="mk-codex-turn">{state.turnLabel}</span>
        </div>
        <div className="mk-tui-head-right">
          {state.resetCreditAvailable ? (
            <span className="mk-codex-credit">reset credit</span>
          ) : null}
          <span className="mk-tui-metric" data-tone={qTone}>
            <span className="mk-tui-metric-label">5h</span>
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

      {state.resetBanner ? (
        <div
          className="mk-tui-banner"
          data-tone={state.resetBanner.tone}
          role="status"
        >
          <span className="mk-tui-banner-dot" aria-hidden="true" />
          <span className="mk-tui-banner-text">{state.resetBanner.text}</span>
        </div>
      ) : null}

      <div className="mk-codex-diff">
        <div className="mk-codex-diff-head">
          <span className="mk-codex-file">
            <NerdGlyph name="fileCode" size="sm" className="mk-inline-glyph" />
            <span>{state.filePath}</span>
          </span>
          <span className="mk-codex-diff-stats mk-num">
            <span className="mk-diff-stat-add">+{additions}</span>
            <span className="mk-diff-stat-del">-{deletions}</span>
          </span>
        </div>
        <div className="mk-codex-diff-body" role="region" aria-label="Diff">
          {numberedDiff.map((line, idx) => (
            <div
              key={`${line.kind}-${idx}`}
              className="mk-diff-line"
              data-kind={line.kind}
            >
              <span className="mk-diff-lnum mk-num" aria-hidden="true">
                {line.lineNum}
              </span>
              <span className="mk-diff-gutter" aria-hidden="true">
                {diffMarker(line.kind)}
              </span>
              <span className="mk-diff-text">{line.text}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mk-tui-prompt mk-codex-prompt">
        <span className="mk-codex-prompt-chevron" aria-hidden="true">
          ›
        </span>
        <span className="mk-tui-prompt-text">{state.prompt}</span>
        <span className="mk-tui-prompt-hint">⏎ apply · esc</span>
      </div>
    </div>
  );
}
