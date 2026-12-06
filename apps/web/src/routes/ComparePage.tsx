import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "@vaportown/ui";

interface Row {
  readonly name: string;
  readonly href: string;
  readonly cells: readonly string[];
}

const LIMIT_COLUMNS = [
  "Agents",
  "At a quota limit",
  "Credential storage",
  "Claims resets",
  "Where it beats Vapor",
] as const;

const LIMIT_ROWS: readonly Row[] = [
  {
    name: "Vapor",
    href: "/",
    cells: [
      "Claude Code, Codex, and Antigravity",
      "Continues in the same terminal pane on the next ready account (Claude Code and Codex)",
      "Leaves credentials inside each vendor CLI's native directory or Keychain entry",
      "Codex automatically; Claude in one click with optional helper",
      "Baseline",
    ],
  },
  {
    name: "claude-swap",
    href: "https://github.com/realiti4/claude-swap",
    cells: [
      "Claude Code",
      "Switches accounts when running in its auto mode",
      "Rewrites the default Claude credential slot; session mode isolates folders",
      "No",
      "Windows support; swaps credentials under a running process without restarting",
    ],
  },
  {
    name: "cux",
    href: "https://github.com/inulute/cux",
    cells: [
      "Claude Code",
      "Swaps stored credentials and relaunches with native resume",
      "Overwrites the active credential entry (macOS Keychain)",
      "No",
      "Resumes the exact Claude session ID in place",
    ],
  },
  {
    name: "AgentsRoom",
    href: "https://agentsroom.dev/features/account-auto-switch",
    cells: [
      "Claude, Codex, and Grok",
      "Hands off after you configure an explicit switch rule",
      "Isolated per-account directories",
      "No",
      "Windows, Linux desktop, and Android apps",
    ],
  },
  {
    name: "Auto",
    href: "https://auto.sh/subscriptions",
    cells: [
      "Subscriptions across multiple model vendors",
      "Routes the next API turn to another connected plan",
      "Proxies requests and credentials through hosted servers",
      "No",
      "Per-turn model routing inside a single conversation",
    ],
  },
  {
    name: "CodexBar",
    href: "https://github.com/steipete/CodexBar",
    cells: [
      "Claude, Codex, Cursor, Gemini, and API keys",
      "Displays quota meters; switching accounts is manual",
      "Reads local CLI state",
      "No",
      "Wider provider coverage for menu bar usage meters",
    ],
  },
  {
    name: "Conductor",
    href: "https://www.conductor.build",
    cells: [
      "Claude Code, Codex, and others",
      "Optional wait-and-resume on the same account when the timer resets",
      "Local CLI state; hosted cloud workspaces accept an uploaded token",
      "No",
      "Managed git worktrees, pull-request diff review, and cloud sandboxes",
    ],
  },
];

const TASK_COLUMNS = [
  "Agents",
  "Interface & terminal",
  "Quota & multi-host support",
  "Where it beats Vapor",
] as const;

const TASK_ROWS: readonly Row[] = [
  {
    name: "Vapor",
    href: "/app",
    cells: [
      "Claude Code, Codex, and Antigravity",
      "Menu bar + ⌘O Mac window (Rex panes), iOS companion, or any terminal via CLI",
      "Selects your least-used account, rotates in place, claims resets, and links hosts via Cloud Relay",
      "Baseline",
    ],
  },
  {
    name: "Claude Code agent view (preview)",
    href: "https://code.claude.com/docs/en/agent-view",
    cells: [
      "Claude Code",
      "Any terminal",
      "Uses a single signed-in subscription per session",
      "Built directly into Claude Code with native worktree isolation",
    ],
  },
  {
    name: "Codex app",
    href: "https://developers.openai.com/codex/app",
    cells: [
      "Codex",
      "Dedicated macOS app",
      "Optional automatic redemption of banked Codex resets; single active login",
      "Managed git worktrees, scheduled background runs, and built-in Chromium view",
    ],
  },
  {
    name: "T3 Code",
    href: "https://github.com/pingdotgg/t3code",
    cells: [
      "Claude Code, Codex, and others",
      "Dedicated desktop and mobile app",
      "Displays pooled usage and redeems banked resets; account switching is manual",
      "Windows and Linux desktop UI, built-in diff review",
    ],
  },
  {
    name: "Paseo",
    href: "https://github.com/getpaseo/paseo",
    cells: [
      "Claude Code, Codex, and OpenCode",
      "Dedicated desktop app, mobile app, and CLI",
      "Displays usage meters; does not switch accounts at a limit",
      "End-to-end encrypted relay streaming full terminal transcripts",
    ],
  },
  {
    name: "cmux",
    href: "https://github.com/manaflow-ai/cmux",
    cells: [
      "Any terminal agent",
      "Dedicated Ghostty-based macOS terminal",
      "No subscription pool or quota rotation",
      "Vertical tab sidebar and embedded split-pane web inspector",
    ],
  },
];

