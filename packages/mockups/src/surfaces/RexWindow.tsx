import { memo, useState, type CSSProperties } from "react";
import type {
  EvaluatedScene,
  Osc7501State,
  PaneTuiState,
  RexPane,
  RexTab,
  TerminalTheme,
  TuiKind,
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
  const isDark = theme.mode === "dark";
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
    "--mk-rex-divider": isDark ? "#202430" : "#dadad6",
    "--mk-rex-tab-active-bg": isDark ? "#232630" : "#ffffff",
  };
}

function agentMark(kind: TuiKind): string {
  switch (kind) {
    case "agy":
      return "Λ";
    case "claude":
      return "✳";
    case "codex":
      return "›";
    case "vapor":
      return "◈";
  }
}

function formatPaneTitle(pane: RexPane): string {
  if (!pane.title.includes("·")) {
    return pane.title;
  }
  switch (pane.tui.kind) {
    case "agy":
      return "Antigravity ~";
    case "claude":
      return "Claude ~";
    case "codex":
      return "Codex ~";
    case "vapor":
      return "vapor tui";
  }
}

function formatTabLabel(tab: RexTab): string {
  return tab.label.replace(/^\d+:\s*/, "");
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
      label: formatTabLabel(tab),
      osc7501: tab.osc7501,
      active: tab.active === true,
    };
    if (isLocalTab(tab)) {
      localEntries.push(entry);
    } else {
      remoteEntries.push(entry);
    }
  }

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
      label: vaporPane ? formatPaneTitle(vaporPane) : "vapor tui",
      osc7501: vaporPane ? vaporPane.osc7501 : "done",
      active: false,
      detail: "daemon",
    });
    localEntries.push({
      id: "local-shell",
      label: "zsh ~",
      osc7501: "idle",
      active: false,
    });
  }

  return [
    {
      host: "sessions",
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

function FocusedPaneActions() {
  return (
    <div className="mk-rex-pane-actions" aria-hidden="true">
      {/* split-h */}
      <span className="mk-rex-pane-action" title="Split horizontally">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <rect
            x="1.25"
            y="1.75"
            width="9.5"
            height="8.5"
            rx="1.6"
            stroke="currentColor"
            strokeWidth="1.05"
          />
          <line
            x1="6"
            y1="2"
            x2="6"
            y2="10"
            stroke="currentColor"
            strokeWidth="1.05"
          />
        </svg>
      </span>
      {/* split-v */}
      <span className="mk-rex-pane-action" title="Split vertically">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <rect
            x="1.25"
            y="1.75"
            width="9.5"
            height="8.5"
            rx="1.6"
            stroke="currentColor"
            strokeWidth="1.05"
          />
          <line
            x1="1.5"
            y1="6"
            x2="10.5"
            y2="6"
            stroke="currentColor"
            strokeWidth="1.05"
          />
        </svg>
      </span>
      {/* expand */}
      <span className="mk-rex-pane-action" title="Expand pane">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path
            d="M7.2 2.2H9.8V4.8M4.8 9.8H2.2V7.2M9.6 2.4L6.7 5.3M2.4 9.6L5.3 6.7"
            stroke="currentColor"
            strokeWidth="1.05"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      {/* close */}
      <span className="mk-rex-pane-action" title="Close pane">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
          <path
            d="M3.1 3.1L8.9 8.9M8.9 3.1L3.1 8.9"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeLinecap="round"
          />
        </svg>
      </span>
    </div>
  );
}

function RexPaneView({ pane }: { readonly pane: RexPane }) {
  const showAlertDot = pane.osc7501 === "blocked" || pane.osc7501 === "error";
  const cleanTitle = formatPaneTitle(pane);

  return (
    <section
      className="mk-rex-pane"
      data-focused={pane.focused ? "true" : undefined}
      data-osc={pane.osc7501}
      aria-label={cleanTitle}
    >
      <header className="mk-rex-pane-head">
        <div className="mk-rex-pane-head-left">
          <span
            className="mk-rex-pane-mark"
            data-kind={pane.tui.kind}
            aria-hidden="true"
          >
            {agentMark(pane.tui.kind)}
          </span>
          <span className="mk-rex-pane-title">{cleanTitle}</span>
          {showAlertDot ? (
            <span
              className="mk-rex-pane-alert-dot"
              data-osc={pane.osc7501}
              aria-hidden="true"
            />
          ) : null}
        </div>
        {pane.focused ? <FocusedPaneActions /> : null}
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

function RexWindowInner({ scene, theme, className }: RexWindowProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const rootClass = className ? `mk-rex-window ${className}` : "mk-rex-window";
  const sidebarGroups = sidebarOpen ? buildSidebarGroups(scene) : [];

  return (
    <div
      className={rootClass}
      style={themeToCssVars(theme)}
      data-theme-mode={theme.mode}
      data-theme-id={theme.id}
      data-layout={scene.layout}
      data-sidebar={sidebarOpen ? "open" : "collapsed"}
    >
      {/* Real macOS Rex Unified Titlebar */}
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
              width="14"
              height="11"
              viewBox="0 0 14 11"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="0.75"
                y="0.75"
                width="12.5"
                height="9.5"
                rx="2"
                stroke="currentColor"
                strokeWidth="1.1"
              />
              <line
                x1="4.75"
                y1="1"
                x2="4.75"
                y2="10"
                stroke="currentColor"
                strokeWidth="1.1"
              />
            </svg>
          </button>

          {/* Unified rounded pill active tab + calm inactive tabs */}
          <div className="mk-rex-tabs" role="tablist" aria-label="Rex tabs">
            {scene.tabs.map((tab) => {
              const isActive = tab.active === true;
              return (
                <div
                  key={tab.id}
                  className="mk-rex-tab"
                  role="tab"
                  aria-selected={isActive}
                  data-active={isActive ? "true" : undefined}
                  data-osc={tab.osc7501}
                >
                  {isActive ? (
                    <svg
                      className="mk-rex-tab-icon"
                      width="11"
                      height="11"
                      viewBox="0 0 11 11"
                      fill="none"
                      aria-hidden="true"
                    >
                      <rect
                        x="1.2"
                        y="2.4"
                        width="6.4"
                        height="6.4"
                        rx="1.2"
                        stroke="currentColor"
                        strokeWidth="1.05"
                      />
                      <path
                        d="M3.4 2.4V1.8C3.4 1.35 3.75 1 4.2 1H8.8C9.25 1 9.6 1.35 9.6 1.8V6.4C9.6 6.85 9.25 7.2 8.8 7.2H7.6"
                        stroke="currentColor"
                        strokeWidth="1.05"
                      />
                    </svg>
                  ) : null}
                  <span className="mk-rex-tab-label">{formatTabLabel(tab)}</span>
                  {isActive ? (
                    <span
                      className="mk-rex-tab-status"
                      data-osc={tab.osc7501}
                      aria-hidden="true"
                    >
                      ···
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {/* Far right minimal monochrome icons: search, ⌘, + */}
        <div className="mk-rex-titlebar-right" aria-hidden="true">
          <span className="mk-rex-tb-icon" title="Search">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <circle
                cx="5.3"
                cy="5.3"
                r="3.4"
                stroke="currentColor"
                strokeWidth="1.15"
              />
              <path
                d="M7.9 7.9L10.3 10.3"
                stroke="currentColor"
                strokeWidth="1.15"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <span className="mk-rex-tb-icon mk-rex-tb-cmd" title="Command palette">
            ⌘
          </span>
          <span className="mk-rex-tb-icon" title="New tab">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path
                d="M6 2.2V9.8M2.2 6H9.8"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
            </svg>
          </span>
        </div>
      </div>

      {/* Main workspace (optional collapsed-by-default sidebar + full-width split panes) */}
      <div className="mk-rex-shell">
        {sidebarOpen ? (
          <aside className="mk-rex-sidebar" aria-label="Rex sessions">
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
          </aside>
        ) : null}

        <div className="mk-rex-workspace">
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

export const RexWindow = memo(
  RexWindowInner,
  (prev, next) =>
    prev.scene.revisionKey === next.scene.revisionKey &&
    prev.theme.id === next.theme.id &&
    prev.className === next.className,
);
