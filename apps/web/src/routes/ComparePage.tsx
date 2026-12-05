import { Link } from "@tanstack/react-router";
import { NerdGlyph } from "@vaportown/ui";

interface Row {
  readonly name: string;
  readonly href: string;
  readonly cells: readonly string[];
}

const LIMIT_COLUMNS = [
  "Agents",
  "At a limit",
  "Where your sign-ins live",
  "Claims resets",
  "Better than Vapor at",
] as const;

const LIMIT_ROWS: readonly Row[] = [
  {
    name: "Vapor",
    href: "/",
    cells: [
      "Claude Code, Codex, Antigravity",
      "Continues in the same pane on another account (Claude Code and Codex)",
      "Wherever each vendor's CLI keeps them",
      "Codex automatically; Claude with a helper and one click",
      "",
    ],
  },
  {
    name: "claude-swap",
    href: "https://github.com/realiti4/claude-swap",
    cells: [
      "Claude Code",
      "Switches when you run its auto mode",
      "It rewrites the one Claude credential slot; its session mode keeps accounts apart",
      "No",
      "Windows; a running session picks up the new account without restarting",
    ],
  },
  {
    name: "cux",
    href: "https://github.com/inulute/cux",
    cells: [
      "Claude Code",
      "Swaps credentials and relaunches with resume",
      "It swaps the stored credentials (the Keychain on a Mac)",
      "No",
      "Native resume of the same conversation",
    ],
  },
  {
    name: "AgentsRoom",
    href: "https://agentsroom.dev/features/account-auto-switch",
    cells: [
      "Claude, Codex, Grok",
      "Hands off once you write a rule for it",
      "Per-account folders, as Vapor does",
      "No",
      "Windows, Linux desktop and mobile apps",
    ],
  },
  {
    name: "Auto",
    href: "https://auto.sh/subscriptions",
    cells: [
      "Plans from several vendors",
      "Uses another plan for the next request",
      "Requests go through its servers",
      "No",
      "Picking a model per turn inside one session",
    ],
  },
  {
    name: "CodexBar",
    href: "https://github.com/steipete/CodexBar",
    cells: [
      "Many providers",
      "Shows the limit; switching accounts is a menu action you take",
      "Reads local data",
      "No",
      "How many providers it can show",
    ],
  },
  {
    name: "Conductor",
    href: "https://www.conductor.build",
    cells: [
      "Claude Code, Codex and others",
      "Can wait and resume on the same account, if you turn that on",
      "Local; its cloud workspaces take an uploaded token",
      "No",
      "Git worktrees, diff review, cloud workspaces",
    ],
  },
];

const TASK_COLUMNS = [
  "Agents",
  "Terminal",
  "Knows about limits",
  "Better than Vapor at",
] as const;

const TASK_ROWS: readonly Row[] = [
  {
    name: "Vapor",
    href: "/dispatch",
    cells: [
      "Claude Code, Codex, Antigravity",
      "Rex for tasks from the menu; any terminal for the CLI",
      "Yes: picks the account with the most room and switches at a limit",
      "",
    ],
  },
  {
    name: "Claude Code agent view (research preview)",
    href: "https://code.claude.com/docs/en/agent-view",
    cells: [
      "Claude Code",
      "Any",
      "Each session draws on the one signed-in subscription",
      "It is built in; worktree isolation",
    ],
  },
  {
    name: "Codex app",
    href: "https://developers.openai.com/codex/app",
    cells: [
      "Codex",
      "Its own app",
      "Can use a banked reset automatically, if you turn that on",
      "Worktrees, scheduled tasks, in-app browser",
    ],
  },
  {
    name: "T3 Code",
    href: "https://github.com/pingdotgg/t3code",
    cells: [
      "Claude Code, Codex and more",
      "Its own app",
      "Shows pooled limits and can redeem a banked reset; switching accounts is manual",
      "Every desktop and phone, remote access, diff review",
    ],
  },
  {
    name: "Paseo",
    href: "https://github.com/getpaseo/paseo",
    cells: [
      "Several",
      "Its own app and CLI",
      "Shows usage; does not switch",
      "Phone app with an encrypted relay, built-in browser",
    ],
  },
  {
    name: "cmux",
    href: "https://github.com/manaflow-ai/cmux",
    cells: [
      "Any terminal agent",
      "Its own terminal",
      "No",
      "Notifications, built-in browser, an iOS app in beta",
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
          <div className="eyebrow-quiet">Compare · checked 5 December 2026</div>
          <div className="section-head">
            <h1 className="section-title">
              Vapor next to the tools you might use instead.
            </h1>
            <p className="section-lead">
              Plenty of tools switch accounts, and plenty run agents side by
              side. This page says what each does and where it beats Vapor,
              from each project's own pages and changelogs.
            </p>
          </div>
          <div className="cols-3">
            <article className="col-card">
              <h3>What Vapor puts together</h3>
              <p>
                Three agents, the same pane at a limit, sign-ins left where the
                vendors' CLIs keep them, and Codex resets claimed without
                asking. Each tool below does part of this.
              </p>
            </article>
            <article className="col-card">
              <h3>What Vapor is not</h3>
              <p>
                It is not an editor or a review tool. It has no git worktrees
                and no diff view. If you want those, Conductor and T3 Code are
                built for them.
              </p>
            </article>
            <article className="col-card">
              <h3>What it costs</h3>
              <p>
                Free on one machine, with the source public. $10 a month for
                several. No account is needed until then.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="panel t-paper" id="limits">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Several subscriptions</div>
          <div className="section-head">
            <h2 className="section-title">When a subscription hits its limit.</h2>
            <p className="section-lead">
              The real difference between these tools is where your sign-ins
              end up, not whether switching is automatic.
            </p>
          </div>
          <CompareTable columns={LIMIT_COLUMNS} rows={LIMIT_ROWS} />
          <p className="ps-note">
            Vapor does not raise or get around anyone's limits. It moves work
            between subscriptions you pay for, each signed in through the
            vendor's own CLI.
          </p>
        </div>
      </section>

      <section className="panel t-light" id="tasks">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Running several agents</div>
          <div className="section-head">
            <h2 className="section-title">Sending tasks and keeping track.</h2>
            <p className="section-lead">
              The vendors' own tools are good and stop at their own agent.
              Independent ones span vendors and mostly leave limits to you.
            </p>
          </div>
          <CompareTable columns={TASK_COLUMNS} rows={TASK_ROWS} />
        </div>
      </section>

      <section className="panel t-dark" id="browsers">
        <div className="panel-inner">
          <div className="eyebrow-quiet">Browsers for agents</div>
          <div className="section-head" style={{ marginBottom: 22 }}>
            <h2 className="section-title">
              Vapor Browser against Chrome profiles, extensions and debugging
              ports.
            </h2>
            <p className="section-lead">
              That comparison, with its sources and its limits, has its own
              page.
            </p>
          </div>
          <div className="cta-row">
            <Link to="/browser" hash="compare" className="btn btn-primary">
              <span>Vapor Browser compared</span>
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
