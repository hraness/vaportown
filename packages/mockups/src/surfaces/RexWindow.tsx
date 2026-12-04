import { useState, type CSSProperties } from "react";
import type {
  EvaluatedScene,
  Osc7501State,
  PaneTuiState,
  RexPane,
  RexTab,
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

interface SidebarEntry {
  readonly id: string;
  readonly label: string;
  readonly osc7501: Osc7501State;
  readonly active: boolean;
  readonly detail?: string | undefined;
}

interface SidebarGroup {
  readonly host: string;
  readonly badge: string;
  readonly entries: readonly SidebarEntry[];
}

function isLocalTab(tab: RexTab): boolean {
  const lower = tab.label.toLowerCase();
  return (
    lower.includes("local") ||
    lower.includes("vapor") ||
    lower.includes("daemon") ||
    lower.includes("pool")
  );
}

function buildSidebarGroups(scene: EvaluatedScene): readonly SidebarGroup[] {
  const remoteEntries: SidebarEntry[] = [];
  const localEntries: SidebarEntry[] = [];

  for (const tab of scene.tabs) {
    const entry: SidebarEntry = {
      id: tab.id,
      label: tab.label,
      osc7501: tab.osc7501,
      active: tab.active === true,
    };
    if (isLocalTab(tab)) {
      localEntries.push(entry);
    } else {
      remoteEntries.push(entry);
    }
  }

  // Ensure both "rex home" and "local" groups are authentically populated
  if (remoteEntries.length === 0 && localEntries.length > 0) {
    const first = localEntries.shift();
    if (first) {
      remoteEntries.push(first);
    }
  }

  if (localEntries.length === 0) {
    const vaporPane = scene.panes.find((p) => p.tui.kind === "vapor");
    localEntries.push({
      id: "local-vapord",
      label: vaporPane ? vaporPane.title : "vapord :7845",
      osc7501: vaporPane ? vaporPane.osc7501 : "done",
      active: false,
      detail: "daemon",
    });
    localEntries.push({
      id: "local-shell",
      label: "zsh · ~/src",
      osc7501: "idle",
      active: false,
    });
  }

  return [
    {
      host: "rex home",
      badge: `${remoteEntries.length}`,
      entries: remoteEntries,
    },
    {
      host: "local",
      badge: `${localEntries.length}`,
      entries: localEntries,
    },
  ];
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
            <span
              className="mk-osc-dot"
              data-osc={pane.osc7501}
              aria-hidden="true"
            />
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
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const rootClass = className ? `mk-rex-window ${className}` : "mk-rex-window";
  const sidebarGroups = buildSidebarGroups(scene);

  return (
    <div
      className={rootClass}
      style={themeToCssVars(theme)}
      data-theme-mode={theme.mode}
      data-theme-id={theme.id}
      data-layout={scene.layout}
      data-sidebar={sidebarOpen ? "open" : "collapsed"}
    >
      {/* macOS Liquid Glass Titlebar */}
      <div className="mk-rex-titlebar">
        <div className="mk-rex-titlebar-left">
          <div className="mk-rex-lights" aria-hidden="true">
            <span className="mk-rex-light" data-action="close">
              <span className="mk-rex-light-glyph">×</span>
            </span>
            <span className="mk-rex-light" data-action="minimize">
              <span className="mk-rex-light-glyph">−</span>
            </span>
            <span className="mk-rex-light" data-action="zoom">
              <span className="mk-rex-light-glyph">+</span>
            </span>
          </div>

          <button
            type="button"
            className="mk-rex-sidebar-toggle"
            onClick={() => setSidebarOpen((open) => !open)}
            aria-label={sidebarOpen ? "Collapse Rex sidebar" : "Expand Rex sidebar"}
            aria-pressed={sidebarOpen}
            title="Toggle sidebar"
          >
            <svg
              width="13"
              height="11"
              viewBox="0 0 13 11"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="0.75"
                y="0.75"
                width="11.5"
                height="9.5"
                rx="2"
                stroke="currentColor"
                strokeWidth="1.1"
              />
              <line
                x1="4.4"
                y1="1"
                x2="4.4"
                y2="10"
                stroke="currentColor"
                strokeWidth="1.1"
              />
            </svg>
          </button>

          <span className="mk-rex-host">{scene.hostLabel}</span>
        </div>

        <div className="mk-rex-titlebar-right">
          <span className="mk-rex-phase">{scene.phaseLabel}</span>
          <span className="mk-rex-proto">OSC 7501</span>
        </div>
      </div>

      {/* Main macOS split: Liquid Glass Sidebar + Workspace */}
      <div className="mk-rex-shell">
        {sidebarOpen ? (
          <aside className="mk-rex-sidebar" aria-label="Rex sessions">
            <div className="mk-rex-sidebar-brand">
              <span className="mk-rex-sidebar-app">Rex</span>
              <span className="mk-rex-sidebar-live">
                <span className="mk-osc-dot" data-osc="done" aria-hidden="true" />
                <span>live</span>
              </span>
            </div>

            <div className="mk-rex-sidebar-groups">
              {sidebarGroups.map((group) => (
                <div key={group.host} className="mk-rex-sidebar-group">
                  <div className="mk-rex-sidebar-group-head">
                    <span className="mk-rex-sidebar-host">{group.host}</span>
                    <span className="mk-rex-sidebar-count mk-num">
                      {group.badge}
                    </span>
                  </div>
                  <div className="mk-rex-sidebar-list" role="list">
                    {group.entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="mk-rex-sidebar-item"
                        role="listitem"
                        data-active={entry.active ? "true" : undefined}
                        data-osc={entry.osc7501}
                      >
                        <span
                          className="mk-osc-dot"
                          data-osc={entry.osc7501}
                          aria-hidden="true"
                        />
                        <span className="mk-rex-sidebar-item-label">
                          {entry.label}
                        </span>
                        {entry.detail ? (
                          <span className="mk-rex-sidebar-item-meta">
                            {entry.detail}
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="mk-rex-sidebar-foot">
              <span className="mk-rex-sidebar-foot-dot" aria-hidden="true" />
              <span className="mk-rex-sidebar-foot-label">
                mux · {scene.panes.length} {scene.panes.length === 1 ? "pane" : "panes"}
              </span>
            </div>
          </aside>
        ) : null}

        <div className="mk-rex-workspace">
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
      </div>
    </div>
  );
}
