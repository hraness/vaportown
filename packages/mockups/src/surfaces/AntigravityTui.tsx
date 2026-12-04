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
          ●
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
      readonly verb: string;
      readonly rest: string;
      readonly hint?: string | undefined;
    }
  | { readonly kind: "bullet"; readonly text: string };

function splitVerbRest(text: string): {
  readonly verb: string;
  readonly rest: string;
} {
  const idx = text.indexOf(" ");
  if (idx === -1) return { verb: text, rest: "" };
  return { verb: text.slice(0, idx), rest: text.slice(idx + 1) };
}

function classifyLogLine(raw: string): ParsedLine {
  const trimmed = raw.trim();
  if (trimmed.startsWith("> ") || trimmed.startsWith("❯ ")) {
    return { kind: "prompt", text: trimmed.slice(2).trim() };
  }
  if (trimmed.startsWith("○ ") || trimmed.startsWith("Thought ")) {
    const clean = trimmed.startsWith("○ ") ? trimmed.slice(2).trim() : trimmed;
    return { kind: "thought", text: clean };
  }
  if (trimmed.startsWith("• ")) {
    return { kind: "bullet", text: trimmed.slice(2).trim() };
  }
  if (trimmed.startsWith("● ")) {
    const clean = trimmed.slice(2).trim();
    const isRunning = /^running\b/i.test(clean);
    const isEdited = /^edited\b/i.test(clean);
    const expandIdx = clean.indexOf("(ctrl+o");
    const main = expandIdx > 0 ? clean.slice(0, expandIdx).trim() : clean;
    const hint = expandIdx > 0 ? clean.slice(expandIdx).trim() : undefined;
    const { verb, rest } = splitVerbRest(main);
    return {
      kind: "tool",
      tone: isRunning || isEdited ? "warn" : "ok",
      verb,
      rest,
      hint,
    };
  }
  const withoutTs = trimmed.replace(/^\[\d{2}:\d{2}\]\s*/, "");
  return {
    kind: "bullet",
    text: withoutTs,
  };
}

export function AntigravityTui({ state }: AntigravityTuiProps) {
  const parsedLogs = state.logLines.map(classifyLogLine);
  const hasExplicitPrompt = parsedLogs.some((l) => l.kind === "prompt");
  const hasExplicitThought = parsedLogs.some((l) => l.kind === "thought");

  const doneCount = state.steps.filter((s) => s.status === "done").length;
  const totalCount = state.steps.length;
  const activeStep = state.steps.find((s) => s.status === "active");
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
          <div className="mk-agy-user-band">
            <span className="mk-agy-user-chevron" aria-hidden="true">
              &gt;
            </span>
            <span className="mk-agy-user-text">{syntheticPrompt}</span>
          </div>
        ) : null}

        {!hasExplicitThought ? (
          <div className="mk-agy-thought">
            <span className="mk-agy-thought-glyph" aria-hidden="true">
              ○
            </span>
            <span>Thought for 18.4s (...)</span>
          </div>
        ) : null}

        <div className="mk-agy-tool-line" data-tone="ok">
          <span className="mk-agy-dot" aria-hidden="true">
            ●
          </span>
          <span className="mk-agy-tool-verb">Explored</span>
          <span className="mk-agy-tool-rest">3 searches (...)</span>
        </div>

        <div className="mk-agy-tool-line" data-tone="ok">
          <span className="mk-agy-dot" aria-hidden="true">
            ●
          </span>
          <span className="mk-agy-tool-verb">Spawned</span>
          <span className="mk-agy-tool-rest">1 subagent</span>
        </div>

        {doneCount > 0 ? (
          <div className="mk-agy-tool-line" data-tone="ok">
            <span className="mk-agy-dot" aria-hidden="true">
              ●
            </span>
            <span className="mk-agy-tool-verb">Ran</span>
            <span className="mk-agy-tool-rest">
              {Math.max(2, doneCount)} commands (...)
            </span>
            <span className="mk-agy-tool-hint">(ctrl+o to expand)</span>
          </div>
        ) : null}

        {parsedLogs.map((entry, idx) => {
          if (entry.kind === "prompt") {
            return (
              <div key={idx} className="mk-agy-user-band">
                <span className="mk-agy-user-chevron" aria-hidden="true">
                  &gt;
                </span>
                <span className="mk-agy-user-text">{entry.text}</span>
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
          if (entry.kind === "bullet") {
            return (
              <div key={idx} className="mk-agy-prose-bullet">
                <span className="mk-agy-bullet-glyph" aria-hidden="true">
                  •
                </span>
                <span className="mk-agy-prose-text">{entry.text}</span>
              </div>
            );
          }
          return (
            <div key={idx} className="mk-agy-tool-line" data-tone={entry.tone}>
              <span className="mk-agy-dot" aria-hidden="true">
                ●
              </span>
              <span className="mk-agy-tool-verb">{entry.verb}</span>
              {entry.rest ? (
                <span className="mk-agy-tool-rest">{entry.rest}</span>
              ) : null}
              {entry.hint ? (
                <span className="mk-agy-tool-hint">{entry.hint}</span>
              ) : null}
            </div>
          );
        })}

        {/* Active running tool row */}
        {state.activeTool.trim().length > 0 && !isIdle ? (
          <div className="mk-agy-tool-line" data-tone="warn">
            <span className="mk-agy-dot" aria-hidden="true">
              ●
            </span>
            <span className="mk-agy-tool-verb">Running</span>
            <span className="mk-agy-tool-rest">({state.activeTool})</span>
            <span className="mk-agy-tool-hint">(ctrl+o to expand)</span>
          </div>
        ) : null}

        {/* Step progress tree: └ ✓ ... / ● ... matching real agy screenshot */}
        {totalCount > 0 ? (
          <div className="mk-agy-steps" role="list" aria-label="Execution steps">
            <div className="mk-agy-steps-head">
              <span className="mk-agy-spinner" aria-hidden="true">
                {doneCount === totalCount ? "✓" : "⣾"}
              </span>
              <span className="mk-num">
                {doneCount}/{totalCount} steps
              </span>
              <span> · </span>
              <span>
                {activeStep
                  ? "Running command… 7s"
                  : isIdle
                    ? "Verified"
                    : "Generating…"}
              </span>
            </div>
            {state.steps.map((step, idx) => (
              <div
                key={`${step.status}-${idx}`}
                className="mk-agy-step"
                data-status={step.status}
                role="listitem"
              >
                <span className="mk-agy-step-branch" aria-hidden="true">
                  {idx === 0 ? "└" : " "}
                </span>
                <StepMarker status={step.status} />
                <span className="mk-agy-step-title">{step.title}</span>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {/* Bottom composer: 1px rule, > █, 1px rule, status bar */}
      <div className="mk-agy-composer">
        <div className="mk-agy-rule" aria-hidden="true" />
        <div className="mk-agy-input-row">
          <span className="mk-agy-input-chevron" aria-hidden="true">
            &gt;
          </span>
          <span className="mk-term-cursor mk-agy-cursor" aria-hidden="true" />
        </div>
        <div className="mk-agy-rule" aria-hidden="true" />
        <div className="mk-agy-footer">
          <span className="mk-agy-footer-cancel">esc to cancel</span>
          <span className="mk-agy-footer-model">
            <span className="mk-agy-footer-auto">auto</span> · {modelLabel} ·
            medium
          </span>
        </div>
      </div>
    </div>
  );
}
