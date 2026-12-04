import type { ClaudeMessage, ClaudeTuiState } from "../types.js";

export interface ClaudeCodeTuiProps {
  readonly state: ClaudeTuiState;
}

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function contextTone(pct: number): "ok" | "warn" | "err" {
  if (pct >= 85) return "err";
  if (pct >= 65) return "warn";
  return "ok";
}

function splitToolCall(label: string): {
  readonly name: string;
  readonly arg?: string | undefined;
} {
  const trimmed = label.trim();
  const spaceIdx = trimmed.indexOf(" ");
  if (spaceIdx === -1) {
    return { name: trimmed };
  }
  return {
    name: trimmed.slice(0, spaceIdx),
    arg: trimmed.slice(spaceIdx + 1).trim(),
  };
}

function MessageRow({ message }: { readonly message: ClaudeMessage }) {
  const toneAttr =
    message.tone && message.tone !== "default" ? message.tone : undefined;

  if (message.role === "user") {
    return (
      <div className="mk-cc-user-band" data-tone={toneAttr}>
        <span className="mk-cc-prompt-glyph" aria-hidden="true">
          ❯
        </span>
        <span className="mk-cc-user-text">{message.text}</span>
      </div>
    );
  }

  if (message.role === "tool") {
    const parsed = message.label ? splitToolCall(message.label) : undefined;
    return (
      <div className="mk-cc-tool" data-tone={toneAttr}>
        <div className="mk-cc-tool-head">
          <span className="mk-cc-dot" aria-hidden="true">
            ●
          </span>
          {parsed ? (
            <span className="mk-cc-tool-sig">
              <span className="mk-cc-tool-name">{parsed.name}</span>
              {parsed.arg ? (
                <span className="mk-cc-tool-arg">({parsed.arg})</span>
              ) : null}
            </span>
          ) : null}
        </div>
        <div className="mk-cc-tool-out">
          <span className="mk-cc-elbow" aria-hidden="true">
            ⎿
          </span>
          <span className="mk-cc-tool-text">{message.text}</span>
        </div>
      </div>
    );
  }

  if (message.role === "system") {
    return (
      <div className="mk-cc-system" data-tone={toneAttr}>
        <span className="mk-cc-spark" aria-hidden="true">
          ✽
        </span>
        <span className="mk-cc-system-text">
          {message.label ? `[${message.label}] ` : ""}
          {message.text}
        </span>
      </div>
    );
  }

  return (
    <div className="mk-cc-assistant" data-tone={toneAttr}>
      <span className="mk-cc-assist-dot" aria-hidden="true">
        ●
      </span>
      <span className="mk-cc-assist-text">{message.text}</span>
    </div>
  );
}

export function ClaudeCodeTui({ state }: ClaudeCodeTuiProps) {
  const ctxPct = clampPct(state.contextPct);
  const ctxTone = contextTone(ctxPct);

  return (
    <div className="mk-tui mk-cc">
      <div className="mk-cc-scroll">
        {/* Authentic Claude Code ASCII/Unicode session box */}
        <div className="mk-cc-welcome" aria-label="Claude Code session">
          <div className="mk-cc-box-top" aria-hidden="true">
            <span>╭─── </span>
            <span className="mk-cc-box-title">Claude Code v2.1</span>
            <span> </span>
            <span className="mk-cc-box-fill">
              {"─".repeat(80)}
            </span>
            <span>╮</span>
          </div>
          <div className="mk-cc-box-body">
            <span className="mk-cc-box-side" aria-hidden="true">
              │
            </span>
            <div className="mk-cc-box-inner">
              <pre className="mk-cc-mascot" aria-hidden="true">
                {" ▐▛███▜▌\n▝▜█████▛▘\n  ▘▘ ▝▝"}
              </pre>
              <div className="mk-cc-meta">
                <div className="mk-cc-meta-line">
                  <span className="mk-cc-meta-strong">{state.model}</span>
                  <span className="mk-cc-muted"> · {state.account}</span>
                </div>
                <div className="mk-cc-meta-line mk-cc-muted">
                  ~/src/vapor · ⎇ {state.branch}
                </div>
                <div className="mk-cc-meta-line mk-cc-muted">
                  {state.costUsd} · ctx {ctxPct}%
                </div>
              </div>
            </div>
            <span className="mk-cc-box-side" aria-hidden="true">
              │
            </span>
          </div>
          <div className="mk-cc-box-bot" aria-hidden="true">
            <span>╰</span>
            <span className="mk-cc-box-fill">{"─".repeat(96)}</span>
            <span>╯</span>
          </div>
        </div>

        {/* Thinking / status line */}
        {state.statusBanner ? (
          <div
            className="mk-cc-thinking"
            data-tone={state.statusBanner.tone}
            role="status"
          >
            <span aria-hidden="true">✻</span>
            <span className="mk-cc-thinking-text">
              {state.statusBanner.text}
            </span>
          </div>
        ) : (
          <div className="mk-cc-thinking" data-tone="accent">
            <span aria-hidden="true">✻</span>
            <span className="mk-cc-thinking-text">
              Cogitated for 4.2s · ↑ 1.2k tokens
            </span>
          </div>
        )}

        {/* Transcript */}
        <div className="mk-cc-messages">
          {state.messages.map((msg, idx) => (
            <MessageRow key={`${msg.role}-${idx}`} message={msg} />
          ))}
        </div>
      </div>

      {/* Bottom composer pinned to bottom: full-width 1px rules, ❯ prompt + block cursor */}
      <div className="mk-cc-composer">
        <div className="mk-cc-rule" aria-hidden="true" />
        <div className="mk-cc-input-row">
          <span className="mk-cc-prompt-glyph" aria-hidden="true">
            ❯
          </span>
          <span className="mk-cc-input-text">
            {state.inputDraft}
            {state.cursorVisible ? (
              <span className="mk-term-cursor" aria-hidden="true" />
            ) : null}
          </span>
        </div>
        <div className="mk-cc-rule" aria-hidden="true" />
        <div className="mk-cc-footer">
          <span className="mk-cc-footer-left">
            <span className="mk-cc-perm-glyph" aria-hidden="true">
              ⏵⏵
            </span>{" "}
            bypass permissions on · shift+tab to cycle
          </span>
          <span className="mk-cc-footer-right mk-num" data-tone={ctxTone}>
            {state.model} · {ctxPct}%
          </span>
        </div>
      </div>
    </div>
  );
}
