import { useNavigate } from "@tanstack/react-router";
import {
  Accordion,
  Callout,
  DropdownMenu,
  Kbd,
  NerdGlyph,
  StatusBadge,
  Tabs,
  Tooltip,
  useToast,
} from "@vaportown/ui";
import { Button as AriaButton } from "react-aria-components";
import { CodeBlock } from "../components/CodeBlock";
import { Guides } from "../components/Guides";
import { HatchBar } from "../components/HatchBar";
import { MermaidDiagram } from "../components/MermaidDiagram";
import { CRATE_GRAPH_MERMAID } from "../data/docs";

const SAMPLE_SNIPPET = `import { DropdownMenu, Tooltip, Kbd, useToast } from "@vaportown/ui";

export function QuickAction() {
  const toast = useToast();
  return (
    <Tooltip label="Copy install command" shortcut="mod+c">
      <button onClick={() => toast.push({ title: "Copied!", tone: "ok" })}>
        Copy <Kbd keys="mod+c" />
      </button>
    </Tooltip>
  );
}`;

export function LabPage() {
  const toast = useToast();
  const navigate = useNavigate();

  return (
    <>
      <section className="panel t-dark">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule">
            <span>
              <NerdGlyph name="sliders" />{" "}
              <strong>LAB // @VAPORTOWN/UI</strong> — SHARED DESIGN SYSTEM
            </span>
            <span>REACT ARIA COMPONENTS · OPENMONO NERD · ZERO ICON PACKS</span>
          </div>

          <div className="section-head" style={{ marginBottom: 20 }}>
            <h1 className="section-title">
              Interactive component lab &amp; keyboard contract.
            </h1>
            <p className="section-lead">
              Every primitive below is built on{" "}
              <code>react-aria-components</code> with tokenized CSS, verified
              OpenMono Nerd glyphs, and pure state machines. Press{" "}
              <Kbd keys="mod+k" /> for Command Palette, <Kbd>?</Kbd> for
              Shortcuts, or right-click the top-left logo.
            </p>
          </div>

          <div className="cols-4">
            <div className="col-card">
              <span className="idx">
                <span className="idx-num">01</span>
                <span>TOOLTIPS &amp; KBD</span>
              </span>
              <h3>Hover &amp; Focus</h3>
              <p>
                Consistent delay group with automatic macOS/Linux modifier
                keycap formatting.
              </p>
              <div className="cta-row" style={{ marginTop: "auto" }}>
                <Tooltip label="Trigger success toast" shortcut="mod+enter">
                  <AriaButton
                    className="btn btn-primary"
                    onPress={() =>
                      toast.push({
                        title: "Lease acquired",
                        description: "claude:pro-3 (fencing token #43)",
                        tone: "ok",
                      })
                    }
                  >
                    <NerdGlyph name="pass" />
                    <span>Toast OK</span>
                  </AriaButton>
                </Tooltip>
                <Tooltip label="Trigger warning toast">
                  <AriaButton
                    className="btn"
                    onPress={() =>
                      toast.push({
                        title: "5h window at 92%",
                        description: "Staging replacement candidate...",
                        tone: "warn",
                      })
                    }
                  >
                    <NerdGlyph name="warning" />
                    <span>Warn</span>
                  </AriaButton>
                </Tooltip>
              </div>
            </div>

            <div className="col-card">
              <span className="idx">
                <span className="idx-num">02</span>
                <span>DROPDOWN MENU</span>
              </span>
              <h3>Arrow-Key Menu</h3>
              <p>
                Full roving focus, typeahead search, Escape dismissal, and
                section dividers.
              </p>
              <div style={{ marginTop: "auto" }}>
                <DropdownMenu
                  triggerLabel="Pool Actions"
                  triggerGlyph="sliders"
                  triggerClassName="btn"
                  onNavigate={(href) => void navigate({ to: href })}
                  groups={[
                    {
                      id: "lab-actions",
                      title: "Account Pool",
                      items: [
                        {
                          id: "probe",
                          label: "Probe live quotas",
                          description: "Claude /usage · Codex RPC · agy JSON",
                          glyph: "pulse",
                          shortcut: "mod+p",
                          onAction: () =>
                            toast.push({
                              title: "Probed 4 accounts",
                              description: "All windows fresh (<120ms)",
                              tone: "ok",
                            }),
                        },
                        {
                          id: "reset",
                          label: "Claim earned Codex reset",
                          description: "vapor pool claim-reset codex:work",
                          glyph: "sync",
                          onAction: () =>
                            toast.push({
                              title: "Reset claimed",
                              description: "codex:work window restored",
                              tone: "info",
                            }),
                        },
                      ],
                    },
                    {
                      id: "lab-danger",
                      items: [
                        {
                          id: "drain",
                          label: "Drain stale leases",
                          glyph: "warning",
                          tone: "danger",
                          onAction: () =>
                            toast.push({
                              title: "Drained 0 stale leases",
                              tone: "warn",
                            }),
                        },
                      ],
                    },
                  ]}
                />
              </div>
            </div>

            <div className="col-card">
              <span className="idx">
                <span className="idx-num">03</span>
                <span>STATUS BADGES</span>
              </span>
              <h3>Semantic Pills</h3>
              <p>
                High-contrast status markers paired with single-cell OpenMono
                Nerd glyphs.
              </p>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 6,
                  marginTop: "auto",
                }}
              >
                <StatusBadge tone="ok" glyph="pass">
                  Ready
                </StatusBadge>
                <StatusBadge tone="accent" glyph="sync">
                  Swapping
                </StatusBadge>
                <StatusBadge tone="warn" glyph="warning">
                  5h Cap
                </StatusBadge>
                <StatusBadge tone="err" glyph="error">
                  Exhausted
                </StatusBadge>
                <StatusBadge tone="neutral" glyph="terminal">
                  OSC 7501
                </StatusBadge>
              </div>
            </div>

            <div className="col-card">
              <span className="idx">
                <span className="idx-num">04</span>
                <span>CHORD SHORTCUTS</span>
              </span>
              <h3>Vim Navigation</h3>
              <p>
                Pure state machine in <code>shortcuts-machine.ts</code> with
                input suppression &amp; timeout.
              </p>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                  marginTop: "auto",
                  fontSize: 12,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Command Palette</span>
                  <Kbd keys="mod+k" />
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Shortcuts</span>
                  <Kbd>?</Kbd>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Go to Docs</span>
                  <Kbd keys="g d" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <HatchBar
        theme="t-light"
        label="PAPER SURFACE // TABS · ACCORDION · CALLOUTS · SHIKI · PELE"
        leftGlyphs={["layers", "code"]}
        rightGlyph="sparkle"
      />

      <section className="panel t-paper">
        <Guides />
        <div className="panel-inner">
          <div className="split-12" style={{ borderTop: "none", paddingTop: 0 }}>
            <div className="span-6">
              <div className="idx" style={{ marginBottom: 12 }}>
                <span className="idx-num">05</span>
                <span>TABS &amp; CALLOUTS (PAPER THEME)</span>
              </div>
              <Tabs
                ariaLabel="Component lab tabs"
                items={[
                  {
                    id: "code",
                    label: "Usage Code",
                    glyph: "code",
                    content: (
                      <CodeBlock
                        title="QuickAction.tsx"
                        lang="tsx"
                        code={SAMPLE_SNIPPET}
                      />
                    ),
                  },
                  {
                    id: "diagram",
                    label: "Pele Diagram",
                    glyph: "graph",
                    content: (
                      <MermaidDiagram
                        title="Workspace Graph (Paper Theme)"
                        chart={CRATE_GRAPH_MERMAID}
                      />
                    ),
                  },
                  {
                    id: "callouts",
                    label: "Callouts",
                    glyph: "info",
                    content: (
                      <div>
                        <Callout tone="info" title="Info">
                          All tokens cascade from panel theme classes (
                          <code>.t-dark</code>, <code>.t-paper</code>,{" "}
                          <code>.t-light</code>, <code>.t-black</code>).
                        </Callout>
                        <Callout tone="tip" title="Tip">
                          Right-click the top-left logo or press{" "}
                          <Kbd keys="shift+f10" /> for the Anomaly-inspired
                          Brand Context Menu.
                        </Callout>
                        <Callout tone="warn" title="Warning">
                          Shortcuts automatically yield while focus is inside
                          form inputs (except <Kbd keys="mod+k" /> and{" "}
                          <Kbd>Esc</Kbd>).
                        </Callout>
                      </div>
                    ),
                  },
                ]}
              />
            </div>

            <div className="span-6">
              <div className="idx" style={{ marginBottom: 12 }}>
                <span className="idx-num">06</span>
                <span>ACCORDION / DISCLOSURE GROUP</span>
              </div>
              <Accordion
                defaultExpandedKeys={["arch"]}
                items={[
                  {
                    id: "arch",
                    title: "Why React Aria Components over raw Radix?",
                    tag: "A11Y",
                    content:
                      "React Aria exposes consistent data-focus-visible, data-hovered, data-pressed, and data-entering/exiting hooks that work directly with our CSS tokens without Tailwind or wrapper hacks, while providing battle-tested roving tabindex and screen-reader semantics.",
                  },
                  {
                    id: "machines",
                    title: "Why separate pure *-machine.ts state machines?",
                    tag: "CORE",
                    content:
                      "Borrowed from anomalyco/opencode and aligned with vaportown's Functional Core architecture: pure TypeScript transition functions like stepShortcutMachine() can be unit- and property-tested in milliseconds without jsdom or timers.",
                  },
                  {
                    id: "glyphs",
                    title: "Zero external SVG icon pack?",
                    tag: "FONT",
                    content:
                      "Every icon renders from the self-hosted OpenMono Nerd v1.001 WOFF2 font, guaranteeing single-cell alignment across headings, buttons, menus, keycaps, and terminal frames.",
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