function CompareTable({
  columns,
  rows,
}: {
  readonly columns: readonly string[];
  readonly rows: readonly Row[];
}) {
  return (
    <div className="doc-table-wrap">
      <table className="doc-table cmp-table">
        <thead>
          <tr>
            <th />
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td>
                {row.href.startsWith("/") ? (
                  <strong>{row.name}</strong>
                ) : (
                  <a
                    href={row.href}
                    target="_blank"
                    rel="noreferrer"
                    className="sl-link"
                  >
                    <strong>{row.name}</strong>
                  </a>
                )}
              </td>
              {row.cells.map((cell, index) => (
                <td key={columns[index]} data-label={columns[index]}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ComparePage() {
  return (
    <>
      <section className="panel t-dark">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Stack comparison</div>
          <div className="section-head">
            <h1 className="section-title">
              Where Vapor fits in your coding agent stack
            </h1>
            <p className="section-lead">
              See how Vapor compares with account switchers, multi-agent
              workspaces like Conductor, terminals like Rex, and Chrome MCP
              setups.
            </p>
          </div>
          <div className="cols-3">
            <article className="col-card">
              <h3>Where Vapor fits</h3>
              <p>
                Routes Claude Code, Codex, and Antigravity by remaining
                headroom, rotates in the same pane at quota limits, claims Codex
                resets, and leaves tokens in vendor CLIs.
              </p>
            </article>
            <article className="col-card">
              <h3>Scope boundaries</h3>
              <p>
                Vapor is not an editor or diff viewer. It leaves git worktrees
                and pull-request review to workspaces like Conductor and T3
                Code.
              </p>
            </article>
            <article className="col-card">
              <h3>Pricing</h3>
              <p>
                Local CLI, Vapor.app, and Vapor Browser are free under
                FSL-1.1-MIT with no account. Vapor Pro ($10/mo) adds Cloud
                Relay, iOS, and cross-device workspace sync.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="panel t-paper" id="limits">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Subscription pools</div>
          <div className="section-head">
            <h2 className="section-title">
              Compare credential storage and quota rotation
            </h2>
            <p className="section-lead">
              Account switchers differ primarily in how they store credentials:
              overwriting a single keychain slot, proxying requests through
              hosted servers, or isolating per-account CLI configuration
              folders.
            </p>
          </div>
          <CompareTable columns={LIMIT_COLUMNS} rows={LIMIT_ROWS} />
          <p className="ps-note">
            Vapor never bypasses or inflates vendor rate limits. It routes work
            across paid subscriptions you own, each authenticated through its
            vendor&apos;s unmodified CLI.
          </p>
        </div>
      </section>

      <section className="panel t-light" id="tasks">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Multi-agent dispatch</div>
          <div className="section-head">
            <h2 className="section-title">
              Dispatch tasks across agents and devices
            </h2>
            <p className="section-lead">
              First-party apps integrate tightly with a single vendor.
              Multi-vendor workspaces add worktrees and diff views while leaving
              multi-account quota rotation manual.
            </p>
          </div>
          <CompareTable columns={TASK_COLUMNS} rows={TASK_ROWS} />
        </div>
      </section>

      <section className="panel t-dark" id="browsers">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Agent browsers</div>
          <div className="section-head" style={{ marginBottom: 22 }}>
            <h2 className="section-title">
              Compare Vapor Browser with Chrome agent setups
            </h2>
            <p className="section-lead">
              See how shared WebKit profiles compare with attaching agents to
              your personal Chrome session, opening Chrome remote-debugging
              ports, or managing per-agent Chromium directories.
            </p>
          </div>
          <div className="cta-row">
            <Link to="/browser" hash="compare" className="btn btn-primary">
              <span>Compare Vapor Browser</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </Link>
            <Link to="/download" className="btn">
              <span>Download Vapor</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
