import { Link } from "@tanstack/react-router";
import { NerdGlyph, Tabs } from "@vaportown/ui";
import { CodeBlock } from "../components/CodeBlock";
import { AppDevicesHero, FeatureRow, PanelShot, PhoneShot } from "../components/ProductShot";
import { TerminalFrame } from "../components/TerminalFrame";
import { INSTALL, REPOS } from "../data/product";

const NEEDS = [
  [
    "Apple silicon Mac with macOS 14 or later",
    "Developer ID signed, Apple notarized, and updated via Sparkle 2.",
  ],
  [
    "Local vapord service",
    "Click Start Daemon once on first launch, or run vapor daemon install so it starts automatically at login.",
  ],
  [
    "Claude Code, Codex, or Antigravity",
    "Sign in to at least one agent through its vendor CLI.",
  ],
  [
    "Rex for pane dispatch",
    "Vapor opens and tiles panes in Rex when dispatching tasks. Subscription meters, reset claiming, and the CLI work in any terminal.",
  ],
] as const;

const ROUTING_TOML_SAMPLE = [
  "max_panes_per_window = 4",
  "[buckets]",
  'network = ["WS", "backoff", "socket"]',
  "[[rules]]",
  'project = "api"',
  'prompt_contains = ["test", "lint"]',
  'set_provider = "codex"',
  'set_window = "ci"',
].join("\n");

const ROUTING_PLUGIN_SAMPLE = [
  "#!/usr/bin/env node",
  'import { readFileSync } from "node:fs";',
  'const { prompt } = JSON.parse(readFileSync(0, "utf8"));',
  'const window_label = /ui/i.test(prompt) ? "ui" : "core";',
  'console.log(JSON.stringify({ window_label, provider: "codex" }));',
].join("\n");

