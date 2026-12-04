import { NerdGlyph } from "@vaportown/ui";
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
      <div className="mk-claude-msg mk-claude-msg-user" data-tone={toneAttr}>
        <span className="mk-claude-prefix" aria-hidden="true">
          ❯
        </span>
        <div className="mk-claude-msg-body">
          <span className="mk-claude-msg-text">{message.text}</span>
        </div>
      </div>
    );
  }

  if (message.role === "tool") {
    const parsed = message.label ? splitToolCall(message.label) : undefined;
    return (
      <div className="mk-claude-msg mk-claude-msg-tool" data-tone={toneAttr}>
        <div className="mk-claude-tool-call">
          <span className="mk-claude-tool-dot" aria-hidden="true">
            ●
          </span>
          {parsed ? (
            <span className="mk-claude-tool-sig">
              <span className="mk-claude-tool-name">{parsed.name}</span>
              {parsed.arg ? (
                <span className="mk-claude-tool-arg">({parsed.arg})</span>
              ) : null}
            </span>
          ) : null}
        </div>
        <div className="mk-claude-tool-result">
          <span className="mk-claude-tool-elbow" aria-hidden="true">
            ⎿
          </span>
          <span className="mk-claude-msg-text">{message.text}</span>
        </div>
      </div>
    );
  }

  if (message.role === "system") {
    return (
      <div className="mk-claude-msg mk-claude-msg-system" data-tone={toneAttr}>
        {message.label ? (
          <span className="mk-claude-sys-tag">{message.label}</span>
        ) : null}
        <span className="mk-claude-msg-text">{message.text}</span>
      </div>
    );
  }

  return (
    <div className="mk-claude-msg mk-claude-msg-assistant" data-tone={toneAttr}>
      <span className="mk-claude-assist-dot" aria-hidden="true">
        ●
      </span>
      <div className="mk-claude-msg-body">
        {message.label ? (
          <span className="mk-claude-msg-label">{message.label}</span>
        ) : null}
        <span className="mk-claude-msg-text">{message.text}</span>
      </div>
    </div>
  );
}

export function ClaudeCodeTui({ state }: ClaudeCodeTuiProps) {
  const ctxPct = clampPct(state.contextPct);
  const ctxTone = contextTone(ctxPct);

  return (
    <div className="mk-tui mk-claude">
      <div className="mk-tui-head mk-claude-head">
        <div className="mk-tui-head-left">
          <span className="mk-provider-tag" data-provider="claude">
            Claude Code
          </span>
          <span className="mk-tui-account">{state.account}</span>
        </div>
        <div className="mk-tui-head-right">
          <span className="mk-claude-mode-pill">auto-accept edits</span>
        </div>
      </div>

      {state.statusBanner ? (
        <div
          className="mk-tui-banner"
          data-tone={state.statusBanner.tone}
          role="status"
        >
          <span className="mk-tui-banner-dot" aria-hidden="true" />
          <span className="mk-tui-banner-text">{state.statusBanner.text}</span>
        </div>
      ) : null}

      <div className="mk-claude-messages">
        {state.messages.map((msg, idx) => (
          <MessageRow key={`${msg.role}-${idx}`} message={msg} />
        ))}
      </div>

      {/* Rounded Claude Code prompt box */}
      <div className="mk-claude-prompt-wrap">
        <div className="mk-claude-prompt-box">
          <span className="mk-claude-prompt-chevron" aria-hidden="true">
            ❯
          </span>
          <span className="mk-tui-prompt-text">
            {state.inputDraft}
            {state.cursorVisible ? (
              <span className="mk-cursor" aria-hidden="true" />
            ) : null}
          </span>
          <span className="mk-tui-prompt-hint">? for shortcuts</span>
        </div>
      </div>

      {/* Bottom status bar: model, branch, context %, cost */}
      <div className="mk-claude-statusbar">
        <div className="mk-claude-status-left">
          <span className="mk-tui-model">{state.model}</span>
          <span className="mk-tui-sep" aria-hidden="true">
            ·
          </span>
          <span className="mk-claude-branch">
            <NerdGlyph name="branch" size="sm" className="mk-inline-glyph" />
            <span>{state.branch}</span>
          </span>
        </div>
        <div className="mk-claude-status-right">
          <span className="mk-tui-metric" data-tone={ctxTone}>
            <span className="mk-tui-metric-label">ctx</span>
            <span className="mk-mini-bar" aria-hidden="true">
              <span
                className="mk-mini-bar-fill"
                style={{ width: `${ctxPct}%` }}
              />
            </span>
            <span className="mk-num">{ctxPct}%</span>
          </span>
          <span className="mk-tui-sep" aria-hidden="true">
            ·
          </span>
          <span className="mk-claude-cost mk-num">{state.costUsd}</span>
        </div>
      </div>
    </div>
  );
}
