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
import { MockupStage } from "@vaportown/mockups";
import { Button as AriaButton } from "react-aria-components";
import { CodeBlock } from "../components/CodeBlock";
import { VaporDiagram } from "../components/VaporDiagram";
import { VaporIconLab } from "../components/VaporIconLab";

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
      <VaporIconLab />

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">
            @vaportown/ui · React Aria Components · OpenMono Nerd
          </div>
          <div className="section-head">
            <h2 className="section-title">
              Shared design system &amp; icon scale contract.
            </h2>
            <p className="section-lead">
              Built around Tufte’s data-ink ratio and Alexander’s strong
              centers: generous whitespace, sentence-case hierarchy, and sparse,
              optically legible icons reserved strictly for functional
              affordances.
            </p>
          </div>

          <div className="cols-4">
            <div className="col-card">
              <h3>Icon Scale</h3>
              <p>
                Single-cell Nerd glyphs default to <code>md</code> (18px) so
                they read cleanly alongside 14px prose.
              </p>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 16,
                  marginTop: "auto",
                  paddingTop: 12,
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                  <NerdGlyph name="search" size="sm" /> sm 15px
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                  <NerdGlyph name="search" size="md" /> md 18px
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}>
                  <NerdGlyph name="search" size="lg" /> lg 22px
                </span>
              </div>
            </div>

            <div className="col-card">
              <h3>Tooltips &amp; Toasts</h3>
              <p>
                Consistent hover/focus delay group with platform-aware keycaps.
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
                    <span>Warn</span>
                  </AriaButton>
                </Tooltip>
              </div>
            </div>

            <div className="col-card">
              <h3>Dropdown Menu</h3>
              <p>
                Full roving focus, typeahead search, Escape dismissal, and
                section dividers.
              </p>
              <div style={{ marginTop: "auto" }}>
                <DropdownMenu
                  triggerLabel="Pool Actions"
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
              <h3>Status &amp; Chords</h3>
              <p>
                Restrained semantic badges and pure Vim-style keyboard chords.
              </p>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 6,
                  marginTop: "auto",
                }}
              >
                <StatusBadge tone="ok">Ready</StatusBadge>
                <StatusBadge tone="accent">Swapping</StatusBadge>
                <StatusBadge tone="warn">5h Cap</StatusBadge>
                <StatusBadge tone="err">Exhausted</StatusBadge>
                <Kbd keys="mod+k" />
                <Kbd keys="g d" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">
            @vaportown/mockups · Dual 2D + WebGL 3D Engine
          </div>
          <div className="section-head">
            <h2 className="section-title">
              Deterministic Rex &amp; TUI Mockup Stage.
            </h2>
            <p className="section-lead">
              Same pure <code>(scenario, timeMs, theme)</code> state drives both
              native 2D DOM surfaces and HiDPI 2× Canvas2D-to-WebGL textures
              with procedural studio reflections and dirty-flag GPU uploads.
            </p>
          </div>

          <MockupStage
            initialScenarioId="multi-agent-fleet"
            initialThemeId="tokyo-night"
            initialMode="3d"
            autoPlay
          />
        </div>
      </section>

      <section className="panel t-paper">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Paper Surface</div>
          <div className="split-12" style={{ borderTop: "none", paddingTop: 0 }}>
            <div className="span-6">
              <Tabs
                ariaLabel="Component lab tabs"
                items={[
                  {
                    id: "code",
                    label: "Usage Code",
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
                    label: "Diagram (Light)",
                    content: (
                      <VaporDiagram
                        diagram="vapor"
                        theme="light"
                        title="Vapor Architecture (Light)"
                      />
                    ),
                  },
                  {
                    id: "callouts",
                    label: "Callouts",
                    content: (
                      <div>
                        <Callout tone="info" title="Info">
                          Tokens cascade cleanly from panel theme classes (
                          <code>.t-dark</code>, <code>.t-paper</code>,{" "}
                          <code>.t-light</code>, <code>.t-black</code>).
                        </Callout>
                        <Callout tone="tip" title="Tip">
                          Right-click the top-left logo or press{" "}
                          <Kbd keys="shift+f10" /> for the Brand Context Menu.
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
              <Accordion
                defaultExpandedKeys={["tufte"]}
                items={[
                  {
                    id: "tufte",
                    title: "Why remove background grids, hatch bars, and micro-icons?",
                    tag: "Tufte",
                    content:
                      "Non-data ink competes with actual content. Removing background grids from diagrams and hatch bars from pages lets typography, structure, and semantic color carry the hierarchy effortlessly.",
                  },
                  {
                    id: "alexander",
                    title: "How do Christopher Alexander’s principles show up here?",
                    tag: "Alexander",
                    content:
                      "Strong centers (one focal diagram or reading column per section), clear levels of scale (sentence-case display vs 14.5px prose vs 11px annotations), and generous positive whitespace.",
                  },
                  {
                    id: "icons",
                    title: "When should an icon be used?",
                    tag: "Policy",
                    content:
                      "Only when it communicates a functional affordance (search, copy/check, chevron, close, external link) or a semantic state (ok, warn, error) — rendered at 15px–22px so it reads with proper optical weight.",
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
