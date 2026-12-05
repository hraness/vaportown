import { Suspense, lazy } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import {
  BrowserShot,
  FeatureRow,
  MenuBar,
  PanelShot,
  PhoneShot,
} from "../components/ProductShot";
import { TerminalFrame } from "../components/TerminalFrame";
import { SITE_META } from "../data/doc-nav";
import { INSTALL } from "../data/product";

const LiveMockupFrame = lazy(() =>
  import("../components/LiveMockupFrame").then((m) => ({
    default: m.LiveMockupFrame,
  })),
);

const LazyHeroMockupStage = lazy(() =>
  import("@vaportown/mockups").then((m) => ({
    default: m.MockupStage,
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
    name: "Vapor App",
    what: "The macOS menu bar app and iOS companion. Send tasks, watch every subscription, see which agent is waiting on you.",
    needs: "Apple silicon Mac (macOS 14+) + iPhone over Cloud Relay.",
    to: "/app" as const,
    cta: "The app",
  },
  {
    name: "vapor",
    what: "The command-line harness. Run vapor claude, vapor codex or vapor agy in any terminal and it switches accounts at a limit.",
    needs: "macOS or Linux. No app, no Rex.",
    to: "/harness" as const,
    cta: "The CLI",
  },
  {
    name: "Vapor Browser",
    what: "One browser your agents share. Sign in once per site; every agent on every subscription reuses it.",
    needs: "Apple silicon Mac, macOS 14+. Comes inside Vapor.app, or installs on its own.",
    to: "/browser" as const,
    cta: "The browser",
  },
  {
    name: "Vapor Studio",
    what: "The full Vapor suite: Vapor Music's live WebGL score desk, Vapor Forum for agent coordination & D1 sync, and plugins.",
    needs: "Standalone tools and installable app extensions.",
    to: "/studio" as const,
    cta: "Explore Studio",
  },
] as const;

export function HomePage() {
  return (
    <>
      {/* 1. What Vapor is, with the real menu over a live terminal */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8 }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">
                Free menu bar app + CLI · macOS, Linux and iOS companion
              </div>
              <h1 className="hero-claim">
                Send coding agents a task from your menu bar.
              </h1>
              <p className="hero-sub">
                Vapor starts <code>Claude Code</code> or <code>Codex</code> on
                whichever of your subscriptions has the most room. When one
                hits its limit, the work carries on in the same terminal pane
                on another. Codex resets you have banked are claimed for you,
                the CLI runs <code>Antigravity</code> too, and the iPhone
                companion keeps every Mac&apos;s tasks and pools in reach.
              </p>
              <div className="cta-row">
                <Link to="/download" className="btn btn-primary">
                  <span>Download</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link to="/app" className="btn">
                  <span>The app</span>
                </Link>
                <Link to="/harness" className="btn">
                  <span>The CLI</span>
                </Link>
                <Link to="/studio" className="btn">
                  <span>Studio</span>
                </Link>
                <a
                  href={SITE_META.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn"
                >
                  <span>GitHub</span>
                  <NerdGlyph name="external" size="sm" />
                </a>
              </div>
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
                          "vapor daemon install   # start the local service",
                          "vapor pool import      # find the accounts you're signed in to",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "curl",
                    label: "CLI only",
                    content: (
                      <TerminalFrame
                        title="macOS (Apple silicon) and Linux"
                        commands={[
                          INSTALL.cli,
                          "vapor daemon install   # Linux: vapord --state ~/.config/vapor/pool.json",
                          "vapor pool import",
                          "vapor claude   # or vapor codex, vapor agy",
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
                        commands={[INSTALL.cargo, "vapor daemon install", "vapor pool import", "vapor"]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          </div>

          <div style={{ paddingBottom: "var(--pad-y)" }}>
            <figure
              className="sl-desktop"
              data-wallpaper="indigo"
              data-shot="hero"
              style={{ margin: 0 }}
            >
              <MenuBar />
              <div className="ps-desk-trio">
                <Suspense fallback={<div aria-hidden="true" />}>
                  <LiveMockupFrame
                    scenarioId="multi-agent-fleet"
                    initialThemeId="tokyo-night"
                    showDesktopChrome={false}
                    showControls={false}
                  />
                </Suspense>
                <PanelShot
                  name="dispatch"
                  eager
                  alt="The Vapor menu: a task typed into the prompt, the project and agent pickers, one session under Needs you asking for a permission, three under Working, and four subscriptions with their 5-hour and weekly usage."
                />
                <PhoneShot
                  name="tasks"
                  eager
                  alt="Vapor for iOS showing Tasks across Mac Studio and MacBook, with one blocked session waiting for input and one working session."
                />
              </div>
            </figure>
            <p className="ps-note">
              The menu and iPhone views are screenshots of the real apps over
              sample data. On a wide screen, the terminal beside them replays
              what Vapor does on your Mac: each task gets its own pane, on the
              account with the most room.
            </p>
          </div>
        </div>
      </section>

      {/* 2. The menu, feature by feature */}
      <section className="panel t-paper" id="menu">
        <div className="panel-inner">
          <div className="eyebrow-quiet">The menu bar app</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">
              One small window for every agent and every subscription.
            </h2>
            <p className="section-lead">
              Press <code>⌘⇧V</code> anywhere. Vapor.app is free, signed and
              notarized, and updates itself.
            </p>
          </div>

          <FeatureRow
            title="Type a task. Press ⌘↩."
            figure={
              <PanelShot
                name="tasks"
                alt="The Vapor menu's Home tab. One session is under Needs you, asking for permission to run a migration. Three more are under Working, each with its project and model."
              />
            }
          >
            <p>
              Pick a project, or leave it on Auto, and choose Claude or Codex.
              Vapor chooses the account, opens a pane in{" "}
              <a
                href="https://www.superlogical.com/rex"
                target="_blank"
                rel="noreferrer"
                className="sl-link"
              >
                Rex
              </a>
              , a terminal other programs can drive, and starts the agent with
              your prompt. You never touch a tab.
            </p>
            <ul>
              <li>
                A session that needs a permission, an answer or a sign-in is
                listed first, with what it is asking, and counted in the menu
                bar. Then working, then finished.
              </li>
              <li>
                Paste or drop files and images to send them with the prompt.
              </li>
              <li>
                Click a task to jump to its pane. Sessions you start yourself
                with <code>vapor claude</code> are listed too.
              </li>
              <li>
                The same thing from a terminal:{" "}
                <code>vapor dispatch --project api "fix the flaky sync test"</code>
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            flip
            title="See what is left on every subscription."
            figure={
              <PanelShot
                name="accounts"
                alt="Four accounts in the Vapor menu, one line each. One Claude account is at its 5-hour limit and comes back in 44 minutes, two show green meters, and the Codex account has a Claim Reset button."
              />
            }
          >
            <p>
              Each account shows its 5-hour and weekly usage, when a spent one
              comes back, and how many sessions are on it right now. Vapor's
              local service asks the vendors' own tools for the numbers; it
              does not estimate them.
            </p>
            <ul>
              <li>
                Add a second or third Claude or Codex account from the menu.
                Sign-in happens in the vendor's own CLI; Vapor does not copy
                or store your credentials.
              </li>
              <li>Pause an account to keep Vapor off it.</li>
            </ul>
          </FeatureRow>

          <FeatureRow
            title="Know what happened while you were away."
            figure={
              <PanelShot
                name="activity"
                alt="The Activity tab: a limit hit on one Claude account, a switch to the next, an earned Codex reset becoming available, and sessions starting and ending."
              />
            }
          >
            <p>
              Activity is a plain log: which account hit a limit, where the
              session went next, which reset became available, which session
              ended. Turn on notifications to hear about limits, switches and
              resets.
            </p>
          </FeatureRow>

          <div className="cta-row" style={{ marginTop: 8 }}>
            <Link to="/app" className="btn btn-primary">
              <span>Everything in the Mac &amp; iOS app</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
          </div>
        </div>
      </section>

      {/* 3. What happens at a limit */}
      <section className="panel t-dark" id="limits">
        <div className="panel-inner">
          <div className="eyebrow-quiet">At a 5-hour or weekly limit</div>
          <div className="section-head">
            <h2 className="section-title">
              The session moves to your next subscription. The pane stays put.
            </h2>
            <p className="section-lead">
              Most tools wait for the limit to reset, or make you log out and
              back in. Vapor carries on.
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
                When Claude Code or Codex prints its limit message, Vapor picks
                the account with the most room and starts a session there, in
                the same pane. Your layout does not move.
              </p>
            </article>
            <article className="col-card">
              <h3>It starts with the context</h3>
              <p>
                The new session is told to read a handoff file: the last 20
                turns, plus a copy of the full transcript. It is a new session,
                not a resume, and a reply that was mid-stream stops at the
                limit.
              </p>
            </article>
            <article className="col-card">
              <h3>Out of Claude? Carry on in Codex.</h3>
              <p>
                If every account for one agent is spent, the work continues on
                another agent you have signed in. Antigravity does not report a
                limit, so its sessions are never switched.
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
              A reset you have earned should not sit unused.
            </h2>
            <p className="section-lead">
              Claude and Codex sometimes grant a free reset of your limit.
              Vapor uses Codex's on its own and Claude's when you say so.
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
              <h3>Codex: claimed automatically</h3>
              <p>
                When a Codex account hits its limit and has a reset banked,
                Vapor redeems it and the session keeps going on the same
                account. Nothing to install, nothing to click.
              </p>
            </article>
            <article className="col-card">
              <h3>Claude: one click</h3>
              <p>
                Claude's reset button lives on claude.ai, not in Claude Code.
                The menu shows <strong>Claim Reset</strong> on an account that
                looks eligible, and a small helper, installed separately,
                presses the button for you in a sign-in kept apart from your
                everyday browser.
              </p>
            </article>
            <article className="col-card">
              <h3>From the terminal</h3>
              <p>
                <code>vapor pool claim-reset &lt;account&gt;</code> does the
                same for either agent.{" "}
                <Link
                  to="/docs/$slug"
                  params={{ slug: "reset-claiming" }}
                  className="sl-link"
                >
                  How reset claiming works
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
              One browser for all your agents, and none of it is your Chrome.
            </h2>
            <p className="section-lead">
              It comes inside Vapor.app, and installs on its own without it.
              Any agent that can run a command or speak MCP can use it.
            </p>
          </div>

          <FeatureRow
            wide
            title="Sign in once. Every agent reuses it."
            figure={
              <BrowserShot
                name="two-factor"
                shot="browser-handoff"
                alt="A Vapor Browser window showing a two-step verification page. A footer along the bottom reads: Enter the code from your authenticator, then choose Return to agent, with the profile name and Cancel and Return to agent buttons."
              />
            }
          >
            <p>
              Sign-ins belong to a named profile such as <code>work</code>, not
              to an agent or a subscription. When a session moves from one
              Claude account to another, or from Claude to Codex, the browser
              is still signed in.
            </p>
            <p>
              When a site wants a password or a code, the agent opens the
              window and tells you what it needs. You do that part
              and press <strong>Return to agent</strong>.
            </p>
            <div className="cta-row" style={{ marginTop: 14 }}>
              <Link to="/browser" className="btn btn-primary">
                <span>Why not a Chrome profile</span>
                <NerdGlyph name="arrowRight" size="sm" />
              </Link>
            </div>
          </FeatureRow>
        </div>
      </section>

      {/* 6. Modular */}
      <section className="panel t-paper" id="pieces">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Use one piece or all of them</div>
          <div className="section-head">
            <h2 className="section-title">
              Best with Rex. Fine in any terminal.
            </h2>
            <p className="section-lead">
              The menu bar app opens its panes in{" "}
              <a
                href="https://www.superlogical.com/rex"
                target="_blank"
                rel="noreferrer"
                className="sl-link"
              >
                Rex
              </a>
              . The CLI needs nothing: Ghostty, iTerm2, tmux, VS Code, an SSH
              session on a Linux box.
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
            Underneath is <code>vapord</code>, a small local service that
            tracks your accounts and their usage. The app and the CLI both talk
            to it, so they always agree.{" "}
            <Link to="/compare" className="sl-link">
              How Vapor compares with other tools
            </Link>
            .
          </p>
        </div>
      </section>

      {/* 7. Price and trust */}
      <section className="panel t-dark" id="price">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Price</div>
          <div className="section-head">
            <h2 className="section-title">
              Free on your Mac. $10 a month across several.
            </h2>
            <p className="section-lead">
              Everything on this page is free and needs no Vapor account. The
              source is on GitHub.
            </p>
          </div>
          <div className="cols-3">
            <article className="col-card">
              <h3>Free</h3>
              <p>
                The Mac app with Vapor Browser inside, the CLI, the Claude
                reset helper, plugins, automatic switching and reset claiming.
                No sign-up, no telemetry.
              </p>
            </article>
            <article className="col-card">
              <h3>Vapor Pro · $10 a month</h3>
              <p>
                For more than one machine. Sign in from the app's Settings
                and pick any of your machines in the menu, or from the{" "}
                <code>vapor</code> command, to see and send tasks there. No
                tunnels to set up.{" "}
                <Link to="/pricing" className="sl-link">
                  Pricing
                </Link>
                .
              </p>
            </article>
            <article className="col-card">
              <h3>Your sign-ins stay where they are</h3>
              <p>
                Each account signs in through the vendor's own CLI and its
                credentials stay where that CLI keeps them. Vapor runs no proxy and
                stores no tokens. The code is{" "}
                <a
                  href={SITE_META.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="sl-link"
                >
                  public
                </a>{" "}
                under FSL-1.1-MIT, which becomes MIT after two years.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 8. The 3D desk */}
      <section
        aria-label="Vapor 3D workstation showcase"
        style={{
          position: "relative",
          width: "100%",
          overflow: "hidden",
          background: "#e6b88e",
          borderBottom: "1px solid var(--border-dark, rgba(255,255,255,0.08))",
        }}
      >
        <Suspense
          fallback={
            <div
              style={{
                width: "100%",
                height: "clamp(340px, 66vh, 680px)",
                background:
                  "linear-gradient(180deg, #b88b76 0%, #e6b88e 58%, #c79a74 100%)",
              }}
              aria-hidden="true"
            />
          }
        >
          <LazyHeroMockupStage
            variant="hero"
            initialScenarioId="multi-agent-fleet"
            initialThemeId="tokyo-night"
            initialMode="3d"
            autoPlay
            requireDragToggle
          />
        </Suspense>
      </section>

      {/* 9. Closing */}
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Install</div>
          <div className="section-head" style={{ marginBottom: 22 }}>
            <h2 className="section-title">A minute to install. No account.</h2>
            <p className="section-lead">
              Vapor finds the Claude Code, Codex and Antigravity accounts you
              are already signed in to.
            </p>
          </div>
          <div className="cta-row">
            <Link to="/download" className="btn btn-primary">
              <span>Download</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: "getting-started" }}
              className="btn"
            >
              <span>Getting started</span>
            </Link>
            <Link to="/buildlog" className="btn">
              <span>Buildlog</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
