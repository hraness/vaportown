import { Suspense, lazy } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import {
  BrowserShot,
  FeatureRow,
  PanelShot,
} from "../components/ProductShot";
import { TerminalFrame } from "../components/TerminalFrame";
import { SITE_META } from "../data/doc-nav";
import { INSTALL } from "../data/product";

const LiveMockupFrame = lazy(() =>
  import("../components/LiveMockupFrame").then((m) => ({
    default: m.LiveMockupFrame,
  })),
);

const CoastalDemo = lazy(() =>
  import("@vaportown/mockups/CoastalDemo").then((m) => ({
    default: m.CoastalDemo,
  })),
);

function MockupFallback({
  wallpaper,
}: {
  readonly wallpaper: "indigo" | "sage" | "amber";
}) {
  return (
    <div
      className="sl-desktop"
      data-wallpaper={wallpaper}
      style={{ minHeight: 520 }}
      aria-hidden="true"
    />
  );
}

const PIECES = [
  {
    name: "Vapor for Mac",
    what: "Menu bar popover and ⌘O session window to dispatch tasks, monitor quotas, and focus blocked agents.",
    needs: "Apple silicon Mac, macOS 14+ · Optional iOS companion",
    to: "/app" as const,
    cta: "See Mac & iOS apps",
  },
  {
    name: "Vapor CLI",
    what: "Wrap claude, codex, or agy in any terminal to pick your least-used account and rotate in place at a limit.",
    needs: "macOS (Apple silicon) and Linux (x86_64, ARM64)",
    to: "/harness" as const,
    cta: "Inspect CLI commands",
  },
  {
    name: "Vapor Browser",
    what: "Shared WebKit profiles for agents plus standalone desktop browsing, two-factor handoffs, and saved workflows.",
    needs: "Apple silicon Mac, macOS 14+ · Bundled or standalone",
    to: "/browser" as const,
    cta: "See browser isolation",
  },
  {
    name: "Vapor Studio",
    what: "Trace usage with Trail, play a score in Vapor Music, or find your team’s decisions in Forum.",
    needs: "Tools for music, usage, and shared project work",
    to: "/studio" as const,
    cta: "Open Vapor Studio",
  },
] as const;