export function AppPage() {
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
              <div className="eyebrow-quiet">macOS and iOS apps</div>
              <h1 className="hero-claim">
                Dispatch and triage coding agents in one keystroke
              </h1>
              <p className="hero-sub">
                Press <code>⌘⇧V</code> to dispatch from the menu bar or{" "}
                <code>⌘O</code> to triage every session in one window. Vapor
                picks the subscription with the most headroom, tiles a Rex pane,
                and syncs to iPhone over Cloud Relay.
              </p>
              <div className="cta-row">
                <Link to="/download" className="btn btn-primary">
                  <span>Download for macOS</span>
                  <NerdGlyph name="arrowRight" size="sm" />
                </Link>
                <Link to="/harness" className="btn">
                  <span>Explore the CLI</span>
                </Link>
                <a
                  href="#ios"
                  className="sl-link"
                  style={{ alignSelf: "center", marginLeft: 6 }}
                >
                  See iOS companion ↓
                </a>
                <a
                  href={REPOS.mac}
                  target="_blank"
                  rel="noreferrer"
                  className="sl-link"
                  style={{ alignSelf: "center", marginLeft: 6 }}
                >
                  GitHub ↗
                </a>
              </div>
              <p className="ps-note" style={{ marginTop: 10 }}>
                macOS 14+, Apple silicon · Free locally under FSL-1.1-MIT
              </p>
            </div>

            <div className="hero-term-col">
              <AppDevicesHero shot="app-dispatch" />
            </div>
          </div>
        </div>
      </section>

      {/* 2. The whole app, screen by screen */}
      <section className="panel t-paper" id="tour">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Vapor for Mac</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">
              Dispatch from the menu bar or full desktop window
            </h2>
            <p className="section-lead">
              Use <code>⌘⇧V</code> from any app to dispatch a task without
              leaving your active app, or press <code>⌘O</code> (or Option-click
              the menu bar icon) to open the full desktop window.
            </p>
          </div>

          <div className="cols-3" style={{ marginBottom: 28 }}>
            <article className="col-card">
              <h3>Open Vapor (⌘O)</h3>
              <p>
                Opens a full macOS window with a Dock badge counting blocked
                sessions across every repository and terminal.
              </p>
            </article>
            <article className="col-card">
              <h3>Keyboard-first triage</h3>
              <p>
                Navigate sessions with <code>↑</code>/<code>↓</code> or{" "}
                <code>J</code>/<code>K</code>, filter with <code>⌘K</code>,
                rename inline with <code>⌘R</code>, and compose with{" "}
                <code>⌘N</code>.
              </p>
            </article>
            <article className="col-card">
              <h3>2×2 Rex pane tiling</h3>
              <p>
                When dispatching tasks, Vapor places up to four panes per Rex
                window, reuses exited panes, and opens an overflow window on the
                fifth task.
              </p>
            </article>
          </div>

          <FeatureRow
            title="Dispatch a task in ⌘↩"
            figure={
              <PanelShot
                name="tasks"
                alt="The Vapor menu's Home tab. One session is under Needs you, asking for permission to run a migration. Three more are under Working, each with its project and model."
              />
            }
          >
            <p>
              Type a prompt, pick a project (or leave it on Auto so Vapor infers
              the repository from your prompt), choose Claude Code or Codex, and
              press <code>⌘↩</code>.
            </p>
            <ul>
              <li>
                Tasks route to deterministic Rex windows by topic (<code>ci</code>,{" "}
                <code>ui</code>, <code>auth</code>, or <code>main</code>), up to
                four panes per window in a 2×2 grid.
              </li>
              <li>
                Sessions waiting on a permission, an answer, or a sign-in appear
                first under <strong>Needs you</strong> and increment the menu
                bar and Dock counts. Click any row to focus its Rex pane.
              </li>
              <li>
                Paste or drop files and images to pass their paths into the
                prompt. Return inserts a newline; <code>⌘↩</code> dispatches.
              </li>
              <li>
                Prefix a prompt with <code>@api</code> to target a project
                inline, rename tasks with <code>⌘R</code>, or click × to dismiss
                finished runs.
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            flip
            title="Track every subscription meter"
            figure={
              <PanelShot
                name="accounts"
                alt="Four accounts, one line each, with 5-hour and weekly usage meters. One Claude account is at its 5-hour limit and resets in 44 minutes."
              />
            }
          >
            <p>
              Each row displays 5-hour and weekly usage alongside active session
              counts. Usage percentages turn red at 90%, and depleted accounts
              show an amber dot with the remaining reset countdown.
            </p>
            <p>
              Vapor queries Claude Code, Codex, and Antigravity directly, so the
              numbers match each vendor&apos;s own usage view.
            </p>
          </FeatureRow>

          <FeatureRow
            title="Add subscriptions without mixing tokens"
            figure={
              <PanelShot
                name="add-account"
                alt="The add-account form inside the menu: a choice of Claude or Codex, an optional nickname, and a Sign In button."
              />
            }
          >
            <p>
              <strong>Sync local</strong> imports accounts already signed in on
              your Mac. <strong>Add account</strong> creates an isolated
              configuration directory for an additional Claude or Codex
              subscription and launches the vendor&apos;s native sign-in flow.
            </p>
            <p>
              Credentials stay inside each CLI&apos;s own directory or macOS
              Keychain entry. Vapor reads only the account email to label the
              row.
            </p>
          </FeatureRow>

          <FeatureRow
            flip
            title="Claim resets and pause routing"
            figure={
              <PanelShot
                name="account-menu"
                alt="An account's menu open in Vapor, with Connect Reset Browser, Pause Routing, and Remove Account. Another account shows a Claim Reset button."
              />
            }
          >
            <p>
              When a Codex account has a banked reset or a Claude account meets
              reset eligibility criteria, the row shows{" "}
              <strong>Claim Reset</strong>. Banked Codex resets also redeem
              automatically the moment an active session hits a limit.
            </p>
            <ul>
              <li>
                <strong>Connect Reset Browser</strong> appears when the{" "}
                <Link
                  to="/docs/$slug"
                  params={{ slug: "reset-claiming" }}
                  className="sl-link"
                >
                  Claude reset helper
                </Link>{" "}
                is installed. Sign in to claude.ai once per account in an
                isolated WebKit profile so Vapor can click Claude&apos;s{" "}
                <strong>Reset for free</strong> button on request.
              </li>
              <li>
                <strong>Pause Routing</strong> holds an account out of automatic
                rotation without deleting its configuration.
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            title="Audit limits, switches, and resets"
            figure={
              <PanelShot
                name="activity"
                alt="The Activity tab listing a limit hit, a switch from one account to the next, an available reset, and sessions starting and ending."
              />
            }
          >
            <p>
              Activity logs quota hits, in-place handoffs, reset redemptions,
              and session completions in chronological order. Optional macOS
              notifications deduplicate bursts so rapid switches do not flood
              your screen.
            </p>
          </FeatureRow>

          <FeatureRow
            flip
            title="Inspect and close Vapor Browser tabs"
            figure={
              <PanelShot
                name="browser"
                alt="The Vapor Browser section of the menu showing three open tabs across the work and staging profiles."
              />
            }
          >
            <p>
              When{" "}
              <Link to="/browser" className="sl-link">
                Vapor Browser
              </Link>{" "}
              is running, the menu lists open agent tabs grouped by profile so
              you can focus or close any tab immediately. Vapor Browser ships
              inside Vapor.app: choose <strong>Open VaporBrowser</strong> (
              <code>⌘⇧B</code>) to launch it.
            </p>
          </FeatureRow>

          <FeatureRow
            title="Settings and diagnostics"
            figure={
              <PanelShot
                name="settings"
                alt="Vapor settings: a Local Daemon and Cloud Relay switch with a Sign in to vapor.town button, the daemon endpoint, Launch at Login, Notifications, Import Local Accounts, Copy Diagnostics, Check for Updates, and Quit."
              />
            }
          >
            <p>
              Configure launch at login, notifications, and Sparkle updates, or
              copy a redacted diagnostics bundle in one click. Sign in to{" "}
              <code>vapor.town</code> here with Vapor Pro to switch between
              paired Macs and Linux hosts, or point the daemon URL at an SSH
              tunnel.
            </p>
          </FeatureRow>
        </div>
      </section>

      {/* 2b. Vapor for iOS */}
      <section className="panel t-light" id="ios">
        <div className="panel-inner">
          <div className="eyebrow-quiet">iOS companion app</div>
          <div className="section-head" style={{ marginBottom: 10 }}>
            <h2 className="section-title">
              Monitor pools and unblock sessions from iPhone
            </h2>
            <p className="section-lead">
              Pair your iPhone with an 8-character code at{" "}
              <code>vapor.town/device</code>. Vapor for iOS reaches your Macs
              through Vapor Pro&apos;s outbound Cloud Relay, keeping model
              credentials on your workstations with zero open ports.
            </p>
          </div>

          <FeatureRow
            title="Blocked sessions first, across every Mac"
            figure={
              <PhoneShot
                name="tasks"
                alt="Vapor for iOS Tasks tab filtered to Mac Studio, listing a Blocked session waiting for input above a Working session, with a + button to dispatch a new task."
              />
            }
          >
            <p>
              Filter between <strong>All Macs</strong>, your desktop, and your
              laptop in one tap. Sessions waiting on a permission or an answer
              appear at the top under <strong>Blocked</strong>, backed by push
              notifications when a run finishes, hits a limit, or needs input.
            </p>
            <ul>
              <li>
                Tap <strong>+</strong> to dispatch a new prompt to any paired
                Mac and repository while away from your desk.
              </li>
              <li>
                Approve devices with an 8-character code and revoke access
                immediately from{" "}
                <Link to="/account" className="sl-link">
                  Account
                </Link>
                .
              </li>
            </ul>
          </FeatureRow>

          <FeatureRow
            flip
            title="Live 5-hour and weekly pools away from your desk"
            figure={
              <PhoneShot
                name="pool"
                alt="Vapor for iOS Pool tab showing the Work account Ready with 2 active sessions, 5-hour usage at 34%, and 7-day usage at 58%."
              />
            }
          >
            <p>
              Check remaining 5-hour and 7-day capacity per subscription, active
              session counts per Mac, and reset countdowns. Pull to refresh to
              trigger an immediate usage probe on the host.
            </p>
            <p>
              Claude Code, Codex, and Antigravity credentials never leave your
              Macs; Cloud Relay carries only task prompts, project names,
              account labels, and usage readings.
            </p>
          </FeatureRow>
        </div>
      </section>

      {/* 3. Routing rules & UI plugins */}
      <section className="panel t-dark" id="routing">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Programmable routing</div>
          <div className="section-head">
            <h2 className="section-title">
              Route tasks by project or keyword
            </h2>
            <p className="section-lead">
              Optional rules send test suites to Codex, cap panes per window, or
              place UI work in its own Rex tab.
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
                    title="Dispatch from any shell"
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
                  <CodeBlock
                    title="~/.config/vapor/routing.toml"
                    lang="toml"
                    code={ROUTING_TOML_SAMPLE}
                  />
                ),
              },
              {
                id: "plugin",
                label: "A routing plugin",
                content: (
                  <CodeBlock
                    title="router.mjs"
                    lang="js"
                    code={ROUTING_PLUGIN_SAMPLE}
                  />
                ),
              },
            ]}
          />
          <div className="cta-row" style={{ marginTop: 22 }}>
            <Link
              to="/docs/$slug"
              params={{ slug: "rex-task-dispatch" }}
              className="btn btn-primary"
            >
              <span>Read dispatch guide</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: "plugins" }}
              className="btn"
            >
              <span>Read plugin guide</span>
            </Link>
            <Link
              to="/forum"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
            >
              Preview Vapor Forum →
            </Link>
          </div>
          <p className="ps-note">
            <Link to="/forum" className="sl-link">
              Vapor Forum
            </Link>{" "}
            (design preview) extends this plugin architecture to native UI pages
            and managed SQLite-to-D1 sync across Mac and iOS.
          </p>
        </div>
      </section>

      {/* 4. What you need + install */}
      <section className="panel t-light" id="install">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Requirements and install</div>
          <div className="section-head">
            <h2 className="section-title">Install Vapor for Mac in one command</h2>
            <p className="section-lead">
              One installer sets up Vapor.app (with Vapor Browser bundled
              inside), the <code>vapor</code> CLI, and the local{" "}
              <code>vapord</code> service. The Claude reset helper is an
              optional standalone install.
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
                alt="Vapor before any account is added: Sync Local Logins and Add Account buttons, and Vapor Browser shown as stopped with a button to start it."
              />
            </div>
          </div>

          <div className="cta-row" style={{ marginTop: 26 }}>
            <Link to="/download" className="btn btn-primary">
              <span>Download Vapor</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: "mac-app" }}
              className="btn"
            >
              <span>Read Mac app guide</span>
            </Link>
            <Link
              to="/pricing"
              className="sl-link"
              style={{ alignSelf: "center", marginLeft: 6 }}
            >
              See Vapor Pro pricing →
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
