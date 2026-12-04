import type { CodexDiffLine, CodexTuiState } from "../types.js";

export interface CodexTuiProps {
  readonly state: CodexTuiState;
}

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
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
      result.push({ kind: line.kind, text: line.text, lineNum: "  " });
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
  const ctxLeft = Math.max(0, 100 - pct);
  const numberedDiff = numberDiffLines(state.diff);

  let additions = 0;
  let deletions = 0;
  for (const line of state.diff) {
    if (line.kind === "add") additions += 1;
    else if (line.kind === "del") deletions += 1;
  }

  return (
    <div className="mk-tui mk-cx">
      <div className="mk-cx-scroll">
        {/* Authentic OpenAI Codex Rust (ratatui) Unicode rounded header box */}
        <div className="mk-cx-box" aria-label="OpenAI Codex header">
          <div className="mk-cx-box-edge" aria-hidden="true">
            <span>╭</span>
            <span className="mk-cx-box-fill">{"─".repeat(96)}</span>
            <span>╮</span>
          </div>
          <div className="mk-cx-box-row">
            <span className="mk-cx-box-side" aria-hidden="true">
              │
            </span>
            <span className="mk-cx-box-content">
              <span className="mk-cx-logo">&gt;_</span>{" "}
              <span className="mk-cx-title">OpenAI Codex</span>{" "}
              <span className="mk-cx-dim">(v0.42.0)</span>
            </span>
            <span className="mk-cx-box-side" aria-hidden="true">
              │
            </span>
          </div>
          <div className="mk-cx-box-row">
            <span className="mk-cx-box-side" aria-hidden="true">
              │
            </span>
            <span className="mk-cx-box-content">
              <span className="mk-cx-dim">model:     </span>
              <span>{state.model}</span>
              <span className="mk-cx-dim"> · reasoning: high</span>
            </span>
            <span className="mk-cx-box-side" aria-hidden="true">
              │
            </span>
          </div>
          <div className="mk-cx-box-row">
            <span className="mk-cx-box-side" aria-hidden="true">
              │
            </span>
            <span className="mk-cx-box-content">
              <span className="mk-cx-dim">directory: </span>
              <span>~/src/vapor</span>
              <span className="mk-cx-dim"> · {state.account}</span>
            </span>
            <span className="mk-cx-box-side" aria-hidden="true">
              │
            </span>
          </div>
          <div className="mk-cx-box-edge" aria-hidden="true">
            <span>╰</span>
            <span className="mk-cx-box-fill">{"─".repeat(96)}</span>
            <span>╯</span>
          </div>
        </div>

        {/* User prompt band (full-width dark-gray tint, no rounded border) */}
        <div className="mk-cx-user-band">
          <span className="mk-cx-chevron" aria-hidden="true">
            ›
          </span>
          <span className="mk-cx-user-text">
            {state.turnLabel} — {state.filePath}
          </span>
        </div>

        {/* Italic dimmed reasoning / status line */}
        {state.resetBanner ? (
          <div
            className="mk-cx-reasoning"
            data-tone={state.resetBanner.tone}
            role="status"
          >
            {state.resetBanner.text}
          </div>
        ) : null}

        {/* Tool bullet + plain monospaced unified diff (zero cards) */}
        <div className="mk-cx-bullet-row">
          <span className="mk-cx-bullet" aria-hidden="true">
            •
          </span>
          <span className="mk-cx-bullet-text">
            <span className="mk-cx-strong">Edited</span> {state.filePath}{" "}
            <span className="mk-cx-add-count">+{additions}</span>{" "}
            <span className="mk-cx-del-count">-{deletions}</span>
          </span>
        </div>

        <div className="mk-cx-diff" role="region" aria-label="Diff">
          {numberedDiff.map((line, idx) => (
            <div
              key={`${line.kind}-${idx}`}
              className="mk-cx-diff-line"
              data-kind={line.kind}
            >
              <span className="mk-cx-diff-lnum mk-num" aria-hidden="true">
                {line.lineNum}
              </span>
              <span className="mk-cx-diff-gutter" aria-hidden="true">
                {diffMarker(line.kind)}
              </span>
              <span className="mk-cx-diff-text">{line.text}</span>
            </div>
          ))}
        </div>

        {/* Command execution summary with • and └ */}
        <div className="mk-cx-cmd-block">
          <div className="mk-cx-bullet-row">
            <span className="mk-cx-bullet" aria-hidden="true">
              •
            </span>
            <span className="mk-cx-bullet-text">
              <span className="mk-cx-strong">Ran</span>{" "}
              <span className="mk-cx-dim">cargo test -p vapord</span>
            </span>
          </div>
          <div className="mk-cx-cmd-out">
            <span className="mk-cx-tree" aria-hidden="true">
              └
            </span>
            <span className="mk-cx-dim">
              42 passed; 0 failed (0.8s)
              {state.resetCreditAvailable ? " · reset credit ready" : ""}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom composer: › prompt + solid block cursor + dim status line */}
      <div className="mk-cx-composer">
        <div className="mk-cx-input-row">
          <span className="mk-cx-chevron" aria-hidden="true">
            ›
          </span>
          <span className="mk-cx-input-text">
            {state.prompt}
            <span className="mk-term-cursor" aria-hidden="true" />
          </span>
        </div>
        <div className="mk-cx-status mk-num">
          {state.model} high · {ctxLeft}% context left · ? for shortcuts
        </div>
      </div>
    </div>
  );
}
