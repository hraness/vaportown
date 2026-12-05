import { Suspense, lazy } from "react";
import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { TerminalFrame } from "../components/TerminalFrame";
import { VaporDiagram } from "../components/VaporDiagram";
import { INSTALL, REPOS } from "../data/product";

const LiveMockupFrame = lazy(() =>
  import("../components/LiveMockupFrame").then((m) => ({
    default: m.LiveMockupFrame,
  })),
);

const COMMANDS = [
  ["vapor claude · vapor codex · vapor agy", "Start an agent on the account with the most room. Claude Code and Codex sessions switch accounts at a limit."],
  ["vapor", "A full-screen view of every account, its usage and its sessions."],
  ["vapor pool import", "Find the accounts you are already signed in to."],
  ["vapor pool add … --config-dir <dir>", "Add another subscription from its own sign-in folder."],
  ["vapor pool ls · status", "List accounts and their state. Usage and reset times are in the full-screen view."],
  ["vapor pool hold · unhold", "Keep Vapor off an account, then let it back on."],
  ["vapor pool claim-reset <account>", "Use a free reset the account has earned."],
  ["vapor dispatch", "Send a task into a Rex pane, like the menu bar app does. Needs Rex."],
  ["vapor tasks", "List tasks and their state, including sessions you started by hand."],
  ["vapor plugin ls · test", "See installed plugins and try one."],
  ["vapor daemon install · start · stop · status", "Manage the local service on a Mac. On Linux, run vapord --state ~/.config/vapor/pool.json under your own service manager."],
  ["vapor doctor", "Check the service, Rex, Vapor Browser and your sign-ins. Add --json for scripts."],
] as const;

const SETUPS = [
  {
    setup: "Any terminal on a Mac",
    where: "Ghostty, iTerm2, Kitty, Alacritty, VS Code, Terminal",
    how: "Run vapor claude where you would run claude. Nothing else changes.",
  },
  {
    setup: "Linux, SSH, tmux",
    where: "A dev box, a tmux pane, a mosh session",
    how: "Builds for x86_64 and ARM64. No Mac and no window needed.",
  },
  {
    setup: "With Rex",
    where: "Rex",
    how: "Everything above, plus vapor dispatch and the menu bar app, which open a pane per task.",
  },
  {
    setup: "Several machines",
    where: "A laptop and a desktop, or a Mac and a build box",
    how: "Point the CLI on one machine at the service on another through an SSH tunnel, so both draw on one list of accounts. Each machine still signs in to its own agents.",
  },
] as const;

