import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { FeatureRow, MenuBarPanel, PanelShot } from "../components/ProductShot";
import { TerminalFrame } from "../components/TerminalFrame";
import { INSTALL, REPOS } from "../data/product";

const NEEDS = [
  ["An Apple silicon Mac, macOS 14 or later", "Signed, notarized, updates itself."],
  [
    "The local service, started once",
    "The first time, the menu says the service is offline. Press Start Daemon; after that it starts at login.",
  ],
  [
    "Claude Code, Codex or Antigravity",
    "At least one, signed in the way you already use it.",
  ],
  [
    "Rex, to send tasks",
    "Rex is a terminal that other programs can drive, so the menu can open a pane for each task. Without Rex the menu still shows your accounts and usage, and the CLI works in any terminal.",
  ],
] as const;

export function DispatchPage() {
  return (
    <>
      {/* 1. Hero */}
      <section className="panel t-dark hero-panel">
        <div className="panel-inner">
          <div
            className="hero-grid"
            style={{ marginTop: 8, paddingBottom: "var(--pad-y)", alignItems: "center" }}
          >
            <div className="hero-claim-col">
              <div className="eyebrow-quiet">
                Vapor for Mac · free · Apple silicon, macOS 14+
              </div>
              <h1 className="hero-claim">
                Your coding agents, one keystroke from anywhere.
              </h1>
              <p className="hero-sub">
                Press <code>⌘⇧V</code>, type what you want done, press{" "}
                <code>⌘↩</code>. Vapor picks the subscription with the most
                room, opens a pane in Rex and starts the agent. The same window
                shows what every subscription has left and which agent is
                waiting on you.
              </p>
              <div className="cta-row">
                <Link to="/download" className="btn btn-primary">
                  <span>Download Vapor.app</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link to="/router" className="btn">
                  <span>The CLI</span>
                </Link>
                <a
                  href={REPOS.mac}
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
              <MenuBarPanel
                name="dispatch"
                shot="app-dispatch"
                eager
                alt="The Vapor menu hanging from the menu bar: a task typed into the prompt, project and agent pickers, one session under Needs you asking for a permission, three under Working, and four subscriptions with usage meters."
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. The whole app, screen by screen */}
      <section className="panel t-paper" id="tour">
        <div className="panel-inner">
          <div className="eyebrow-quiet">A tour</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">Everything the menu does.</h2>
            <p className="section-lead">
              These are screenshots of the app, made by the app's own views
              with sample data.
            </p>
          </div>

          <FeatureRow
            title="Send a task"
            figure={
              <PanelShot
                name="tasks"
                alt="The Vapor menu's Home tab. One session is under Needs you, asking for permission to run a migration. Three more are under Working, each with its project and model."
              />
            }
          >
            <p>
              Type a prompt. Choose a project, or leave it on Auto and Vapor
              works it out from the prompt. Choose Claude or Codex. Press{" "}
              <code>⌘↩</code>.
            </p>
            <ul>
              <li>
                Each task gets a pane in a Rex window for its project. Vapor
                caps panes per window, so you never end up with six slivers.
              </li>
              <li>
                A session that needs a permission, an answer or a sign-in is
                listed first, under Needs you, with what it is asking. The
                menu bar shows how many there are. Click one to jump to its
                pane.
              </li>
              <li>
                Paste or drop files and images to send them with the prompt.
                The field grows as you type; Return makes a new line.
              </li>
              <li>
                Start a prompt with <code>@api</code> to name the project
                inline. Hover a task and click the × when you are done with it.
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            flip
            title="Watch every subscription"
            figure={
              <PanelShot
                name="accounts"
                alt="Four accounts, one line each, with 5-hour and weekly usage meters. One Claude account is at its 5-hour limit and comes back in 44 minutes."
              />
            }
          >
            <p>
              One line per account: 5-hour and weekly usage, and the sessions
              running now. A red meter means that account is at its limit; the
              time beside it is when it comes back.
            </p>
            <p>
              Vapor reads these from Claude Code, Codex and Antigravity
              themselves, so the menu and the vendors agree.
            </p>
          </FeatureRow>

          <FeatureRow
            title="Add an account"
            figure={
              <PanelShot
                name="add-account"
                alt="The add-account form inside the menu: a choice of Claude or Codex, an optional nickname and a Sign In button."
              />
            }
          >
            <p>
              <strong>Sync local</strong> finds the accounts you are already
              signed in to. <strong>Add account</strong> makes a new, separate
              sign-in for a second or third Claude or Codex subscription and
              opens the vendor's own sign-in.
            </p>
            <p>
              Each account keeps its credentials where the vendor's CLI puts
              them. Vapor reads the account's email to label the row and does
              not copy or upload the rest.
            </p>
          </FeatureRow>

          <FeatureRow
            flip
            title="Claim a reset, pause an account"
            figure={
              <PanelShot
                name="account-menu"
                alt="An account's menu open in Vapor, with Connect Reset Browser, Pause Routing and Remove Account. Another account shows a Claim Reset button."
              />
            }
          >
            <p>
              When a Codex account has a reset banked, or a Claude account
              looks eligible for one, the row shows{" "}
              <strong>Claim Reset</strong>. Codex resets are also claimed on
              their own the moment that account hits its limit.
            </p>
            <ul>
              <li>
                <strong>Connect Reset Browser</strong> appears once the{" "}
                <Link
                  to="/docs/$slug"
                  params={{ slug: "reset-claiming" }}
                  className="sl-link"
                >
                  Claude reset helper
                </Link>{" "}
                is installed. It signs a Claude account in to claude.ai once,
                in a profile kept apart from your everyday browser, so Vapor
                can press Claude's reset button for you.
              </li>
              <li>
                <strong>Pause Routing</strong> keeps new work off an account
                without removing it.
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            title="See what happened"
            figure={
              <PanelShot
                name="activity"
                alt="The Activity tab listing a limit hit, a switch from one account to the next, an available reset and sessions starting and ending."
              />
            }
          >
            <p>
              Activity records limits, switches, resets and sessions as they
              happen. Notifications are off until you turn them on; when on,
              repeats are held back, so a burst of limits does not bury you.
            </p>
          </FeatureRow>

          <FeatureRow
            flip
            title="Keep an eye on the browser"
            figure={
              <PanelShot
                name="browser"
                alt="The Vapor Browser section of the menu showing three open tabs across the work and staging profiles."
              />
            }
          >
            <p>
              If{" "}
              <Link to="/browser" className="sl-link">
                Vapor Browser
              </Link>{" "}
              is running, the menu lists the tabs your agents have open and the
              profile each belongs to. Close any of them from here. Vapor
              Browser comes inside the app: <strong>Open VaporBrowser</strong>{" "}
              (<code>⌘⇧B</code>) starts it and brings its window forward.
            </p>
          </FeatureRow>

          <FeatureRow
            title="Settings, such as they are"
            figure={
              <PanelShot
                name="settings"
                alt="Vapor settings: a Local Daemon and Cloud Relay switch with a Sign in to vapor.town button, the daemon endpoint, Launch at Login, Notifications, Import Local Accounts, Copy Diagnostics, Check for Updates and Quit."
              />
            }
          >
            <p>
              Launch at login, notifications, update check, and a button that
              copies a diagnostics report when something looks wrong. With
              Vapor Pro, sign in to vapor.town here and a picker in the menu
              switches between your machines. The endpoint field points the
              menu at a Vapor service you tunnel to yourself.
            </p>
          </FeatureRow>
        </div>
      </section>

      {/* 3. Routing rules */}
      <section className="panel t-dark" id="routing">
        <div className="panel-inner">
          <div className="eyebrow-quiet">If you want rules</div>
          <div className="section-head">
            <h2 className="section-title">
              Decide where tasks go, in a file or a script.
            </h2>
            <p className="section-lead">
              You do not need any of this. When you want test runs on Codex and
              UI work in its own window, it is one file.
            </p>
          </div>
          <Tabs
            ariaLabel="Routing examples"
            items={[
              {
                id: "cli",
                label: "From a terminal",
                content: (
                  <TerminalFrame
                    title="The menu's Dispatch, as a command"
                    commands={[
                      'vapor dispatch --project api "fix the flaky sync test"',
                      "vapor tasks",
                    ]}
                  />
                ),
              },
              {
                id: "routing",
                label: "routing.toml",
                content: (
                  <TerminalFrame
                    title="~/.config/vapor/routing.toml"
                    prompt=""
                    commands={[
                      "max_panes_per_window = 2",
                      "[buckets]",
                      'network = ["WS", "backoff", "socket"]',
                      "[[rules]]",
                      'project = "api"',
                      'prompt_contains = ["test", "lint"]',
                      'set_provider = "codex"',
                      'set_window = "ci"',
                    ]}
                  />
                ),
              },
              {
                id: "plugin",
                label: "A routing plugin",
                content: (
                  <TerminalFrame
                    title="router.mjs: reads the task on stdin, prints a decision"
                    prompt=""
                    commands={[
                      "#!/usr/bin/env node",
                      'import { readFileSync } from "node:fs";',
                      'const { prompt } = JSON.parse(readFileSync(0, "utf8"));',
                      'const window_label = /ui/i.test(prompt) ? "ui" : "core";',
                      'console.log(JSON.stringify({ window_label, provider: "codex" }));',
                    ]}
                  />
                ),
              },
            ]}
          />
          <div className="cta-row" style={{ marginTop: 22 }}>
            <Link
              to="/docs/$slug"
              params={{ slug: "rex-task-dispatch" }}
              className="btn"
            >
              <span>Dispatch and routing guide</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: "plugins" }}
              className="btn"
            >
              <span>Plugins</span>
            </Link>
          </div>
        </div>
      </section>

      {/* 4. What you need + install */}
      <section className="panel t-light" id="install">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Install</div>
          <div className="section-head">
            <h2 className="section-title">What you need.</h2>
            <p className="section-lead">
              One command installs the app, the <code>vapor</code> command and
              the local service they share. Vapor Browser comes inside the
              app. The Claude reset helper is a separate, optional install.
            </p>
          </div>

          <div className="sl-cli-layout" style={{ alignItems: "center" }}>
            <div>
              <TerminalFrame
                title="Apple silicon, macOS 14+"
                commands={[INSTALL.mac, "open -a Vapor"]}
              />
              <div className="ps-copy" style={{ marginTop: 22 }}>
                <ul>
                  {NEEDS.map(([title, body]) => (
                    <li key={title}>
                      <strong>{title}.</strong> {body}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div>
              <PanelShot
                name="first-run"
                alt="Vapor before any account is added: Sync Local Logins and Add Account buttons, and a line for Vapor Browser showing its version and no open tabs."
              />
            </div>
          </div>

          <div className="cta-row" style={{ marginTop: 26 }}>
            <Link to="/download" className="btn btn-primary">
              <span>Download</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: "mac-app" }}
              className="btn"
            >
              <span>Mac app guide</span>
            </Link>
            <Link to="/pricing" className="btn">
              <span>Using several Macs</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