export function HomePage() {
  return (
    <>
      {/* 1. Hero + CoastalDemo */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8 }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">Mac app and CLI</div>
              <h1 className="hero-claim">
                Keep coding agents running across every subscription
              </h1>
              <p className="hero-sub">
                Vapor pools Claude Code, Codex, and Antigravity on Mac and
                Linux. When one account reaches its limit, the next can pick up
                the work in the same terminal pane.
              </p>
              <div className="cta-row">
                <Link to="/download" className="btn btn-primary">
                  <span>Download Vapor</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link to="/harness" className="btn">
                  <span>Explore the CLI</span>
                </Link>
                <Link to="/app" className="sl-link" style={{ alignSelf: "center", marginLeft: 6 }}>
                  See Mac &amp; iOS apps →
                </Link>
              </div>
              <p className="ps-note" style={{ marginTop: 10 }}>
                Free on macOS 14+ (Apple silicon) and Linux · FSL-1.1-MIT
              </p>
            </div>

            <div className="hero-term-col">
              <Tabs
                ariaLabel="Install Vapor"
                items={[
                  {
                    id: "mac",
                    label: "Mac app + CLI",
                    content: (
                      <TerminalFrame
                        title="Apple silicon, macOS 14+"
                        commands={[
                          INSTALL.mac,
                          "vapor daemon install",
                          "vapor pool import",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "cli-macos",
                    label: "CLI (macOS)",
                    content: (
                      <TerminalFrame
                        title="macOS (Apple silicon)"
                        commands={[
                          INSTALL.cli,
                          "vapor daemon install",
                          "vapor pool import",
                          "vapor claude",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "cli-linux",
                    label: "CLI (Linux)",
                    content: (
                      <TerminalFrame
                        title="Linux x86_64 and ARM64"
                        commands={[
                          INSTALL.cli,
                          "nohup vapord --state ~/.config/vapor/pool.json >/tmp/vapord.log 2>&1 &",
                          "vapor pool import",
                          "vapor claude",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "cargo",
                    label: "Cargo",
                    content: (
                      <TerminalFrame
                        title="From source (stable Rust)"
                        commands={[INSTALL.cargo, "vapor pool import", "vapor"]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          </div>

          <div style={{ paddingBottom: "var(--pad-y)" }}>
            <Suspense fallback={<div className="ps-coastal-placeholder" aria-hidden="true" />}>
              <CoastalDemo />
            </Suspense>
          </div>
        </div>
      </section>

      {/* 2. Vapor for Mac */}
      <section className="panel t-light" id="mission-introduction">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Missions</div>
          <div className="section-head">
            <h2 className="section-title">Some projects need a second visit</h2>
            <p className="section-lead">
              A Mission keeps a brief across sessions. Give it an allowance and a reason to come back.
              A new sound pack can change a musician’s guide. A single answer can unblock its next revision.
            </p>
          </div>
          <Link to="/app" hash="missions" className="btn">Walk through a Mission →</Link>
        </div>
      </section>

      <section className="panel t-paper" id="menu">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Vapor for Mac</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">
              Dispatch from the menu bar or full desktop window
            </h2>
            <p className="section-lead">
              Press <code>⌘⇧V</code> anywhere to dispatch from the menu bar, or{" "}
              <code>⌘O</code> to open the full session browser. Developer ID
              signed, Apple notarized, and updated via Sparkle 2.
            </p>
          </div>

          <FeatureRow
            title="Type a task and press ⌘↩"
            figure={
              <PanelShot
                name="tasks"
                alt="The Vapor menu's Home tab. One session is under Needs you, asking for permission to run a migration. Three more are under Working, each with its project and model."
              />
            }
          >
            <p>
              Pick a repository, or leave it on Auto so Vapor infers it from
              your prompt, and choose Claude Code or Codex. Vapor selects your
              highest-remaining 5h/7d window, tiles up to four panes per tab in{" "}
              <a
                href="https://www.superlogical.com/rex"
                target="_blank"
                rel="noreferrer"
                className="sl-link"
              >
                Rex
              </a>
              , and launches the agent.
            </p>
            <ul>
              <li>
                Sessions waiting on a permission, an answer, or a sign-in appear
                first under <strong>Needs you</strong> and increment the menu
                bar and Dock badge counts.
              </li>
              <li>
                Press <code>⌘O</code> (or Option-click the menu bar icon) for
                the full Vapor window with <code>J</code>/<code>K</code> list
                navigation, <code>⌘K</code> filtering, <code>⌘R</code> inline
                renaming, and <code>⌘N</code> task creation.
              </li>
              <li>
                Paste or drop files and images to attach their paths, or click
                any session to focus its Rex pane.
              </li>
              <li>
                Run the same dispatch from a shell:{" "}
                <code>vapor dispatch --project api &quot;fix the flaky sync test&quot;</code>
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            flip
            title="Track 5-hour and weekly quotas"
            figure={
              <PanelShot
                name="accounts"
                alt="Four accounts in the Vapor menu, one line each. One Claude account is at its 5-hour limit and resets in 44 minutes, two show green meters, and the Codex account has a Claim Reset button."
              />
            }
          >
            <p>
              Every row shows 5-hour and weekly usage, remaining reset
              countdowns when an account is depleted, and active session counts.
              The local <code>vapord</code> service queries Claude Code, Codex,
              and Antigravity directly instead of guessing from prompt length.
            </p>
            <ul>
              <li>
                Add a second or third Claude or Codex subscription from the
                menu. Sign-in runs inside the vendor&apos;s own CLI, leaving
                credentials in their native directory or Keychain slot.
              </li>
              <li>
                Pause routing to any account when you want to reserve its quota
                for later.
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            title="Review limits, handoffs, and resets"
            figure={
              <PanelShot
                name="activity"
                alt="The Activity tab: a limit hit on one Claude account, a switch to the next, an earned Codex reset becoming available, and sessions starting and ending."
              />
            }
          >
            <p>
              The Activity tab logs every quota hit, account handoff, newly
              eligible reset, and completed session. Enable macOS notifications
              in Settings to get rate-limited alerts for switches and resets.
            </p>
          </FeatureRow>

          <div className="cta-row" style={{ marginTop: 8 }}>
            <Link to="/app" className="btn btn-primary">
              <span>See Mac &amp; iOS apps</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
          </div>
        </div>
      </section>

      {/* 3. What happens at a limit */}
      <section className="panel t-dark" id="limits">
        <div className="panel-inner">
          <div className="eyebrow-quiet">In-place rotation</div>
          <div className="section-head">
            <h2 className="section-title">
              Rotate subscriptions in place without closing your pane
            </h2>
            <p className="section-lead">
              When Claude Code or Codex hits a 5-hour or weekly limit, Vapor
              catches the stop in your terminal and switches to your next ready
              account in the same pane.
            </p>
          </div>

          <div data-shot="limit-switch">
            <Suspense fallback={<MockupFallback wallpaper="sage" />}>
              <LiveMockupFrame
                scenarioId="in-place-rotation"
                initialThemeId="tokyo-night"
                wallpaper="sage"
                startMs={3200}
                menuBarStatus="vapor · switching pro-1 → pro-2"
              />
            </Suspense>
          </div>

          <div className="cols-3" style={{ marginTop: 28 }}>
            <article className="col-card">
              <h3>Same pane, next account</h3>
              <p>
                When Claude Code or Codex prints a quota stop, Vapor confirms
                the stalled process exited and launches the next ready account
                in the same pane.
              </p>
            </article>
            <article className="col-card">
              <h3>20-turn handoff file</h3>
              <p>
                Reads a handoff file containing the last 20 turns and full
                transcript path on disk. Any partial turn interrupted mid-stream
                stops at the quota boundary.
              </p>
            </article>
            <article className="col-card">
              <h3>Cross-provider fallback</h3>
              <p>
                When every account for one vendor is depleted, Vapor continues
                in another signed-in CLI such as Codex. Antigravity emits no
                quota signal, so its sessions stay put.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 4. Resets */}
      <section className="panel t-paper" id="resets">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Earned resets</div>
          <div className="section-head">
            <h2 className="section-title">
              Claim banked quota resets before switching accounts
            </h2>
            <p className="section-lead">
              Vapor claims banked Codex resets automatically and redeems
              eligible Claude resets in one click.
            </p>
          </div>

          <div data-shot="reset-claim">
            <Suspense fallback={<MockupFallback wallpaper="amber" />}>
              <LiveMockupFrame
                scenarioId="codex-reset-claim"
                initialThemeId="tokyo-night"
                wallpaper="amber"
                startMs={2400}
                menuBarStatus="vapor · codex reset ready"
              />
            </Suspense>
          </div>

          <div className="cols-3" style={{ marginTop: 28 }}>
            <article className="col-card">
              <h3>Codex: automatic redemption</h3>
              <p>
                When a Codex account hits its quota with a reset banked, Vapor
                redeems it immediately so the active session continues on the
                same account.
              </p>
            </article>
            <article className="col-card">
              <h3>Claude: one-click helper</h3>
              <p>
                Claude&apos;s reset button lives on claude.ai. At 98% weekly
                usage with over 24h left, Vapor shows{" "}
                <strong>Claim Reset</strong> and clicks the button inside a
                dedicated sign-in window kept apart from your personal browser.
              </p>
            </article>
            <article className="col-card">
              <h3>CLI parity</h3>
              <p>
                Run <code>vapor pool claim-reset &lt;account&gt;</code> from any
                terminal to redeem a reset on demand.{" "}
                <Link
                  to="/docs/$slug"
                  params={{ slug: "reset-claiming" }}
                  className="sl-link"
                >
                  Read the reset claiming guide
                </Link>
                .
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 5. Vapor Browser */}
      <section className="panel t-light" id="browser">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Vapor Browser</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">
              Isolate agent web sessions from your Chrome
            </h2>
            <p className="section-lead">
              Bundled inside Vapor.app and available standalone for macOS. Any
              agent that runs shell commands or speaks MCP can share its named
              profiles.
            </p>
          </div>

          <FeatureRow
            wide
            title="Sign in once and reuse across every agent"
            figure={
              <BrowserShot
                name="two-factor"
                shot="browser-handoff"
                alt="A Vapor Browser window showing a two-step verification page. A footer along the bottom reads: Enter the code from your authenticator, then choose Return to agent, with the profile name and Cancel and Return to agent buttons."
              />
            }
          >
            <p>
              Cookies and storage belong to a named profile such as{" "}
              <code>work</code>, isolated from Safari and Chrome. When a task
              rotates from one Claude subscription to another, or moves from
              Claude Code to Codex, the profile stays signed in.
            </p>
            <p>
              When a site requests a password, OTP, or CAPTCHA, the agent brings
              the window forward with a one-line prompt. Complete the step and
              click <strong>Return to agent</strong>, or demonstrate a workflow
              with <code>vapor-browser teach</code>.
            </p>
            <div className="cta-row" style={{ marginTop: 14 }}>
              <Link to="/browser" className="btn btn-primary">
                <span>Compare with Chrome profiles</span>
                <NerdGlyph name="arrowRight" size="sm" />
              </Link>
            </div>
          </FeatureRow>
        </div>
      </section>

      {/* 6. Modular */}
      <section className="panel t-paper" id="pieces">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Modular tools</div>
          <div className="section-head">
            <h2 className="section-title">
              Run one tool or the full suite
            </h2>
            <p className="section-lead">
              Vapor for Mac dispatches tasks into{" "}
              <a
                href="https://www.superlogical.com/rex"
                target="_blank"
                rel="noreferrer"
                className="sl-link"
              >
                Rex
              </a>{" "}
              panes. The <code>vapor</code> CLI runs in Ghostty, iTerm2, tmux,
              VS Code, or an SSH session on Linux.
            </p>
          </div>

          <div className="cols-4">
            {PIECES.map((piece) => (
              <article key={piece.name} className="col-card">
                <h3>{piece.name}</h3>
                <p>{piece.what}</p>
                <p>{piece.needs}</p>
                <div className="col-meta">
                  <Link to={piece.to} className="sl-link">
                    {piece.cta} →
                  </Link>
                </div>
              </article>
            ))}
          </div>
          <p className="ps-note">
            Vapor.app and the CLI share one local background service (
            <code>vapord</code> on <code>127.0.0.1:7845</code>), so usage
            meters, active sessions, and hot-reloaded plugins stay in sync
            across both.{" "}
            <Link to="/compare" className="sl-link">
              Compare Vapor with other tools
            </Link>
            .
          </p>
        </div>
      </section>

      {/* 7. Price and trust */}
      <section className="panel t-dark" id="price">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Plans and credentials</div>
          <div className="section-head">
            <h2 className="section-title">
              Run free locally or connect devices for $10/month
            </h2>
            <p className="section-lead">
              Local account switching, Vapor for Mac, the CLI, and Vapor Browser
              are free with no Vapor account required. Vapor Pro connects your
              Macs, Linux machines, and iPhone.
            </p>
          </div>
          <div className="cols-3">
            <article className="col-card">
              <h3>Free locally</h3>
              <p>
                Includes unlimited local accounts, Vapor.app (<code>⌘O</code>{" "}
                window and Vapor Browser), the macOS/Linux CLI, hot-reloaded
                plugins, and zero telemetry.
              </p>
            </article>
            <article className="col-card">
              <h3>Vapor Pro · $10/month</h3>
              <p>
                Links your Macs, Linux machines, and iPhone over Cloud Relay
                with push alerts and cross-device workspace sync.{" "}
                <Link to="/pricing" className="sl-link">
                  See pricing
                </Link>
                .
              </p>
            </article>
            <article className="col-card">
              <h3>Credentials stay local</h3>
              <p>
                Each account signs in through its vendor CLI and keeps tokens in
                its own folder or Keychain. Vapor runs no proxy; source is{" "}
                <a
                  href={SITE_META.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="sl-link"
                >
                  FSL-1.1-MIT on GitHub
                </a>
                .
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 8. Install CTA */}
      <section className="panel t-light">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Get started</div>
          <div className="section-head" style={{ marginBottom: 22 }}>
            <h2 className="section-title">Install Vapor in under a minute</h2>
            <p className="section-lead">
              Vapor imports the Claude Code, Codex, and Antigravity accounts
              already signed in on your machine.
            </p>
          </div>
          <div className="cta-row">
            <Link to="/download" className="btn btn-primary">
              <span>Download Vapor</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: "getting-started" }}
              className="btn"
            >
              <span>Read getting started</span>
            </Link>
            <Link
              to="/buildlog"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
            >
              Read the buildlog →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
