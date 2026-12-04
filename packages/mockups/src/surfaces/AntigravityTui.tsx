import type { AgyStep, AgyTuiState } from "../types.js";

export interface AntigravityTuiProps {
  readonly state: AgyTuiState;
}

function formatAgyModel(model: string): string {
  if (model.toLowerCase() === "gemini-3-pro") {
    return "Gemini 4 Neon";
  }
  return model;
}

function StepMarker({ status }: { readonly status: AgyStep["status"] }) {
  switch (status) {
    case "done":
      return (
        <span className="mk-agy-marker" data-status="done" aria-hidden="true">
          ✓
        </span>
      );
    case "active":
      return (
        <span
          className="mk-agy-marker"
          data-status="active"
          aria-hidden="true"
        >
          ◐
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

type ParsedLine =
  | { readonly kind: "prompt"; readonly text: string }
  | { readonly kind: "thought"; readonly text: string }
  | {
      readonly kind: "tool";
      readonly tone: "ok" | "accent" | "warn";
      readonly text: string;
      readonly hint?: string | undefined;
    };

function classifyLogLine(raw: string): ParsedLine {
  const trimmed = raw.trim();
  if (trimmed.startsWith("> ") || trimmed.startsWith("❯ ")) {
    return { kind: "prompt", text: trimmed.slice(2).trim() };
  }
  if (trimmed.startsWith("○ ") || trimmed.startsWith("Thought ")) {
    const clean = trimmed.startsWith("○ ") ? trimmed.slice(2).trim() : trimmed;
    return { kind: "thought", text: clean };
  }
  if (trimmed.startsWith("● ")) {
    const clean = trimmed.slice(2).trim();
    const isRunning = /^running\b/i.test(clean);
    const expandIdx = clean.indexOf("(ctrl+o");
    if (expandIdx > 0) {
      return {
        kind: "tool",
        tone: isRunning ? "accent" : "ok",
        text: clean.slice(0, expandIdx).trim(),
        hint: clean.slice(expandIdx).trim(),
      };
    }
    return {
      kind: "tool",
      tone: isRunning ? "accent" : "ok",
      text: clean,
    };
  }
  const withoutTs = trimmed.replace(/^\[\d{2}:\d{2}\]\s*/, "");
  return {
    kind: "tool",
    tone: /pass|valid|green|done|ok|edited|ran/i.test(withoutTs) ? "ok" : "accent",
    text: withoutTs,
  };
}

export function AntigravityTui({ state }: AntigravityTuiProps) {
  const parsedLogs = state.logLines.map(classifyLogLine);
  const hasExplicitPrompt = parsedLogs.some((l) => l.kind === "prompt");
  const hasExplicitThought = parsedLogs.some((l) => l.kind === "thought");

  const doneCount = state.steps.filter((s) => s.status === "done").length;
  const isIdle = /^idle\b/i.test(state.activeTool.trim());
  const modelLabel = formatAgyModel(state.model);

  const syntheticPrompt =
    state.steps[0]?.title
      ? `${state.steps[0].title} and verify deterministic OSC 7501 transitions`
      : "Verify workspace changes and run checks";

  return (
    <div className="mk-tui mk-agy">
      <div className="mk-agy-transcript" aria-label="Antigravity transcript">
        {!hasExplicitPrompt ? (
          <div className="mk-agy-user-prompt">{syntheticPrompt}</div>
        ) : null}

        {!hasExplicitThought ? (
          <div className="mk-agy-thought">
            <span className="mk-agy-thought-glyph" aria-hidden="true">
              ○
            </span>
            <span>Thought for 14.9s (...)</span>
          </div>
        ) : null}

        {parsedLogs.map((entry, idx) => {
          if (entry.kind === "prompt") {
            return (
              <div key={idx} className="mk-agy-user-prompt">
                {entry.text}
              </div>
            );
          }
          if (entry.kind === "thought") {
            return (
              <div key={idx} className="mk-agy-thought">
                <span className="mk-agy-thought-glyph" aria-hidden="true">
                  ○
                </span>
                <span>{entry.text}</span>
              </div>
            );
          }
          return (
            <div key={idx} className="mk-agy-tool-line" data-tone={entry.tone}>
              <span className="mk-agy-dot" aria-hidden="true">
                ●
              </span>
              <span className="mk-agy-tool-text">{entry.text}</span>
              {entry.hint ? (
                <span className="mk-agy-tool-hint">{entry.hint}</span>
              ) : null}
            </div>
          );
        })}

        {doneCount > 0 && !parsedLogs.some((l) => l.kind === "tool" && /^Ran |^Edited /.test(l.text)) ? (
          <div className="mk-agy-tool-line" data-tone="ok">
            <span className="mk-agy-dot" aria-hidden="true">
              ●
            </span>
            <span className="mk-agy-tool-text">
              Ran {Math.max(2, doneCount)} commands
            </span>
          </div>
        ) : null}

        {/* Clean flat step checklist (zero nested cards) */}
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

        {/* Live running / completed tool line */}
        {state.activeTool.trim().length > 0 ? (
          <div
            className="mk-agy-tool-line"
            data-tone={isIdle ? "ok" : "accent"}
          >
            <span className="mk-agy-dot" aria-hidden="true">
              ●
            </span>
            <span className="mk-agy-tool-text">
              {isIdle
                ? `Edited 3 files · ${state.activeTool}`
                : `Running (${state.activeTool})`}
            </span>
            {!isIdle ? (
              <span className="mk-agy-tool-hint">(ctrl+o to expand)</span>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Thin hairline separator + bottom input (> █) */}
      <div className="mk-agy-input-row">
        <span className="mk-agy-input-chevron" aria-hidden="true">
          &gt;
        </span>
        <span className="mk-agy-cursor" aria-hidden="true" />
      </div>

      {/* Clean bottom footer */}
      <div className="mk-agy-footer">
        <span className="mk-agy-footer-cancel">esc to cancel</span>
        <span className="mk-agy-footer-model">
          auto · {modelLabel} · medium
        </span>
      </div>
    </div>
  );
}