export function RouterPage() {
  return (
    <>
      {/* 1. Hero */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div className="hero-grid" style={{ marginTop: 8, paddingBottom: "var(--pad-y)" }}>
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">
                The vapor CLI · free · macOS and Linux
              </div>
              <h1 className="hero-claim">
                Type <code>vapor claude</code> instead of <code>claude</code>.
                Keep your terminal.
              </h1>
              <p className="hero-sub">
                Vapor starts the agent on whichever of your subscriptions has
                the most room. When that one hits its 5-hour or weekly limit,
                the session carries on in the same pane on the next. No Mac
                app, no special terminal, no account with us.
              </p>
              <div className="cta-row">
                <Link
                  to="/docs/$slug"
                  params={{ slug: "getting-started" }}
                  className="btn btn-primary"
                >
                  <span>Get started</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link to="/dispatch" className="btn">
                  <span>The Mac app</span>
                </Link>
                <a
                  href={REPOS.vapor}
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
                ariaLabel="Vapor CLI examples"
                items={[
                  {
                    id: "wrap",
                    label: "Start an agent",
                    content: (
                      <TerminalFrame
                        title="macOS and Linux"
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
                    id: "accounts",
                    label: "Your accounts",
                    content: (
                      <TerminalFrame
                        title="See them, add one, pause one"
                        commands={[
                          "vapor   # full-screen: usage and resets for every account",
                          "vapor pool add --id claude:work --provider claude --label work --config-dir ~/.config/vapor/profiles/claude/work",
                          "vapor pool hold claude:personal --reason \"saving it for tonight\"",
                          "vapor pool claim-reset codex:team",
                        ]}
                      />
                    ),
                  },
                  {
                    id: "fleet",
                    label: "Two machines",
                    content: (
                      <TerminalFrame
                        title="One list of accounts, through an SSH tunnel"
                        commands={[
                          "# Replace pool-host with the machine running vapord",
                          "ssh -N -L 17845:127.0.0.1:7845 user@pool-host",
                          "# In another terminal on this machine:",
                          "export VAPOR_DAEMON_URL=http://127.0.0.1:17845",
                          "vapor pool status",
                        ]}
                      />
                    ),
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. What happens at a limit */}
      <section className="panel t-paper" id="limits">
        <div className="panel-inner">
          <div className="eyebrow-quiet">At a limit</div>
          <div className="section-head">
            <h2 className="section-title">
              What Vapor does when a subscription runs out.
            </h2>
            <p className="section-lead">
              A replay of the sequence: a Claude Code session hits its 5-hour
              limit and continues on a second account.
            </p>
          </div>

          <Suspense
            fallback={
              <div
                className="sl-desktop"
                data-wallpaper="sage"
                style={{ minHeight: 520 }}
                aria-hidden="true"
              />
            }
          >
            <LiveMockupFrame
              scenarioId="in-place-rotation"
              initialThemeId="tokyo-night"
              wallpaper="sage"
              startMs={3200}
              menuBarStatus="vapor · switching pro-1 → pro-2"
            />
          </Suspense>

          <div className="cols-4" style={{ marginTop: 28 }}>
            <article className="col-card">
              <h3>1. It sees the limit</h3>
              <p>
                Vapor reads what the agent prints. When Claude Code or Codex
                says the 5-hour or weekly limit is reached, it acts.
              </p>
            </article>
            <article className="col-card">
              <h3>2. It tries a reset</h3>
              <p>
                If a Codex account has a free reset banked, Vapor uses it and
                the session stays where it is.
              </p>
            </article>
            <article className="col-card">
              <h3>3. It picks the next account</h3>
              <p>
                Otherwise it chooses the account with the most room left,
                skipping any you paused. If that agent is spent everywhere, it
                moves to another agent you have signed in.
              </p>
            </article>
            <article className="col-card">
              <h3>4. It hands over</h3>
              <p>
                A new session starts in the same pane and reads a handoff file:
                the last 20 turns, plus a copy of the transcript. A reply that
                was mid-stream stops at the limit; the next one picks up from
                there.
              </p>
            </article>
          </div>
          <p className="ps-note">
            Antigravity does not report a limit, so <code>vapor agy</code>{" "}
            chooses an account at the start and stays on it.
          </p>

          <div className="section-head" style={{ marginTop: 44 }}>
            <h2 className="section-title">And while a session runs.</h2>
            <p className="section-lead">
              A session started by Vapor is looked after, so it does not sit
idle on something small. The first two stop the moment you type,
              and each has a switch.
            </p>
          </div>
          <div className="cols-3">
            <article className="col-card">
              <h3>The folder question</h3>
              <p>
                When the agent asks whether to work in the folder you started
                it in, Vapor says yes. It answers only for that folder (for
                Codex, its repository) and never approves anything wider. Off
                with{" "}
                <code>--no-auto-approve</code>.
              </p>
            </article>
            <article className="col-card">
              <h3>A turn that died</h3>
              <p>
                If a turn fails because the API was overloaded or unreachable,
                Vapor waits, then asks the agent to continue from its last
                confirmed result. Claude Code and Codex. Off with{" "}
                <code>--no-auto-continue</code>.
              </p>
            </article>
            <article className="col-card">
              <h3>Waiting on you</h3>
              <p>
                When the agent needs a permission, an answer or a sign-in, the
                session is marked as waiting, in any terminal.{" "}
                <code>vapor tasks</code> shows the state, and the menu bar app
                lists it first.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* 3. Commands */}
      <section className="panel t-dark" id="commands">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Commands</div>
          <div className="section-head">
            <h2 className="section-title">The whole command line.</h2>
            <p className="section-lead">
              Everything the menu bar app does is here too, so scripts and
              agents can drive it.
            </p>
          </div>
          <div className="sl-cli-layout">
            <div className="doc-table-wrap" style={{ margin: 0 }}>
              <table className="doc-table">
                <tbody>
                  {COMMANDS.map(([cmd, what]) => (
                    <tr key={cmd}>
                      <td>
                        <code>{cmd}</code>
                      </td>
                      <td>{what}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <VaporDiagram
                diagram="vapor"
                theme="dark"
                title="How the pieces fit: the CLI, the local service and your agents' own sign-ins"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4. Where it runs */}
      <section className="panel t-light" id="setups">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Where it runs</div>
          <div className="section-head">
            <h2 className="section-title">It fits the setup you have.</h2>
            <p className="section-lead">
              Accounts stay signed in through each vendor's own CLI, wherever it
              keeps its credentials. Stop using Vapor and nothing needs undoing.
            </p>
          </div>

          <div className="cols-4">
            {SETUPS.map((row) => (
              <article className="col-card" key={row.setup}>
                <h3>{row.setup}</h3>
                <p>
                  <strong>{row.where}</strong>
                </p>
                <p>{row.how}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Extend */}
      <section className="panel t-paper" id="extend">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Extend it</div>
          <div className="section-head">
            <h2 className="section-title">
              Rules in a file. Plugins in any language.
            </h2>
            <p className="section-lead">
              A plugin is a program that reads JSON on stdin. Vapor runs it
              when something happens.
            </p>
          </div>
          <div className="cols-3">
            <article className="col-card">
              <h3>Events</h3>
              <p>
                Run a script when an account hits a limit, when a session moves
                to another account, or when a reset becomes available. Post to
                Slack, log usage, ring a bell.
              </p>
            </article>
            <article className="col-card">
              <h3>Choosing accounts</h3>
              <p>
                A <code>select_account</code> plugin can prefer one
                subscription for a project or keep another for the evening,
                within the accounts that are ready.
              </p>
            </article>
            <article className="col-card">
              <h3>Routing tasks</h3>
              <p>
                <code>routing.toml</code> sends tasks to a project, window and
                agent by prompt or folder. A <code>route_dispatch</code> plugin
                can decide in code.
              </p>
            </article>
          </div>
          <div className="cta-row" style={{ marginTop: 24 }}>
            <Link
              to="/docs/$slug"
              params={{ slug: "plugins" }}
              className="btn btn-primary"
            >
              <span>Plugin guide</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link to="/dispatch" className="btn">
              <span>The Mac app</span>
            </Link>
            <Link to="/browser" className="btn">
              <span>Vapor Browser</span>
            </Link>
            <Link to="/download" className="btn">
              <span>Download</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
