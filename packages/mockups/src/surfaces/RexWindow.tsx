import type { CSSProperties } from "react";
import type {
  EvaluatedScene,
  Osc7501State,
  PaneTuiState,
  RexPane,
  TerminalTheme,
} from "../types.js";
import { AntigravityTui } from "./AntigravityTui.js";
import { ClaudeCodeTui } from "./ClaudeCodeTui.js";
import { CodexTui } from "./CodexTui.js";
import { VaporTui } from "./VaporTui.js";

export interface RexWindowProps {
  readonly scene: EvaluatedScene;
  readonly theme: TerminalTheme;
  readonly className?: string | undefined;
}

type ThemeCssVars = CSSProperties & Record<`--mk-${string}`, string>;

function themeToCssVars(theme: TerminalTheme): ThemeCssVars {
  return {
    "--mk-chrome-bg": theme.chromeBg,
    "--mk-chrome-border": theme.chromeBorder,
    "--mk-bg": theme.bg,
    "--mk-surface": theme.surface,
    "--mk-selection": theme.selection,
    "--mk-border": theme.border,
    "--mk-fg": theme.fg,
    "--mk-muted": theme.muted,
    "--mk-cursor": theme.cursor,
    "--mk-accent": theme.accent,
    "--mk-ok": theme.ok,
    "--mk-warn": theme.warn,
    "--mk-err": theme.err,
    "--mk-info": theme.info,
    "--mk-claude": theme.claude,
    "--mk-codex": theme.codex,
    "--mk-agy": theme.agy,
    "--mk-stage-bg": theme.stageBg,
    "--mk-bezel": theme.bezel,
  };
}

function oscLabel(state: Osc7501State): string {
  switch (state) {
    case "working":
      return "working";
    case "idle":
      return "idle";
    case "blocked":
      return "blocked";
    case "done":
      return "done";
    case "error":
      return "error";
  }
}

function PaneSurface({ tui }: { readonly tui: PaneTuiState }) {
  switch (tui.kind) {
    case "claude":
      return <ClaudeCodeTui state={tui} />;
    case "codex":
      return <CodexTui state={tui} />;
    case "agy":
      return <AntigravityTui state={tui} />;
    case "vapor":
      return <VaporTui state={tui} />;
  }
}

function RexPaneView({ pane }: { readonly pane: RexPane }) {
  return (
    <section
      className="mk-rex-pane"
      data-focused={pane.focused ? "true" : undefined}
      data-osc={pane.osc7501}
      aria-label={pane.title}
    >
      <header className="mk-rex-pane-head">
        <div className="mk-rex-pane-head-left">
          <span className="mk-rex-pane-title">{pane.title}</span>
          <span className="mk-rex-pane-cmd">$ {pane.command}</span>
        </div>
        <div className="mk-rex-pane-head-right">
          {pane.oscDetail ? (
            <span className="mk-rex-osc-detail">{pane.oscDetail}</span>
          ) : null}
          <span className="mk-osc-pill" data-osc={pane.osc7501}>
            <span className="mk-osc-dot" data-osc={pane.osc7501} aria-hidden="true" />
            <span>{oscLabel(pane.osc7501)}</span>
          </span>
        </div>
      </header>
      <div className="mk-rex-pane-body">
        <PaneSurface tui={pane.tui} />
      </div>
    </section>
  );
}

function RexLayoutBody({ scene }: { readonly scene: EvaluatedScene }) {
  const first = scene.panes[0];
  const second = scene.panes[1];
  const third = scene.panes[2];

  if (scene.layout === "single") {
    return (
      <div className="mk-rex-grid mk-rex-layout-single">
        {first ? <RexPaneView pane={first} /> : null}
      </div>
    );
  }

  if (scene.layout === "split-v") {
    return (
      <div className="mk-rex-grid mk-rex-layout-split-v">
        {first ? <RexPaneView pane={first} /> : null}
        {second ? <RexPaneView pane={second} /> : null}
      </div>
    );
  }

  // split-3: primary left pane + stacked right column
  return (
    <div className="mk-rex-grid mk-rex-layout-split-3">
      <div className="mk-rex-col-primary">
        {first ? <RexPaneView pane={first} /> : null}
      </div>
      <div className="mk-rex-col-stack">
        {second ? <RexPaneView pane={second} /> : null}
        {third ? <RexPaneView pane={third} /> : null}
      </div>
    </div>
  );
}

export function RexWindow({ scene, theme, className }: RexWindowProps) {
  const rootClass = className ? `mk-rex-window ${className}` : "mk-rex-window";

  return (
    <div
      className={rootClass}
      style={themeToCssVars(theme)}
      data-theme-mode={theme.mode}
      data-theme-id={theme.id}
      data-layout={scene.layout}
    >
      {/* Window chrome */}
      <div className="mk-rex-titlebar">
        <div className="mk-rex-titlebar-left">
          <span className="mk-rex-lights" aria-hidden="true">
            <span className="mk-rex-light" />
            <span className="mk-rex-light" />
            <span className="mk-rex-light" />
          </span>
          <span className="mk-rex-host">{scene.hostLabel}</span>
        </div>
        <div className="mk-rex-titlebar-right">
          <span className="mk-rex-phase">{scene.phaseLabel}</span>
          <span className="mk-rex-proto">OSC 7501</span>
        </div>
      </div>

      {/* Tab strip with live OSC 7501 dots */}
      <div className="mk-rex-tabs" role="tablist" aria-label="Rex tabs">
        {scene.tabs.map((tab) => (
          <div
            key={tab.id}
            className="mk-rex-tab"
            role="tab"
            aria-selected={tab.active ? true : false}
            data-active={tab.active ? "true" : undefined}
          >
            <span
              className="mk-osc-dot"
              data-osc={tab.osc7501}
              aria-hidden="true"
            />
            <span className="mk-rex-tab-label">{tab.label}</span>
          </div>
        ))}
      </div>

      {/* Pane layout */}
      <div className="mk-rex-body">
        <RexLayoutBody scene={scene} />

        {scene.callout ? (
          <aside
            className="mk-rex-callout"
            data-tone={scene.callout.tone}
            aria-live="polite"
          >
            <span className="mk-rex-callout-dot" aria-hidden="true" />
            <div className="mk-rex-callout-copy">
              <strong className="mk-rex-callout-title">
                {scene.callout.title}
              </strong>
              <span className="mk-rex-callout-detail">
                {scene.callout.detail}
              </span>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  );
}
