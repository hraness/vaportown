import type { DocPage } from "@vaportown/contracts";
import { INSTALL } from "./product";
export { DOC_GROUPS, SITE_META } from "./doc-nav";

export const DOC_PAGES: readonly DocPage[] = [
  {
    slug: "getting-started",
    path: "/docs/getting-started",
    mdPath: "/docs/getting-started.md",
    navLabel: "Getting Started",
    group: "Overview",
    eyebrow: "01 // START HERE",
    title: "Getting Started with Vapor",
    description:
      "Install the Mac menu bar app or the CLI, let Vapor find the accounts you are signed in to, and start an agent that switches subscriptions at a limit.",
    sections: [
      {
        id: "what-vapor-does",
        heading: "What Vapor Does",
        paragraphs: [
          "Vapor is a free Mac menu bar app and command-line tool for people who run Claude Code, Codex or Antigravity on more than one subscription.",
        ],
        diagram: {
          title: "How Vapor Works",
          chart: "how-vapor-works",
        },
        bullets: [
          "It starts each agent on the account with the most room left.",
          "When a Claude Code or Codex account hits its 5-hour or weekly limit, the session carries on in the same terminal pane on another account.",
          "It uses free resets your accounts have earned: Codex automatically, Claude in one click.",
          "The menu bar app sends tasks to agents from anywhere with ⌘⇧V and shows what every subscription has left.",
          "Vapor Browser gives all your agents one browser to share, kept apart from your own.",
        ],
        callout:
          "Each account stays signed in through its vendor's own CLI, with credentials wherever that CLI keeps them. Vapor runs no proxy, stores no tokens and needs no account of its own.",
      },
      {
        id: "install",
        heading: "Install",
        paragraphs: [
          "On an Apple silicon Mac with macOS 14 or later, one command installs Vapor.app, the vapor command and the local service they share. On Linux, or if you only want the command line, install the CLI alone. Then start the local service: it is what measures usage, claims resets and runs plugins.",
        ],
        terminal: {
          title: "Pick one",
          commands: [
            "# Mac menu bar app + CLI (Apple silicon, macOS 14+)",
            INSTALL.mac,
            "# CLI only (Apple silicon Macs, Linux x86_64 and ARM64)",
            INSTALL.cli,
            "# From source (stable Rust)",
            INSTALL.cargo,
            "# Then start the local service. On a Mac:",
            "vapor daemon install",
            "# On Linux, run it under your service manager:",
            "vapord --state ~/.config/vapor/pool.json",
          ],
        },
        bullets: [
          "In the Mac app, the same step is the Start Daemon button the menu shows when the service is not running.",
          "Without the service, vapor claude still starts an agent and still switches at a limit, but it cannot see usage, so it cannot pick the account with the most room.",
          "A session started by Vapor answers the agent's own question about working in the folder you started it in, and retries a turn that died because the API was overloaded. Both stop once you type. Switch them off with --no-auto-approve and --no-auto-continue, or VAPOR_AUTO_APPROVE=0 and VAPOR_AUTO_CONTINUE=0.",
        ],
      },
      {
        id: "quickstart",
        heading: "First Five Minutes",
        paragraphs: [
          "Vapor looks for the accounts you are already signed in to: ~/.claude, ~/.codex, ~/.gemini/antigravity-cli, and anything in $CLAUDE_CONFIG_DIR, $CODEX_HOME or ~/.config/vapor/profiles/claude and profiles/codex.",
        ],
        codeBlocks: [
          {
            title: "quickstart.sh",
            lang: "bash",
            code: `# 1. Find your existing sign-ins
vapor pool import
vapor pool ls          # the accounts it found
vapor                  # full-screen view with usage; q quits

# 2. Start an agent. Use this wherever you would type claude or codex.
vapor claude
vapor codex
vapor agy

# 3. See every account, its usage and its sessions, full screen
vapor

# 4. With Rex installed: send a task into its own pane
vapor dispatch --project api "fix the flaky sync test"
vapor tasks

# 5. Check that everything is healthy
vapor doctor`,
          },
        ],
      },
      {
        id: "second-account",
        heading: "Add a Second Subscription",
        paragraphs: [
          "Vapor earns its keep once you have two accounts for the same agent. In the menu bar app choose Add account, pick Claude or Codex, and sign in. From the command line, make a separate sign-in folder and register it.",
        ],
        codeBlocks: [
          {
            title: "add-account.sh",
            lang: "bash",
            code: `# Sign in to a second Claude account in its own folder
CLAUDE_CONFIG_DIR=~/.config/vapor/profiles/claude/work claude   # then /login

# Tell Vapor about it
vapor pool add --id claude:work --provider claude --label work \\
  --config-dir ~/.config/vapor/profiles/claude/work
vapor pool ls`,
          },
        ],
      },
      {
        id: "what-needs-what",
        heading: "What Needs What",
        paragraphs: [
          "Vapor is several pieces. Use one or all of them.",
        ],
        table: {
          headers: ["Piece", "What it is", "Needs"],
          rows: [
            ["vapor (CLI)", "vapor claude, vapor codex, vapor agy, account commands, full-screen view", "macOS or Linux. Any terminal."],
            ["Vapor.app", "Menu bar app: send tasks, watch subscriptions and tasks", "Apple silicon Mac, macOS 14+. Sending tasks needs Rex."],
            ["vapor dispatch", "Send a task into a pane from the command line", "Rex"],
            ["Vapor Browser", "A shared browser for agents", "Apple silicon Mac, macOS 14+. Inside Vapor.app, or installed on its own."],
            ["Claude reset helper", "Presses Claude's reset button for you", "Apple silicon Mac, macOS 14+. A separate install."],
            ["Cloud Relay (Vapor Pro)", "See and reach several machines", "A Vapor account, $10 a month"],
          ],
        },
      },
    ],
  },
  {
    slug: "mac-app",
    path: "/docs/mac-app",
    mdPath: "/docs/mac-app.md",
    navLabel: "Mac Menu Bar App",
    group: "Overview",
    eyebrow: "02 // VAPOR.APP",
    title: "The Mac Menu Bar App",
    description:
      "Send tasks with ⌘⇧V, watch 5-hour and weekly usage for every subscription, add accounts, claim resets and see which agent needs you.",
    sections: [
      {
        id: "install-app",
        heading: "Install and Open",
        paragraphs: [
          "Vapor.app runs on Apple silicon Macs with macOS 14 or later. It is signed and notarized and updates itself. The installer puts it in your Applications folder and adds the vapor command.",
        ],
        terminal: {
          title: "Apple silicon, macOS 14+",
          commands: [INSTALL.mac, "open -a Vapor"],
        },
        bullets: [
          "Press ⌘⇧V from any app to open or close the menu.",
          "On first launch the menu says the local service is offline. Press Start Daemon once; it then starts at login.",
          "Choose Sync Local Logins to bring in the accounts you already use.",
          "The app is dark. There is no light theme yet.",
        ],
      },
      {
        id: "send-a-task",
        heading: "Send a Task",
        paragraphs: [
          "Type a prompt in the field at the top. Choose a project or leave it on Auto, choose Claude or Codex, and press ⌘↩. Vapor picks the account with the most room, opens a pane in Rex and starts the agent with your prompt.",
        ],
        bullets: [
          "Auto works out the project from the prompt. Start the prompt with @name to say it yourself.",
          "Sending tasks needs Rex and the local Vapor service. Without Rex the task fails with a message saying so; the rest of the menu still works.",
          "Sessions are grouped by state. Needs you means the agent is waiting on a permission, an answer or a sign-in, or stopped at a limit or an error, and the row says which. The menu bar shows how many are waiting; this needs Vapor CLI 0.4.0 or later. Click a session to bring its pane forward.",
          "Paste or drop files, folders and images into the prompt, or use the paperclip. They are sent to the agent as file paths. Return makes a new line; ⌘↩ sends.",
          "Sessions you start yourself with vapor claude are listed too.",
          "Hover a task and click the × to dismiss it from the list.",
        ],
      },
      {
        id: "accounts",
        heading: "Accounts and Usage",
        paragraphs: [
          "Each account has a line with its 5-hour and weekly usage and how many sessions it is running. Vapor asks Claude Code, Codex and Antigravity for these numbers directly.",
        ],
        table: {
          headers: ["You see", "It means"],
          rows: [
            ["Green dot", "Ready for work"],
            ["Amber dot and a time", "At its limit; back at that time"],
            ["N active", "Sessions running on the account now"],
            ["Claim Reset", "A free reset is waiting; click to use it"],
            ["⋯ menu", "Connect Reset Browser (Claude), Pause Routing, Remove Account"],
          ],
        },
      },
      {
        id: "add-account",
        heading: "Add an Account",
        paragraphs: [
          "Choose Add account, pick Claude or Codex, give it a nickname if you like and press Sign In. Vapor makes a separate folder for the account and opens the vendor's own sign-in. Sync local re-reads the sign-ins already on this Mac.",
        ],
        callout:
          "Antigravity is picked up by Sync local. Adding a second Antigravity account is not supported yet.",
      },
      {
        id: "activity-and-notifications",
        heading: "Activity and Notifications",
        paragraphs: [
          "The Activity tab lists limits, switches between accounts, resets and sessions starting and ending. Notifications are off by default. Turn them on in Settings to hear when an account hits a limit, a session moves to another account or a reset becomes available. Repeats are held back so a burst of limits does not flood you.",
        ],
      },
      {
        id: "settings",
        heading: "Settings and Diagnostics",
        paragraphs: [
          "Settings holds Launch at Login, Notifications, Import Local Accounts, Check for Updates and Copy Diagnostics. The endpoint field points the menu at a Vapor service other than the one on this Mac.",
        ],
        bullets: [
          "Copy Diagnostics puts a report on the clipboard for a bug report.",
          "vapor doctor checks the service, Rex, Vapor Browser and your sign-ins from a terminal.",
          "The app logs to ~/Library/Logs/vapor-mac.jsonl.",
        ],
      },
    ],
  },
  {
    slug: "vapor-browser",
    path: "/docs/vapor-browser",
    mdPath: "/docs/vapor-browser.md",
    navLabel: "Vapor Browser",
    group: "Overview",
    eyebrow: "03 // VAPOR BROWSER",
    title: "Vapor Browser",
    description:
      "A browser your agents share: sign in once per site, reuse it from any agent on any subscription, and take over the window when a site needs a human.",
    sections: [
      {
        id: "why",
        heading: "Why a Separate Browser",
        paragraphs: [
          "Agents need to read dashboards, check deployments and test what they built. The usual way is to point them at Chrome: your own profile, where they can reach everything you are signed in to, or a fresh profile per agent, where you sign in again for each one.",
          "Vapor Browser keeps sign-ins in named profiles that any number of agents can use at once. Nothing from your own browser is in it.",
        ],
        diagram: {
          title: "Vapor Browser",
          chart: "vapor-browser",
        },
      },
      {
        id: "install-browser",
        heading: "Install",
        paragraphs: [
          "Vapor Browser runs on Apple silicon Macs with macOS 14 or later. It does not need the rest of Vapor. If you have Vapor.app you already have it: the browser comes inside the app, and Open VaporBrowser in the menu starts it. The command below is for using it on its own.",
        ],
        terminal: {
          title: "Apple silicon, macOS 14+",
          commands: [
            INSTALL.browser,
            "vapor-browser service install   # keep it running in the background",
            "vapor-browser health",
          ],
        },
      },
      {
        id: "sign-in",
        heading: "Sign In to a Site",
        paragraphs: [
          "A profile is a name you choose, such as work or staging. Sign in to a site once per profile. The window has a footer that says which profile and site you are in.",
        ],
        codeBlocks: [
          {
            title: "sign-in.sh",
            lang: "bash",
            code: `vapor-browser login work https://console.example.com
# A window opens. Sign in, then press Return to agent.

vapor-browser profiles   # the profiles that exist and their open tabs`,
          },
        ],
      },
      {
        id: "connect-agents",
        heading: "Connect an Agent",
        paragraphs: [
          "Terminal agents such as Claude Code and Codex use the commands directly; vapor-browser skill prints instructions to give them. Editors and other tools connect over MCP.",
        ],
        table: {
          headers: ["Agent", "Setup"],
          rows: [
            ["Claude Code", "vapor-browser mcp-config --agent claude"],
            ["Codex CLI", "vapor-browser mcp-config --agent codex"],
            ["Antigravity", "vapor-browser mcp-config --agent antigravity"],
            ["OpenCode", "vapor-browser mcp-config --agent opencode"],
            ["Cursor, Windsurf, Zed, Goose", "vapor-browser mcp-config --agent cursor (or windsurf, zed, goose)"],
            ["Anything else", "vapor-browser mcp-config --agent generic --url http://127.0.0.1:7846"],
          ],
        },
      },
      {
        id: "commands",
        heading: "What an Agent Can Do",
        paragraphs: [
          "The commands that act on a page (tabs, open, navigate, snapshot, click, type, press, wait, back, reload, logs, eval, screenshot, close, show) are also MCP tools. A snapshot lists the things on a page that can be clicked or typed into, each with a short reference such as @e7, and a number called the epoch. The epoch goes up whenever the page changes, and a click must name the epoch it was planned against, so an agent cannot click a button that has moved.",
        ],
        codeBlocks: [
          {
            title: "agent.sh",
            lang: "bash",
            code: `vapor-browser open https://console.example.com --profile work
vapor-browser snapshot tab_1
vapor-browser click tab_1 @e7 --epoch 1
vapor-browser type tab_1 @e3 "atlas-api" --epoch 2 --submit
vapor-browser wait tab_1 --text "Deployed"
vapor-browser screenshot tab_1 --out deploy.png
vapor-browser logs tab_1          # console, failed requests, dialogs
vapor-browser close tab_1`,
          },
        ],
      },
      {
        id: "handoff",
        heading: "Handing the Window to a Person",
        paragraphs: [
          "When a site asks for a password, a code or a CAPTCHA, the agent shows the window with a message and waits. You do that step and press Return to agent, or Cancel. The agent receives done or cancelled, with the page's address and title. The page stays open after you return control.",
        ],
        codeBlocks: [
          {
            title: "handoff.sh",
            lang: "bash",
            code: `vapor-browser show tab_1 --wait --message "Enter the code from your authenticator"
# → { "status": "done", "tabId": "tab_1", "url": "…", "title": "…" }`,
          },
        ],
      },
      {
        id: "who-can-call",
        heading: "Who Can Control It",
        paragraphs: [
          "Controlling the browser means acting as you on the sites in its profiles, so the control port is strict.",
        ],
        bullets: [
          "It listens on this Mac only (127.0.0.1:7846) unless you say otherwise.",
          "Requests from web pages are refused. A page open in Safari or Chrome cannot drive it. This needs Vapor Browser 0.4.3 or later, which is inside Vapor.app from 0.9.1. A browser that was already running before an update keeps the old version until you run vapor-browser service install or log out and back in.",
          "Requests addressed to any other host name are refused.",
          "To reach it from another machine, forward the port over SSH or Rex, or listen on a private address with --auth-token-file. It refuses to listen beyond this Mac without a token unless you pass --allow-unauthenticated, which you should not.",
          "Programs running on this Mac can use it, like any local developer tool. Add a token to require one from them too.",
        ],
      },
      {
        id: "limits",
        heading: "Limits",
        paragraphs: [
          "Vapor Browser uses WebKit, the engine in Safari. Sites that only work in Chrome will not work, there are no extensions, and there are no DevTools performance traces. Google restricts sign-in inside embedded web views, so a Google sign-in may be refused. Keeping agents in their own browser limits what a hostile page can reach; it does not stop a page from trying to mislead an agent.",
        ],
        bullets: [
          "At most 16 tabs are open at once by default; the least recently used closes first.",
          "Idle tabs close after 30 minutes. Change both with vapor-browser serve --max-tabs and --idle-ttl.",
          "Use --ephemeral for a tab that keeps nothing.",
        ],
      },
    ],
  },
  {
    slug: "in-place-rotation",
    path: "/docs/in-place-rotation",
    mdPath: "/docs/in-place-rotation.md",
    navLabel: "Switching at a Limit",
    group: "Architecture",
    eyebrow: "04 // AT A LIMIT",
    title: "What Happens at a 5-Hour or Weekly Limit",
    description:
      "How Vapor notices a limit, picks the next subscription, and continues the session in the same terminal pane, and what does not carry over.",
    sections: [
      {
        id: "sequence",
        heading: "The Sequence",
        paragraphs: [
          "When you start an agent with vapor claude or vapor codex, Vapor runs it inside a thin wrapper and watches what it prints.",
        ],
        diagram: {
          title: "The CLI, the local service and your agents",
          chart: "vapor",
        },
        markdown: `1. **Limit seen.** Claude Code or Codex prints that the 5-hour or weekly limit is reached.
2. **Reset tried.** If the account is a Codex account with a free reset banked, Vapor uses it. The session continues on the same account and nothing else happens.
3. **Next account chosen.** Vapor asks its local service for the account with the most room, skipping accounts that are paused, at their own limit, or pinned to another machine.
4. **Handoff written.** Vapor saves a handoff file with the last 20 turns of the conversation, and a copy of the full transcript, under ~/.local/state/vapor/handoffs.
5. **New session started.** A fresh agent session starts on the new account, in the same pane. Its first message tells it to read the handoff file and carry on.`,
      },
      {
        id: "what-carries-over",
        heading: "What Carries Over and What Does Not",
        paragraphs: [
          "The new session is a new conversation that has read the old one. It is not the vendor's own resume.",
        ],
        table: {
          headers: ["Carries over", "Does not"],
          rows: [
            ["The pane, the window layout, the working directory", "A reply that was being written when the limit hit"],
            ["The last 20 turns, in a handoff file the new session reads", "Text you had typed but not sent"],
            ["A copy of the full transcript on disk", "The vendor's session ID and its internal state"],
            ["Sign-ins in Vapor Browser", "Tool permissions granted for that session only"],
          ],
        },
      },
      {
        id: "other-provider",
        heading: "Moving Between Claude and Codex",
        paragraphs: [
          "If every Claude account is at its limit, the session continues on another agent you have signed in, usually Codex, and the other way round. The same applies at the start: vapor claude with every Claude account spent starts the best account you have left. The handoff is plain text, so any agent can read it.",
        ],
      },
      {
        id: "what-does-not-switch",
        heading: "What Does Not Switch",
        paragraphs: [
          "Antigravity does not report a limit that Vapor can see, so vapor agy chooses an account at the start and stays on it. If no other account has room, the session stays where it is and the agent's own limit message stands.",
        ],
        callout:
          "Vapor does not raise or get around anyone's limits. It moves work between subscriptions you pay for.",
      },
      {
        id: "watching",
        heading: "Seeing It Happen",
        paragraphs: [
          "The menu bar app's Activity tab records each limit and switch. Plugins can run on the same events.",
        ],
        terminal: {
          title: "From a terminal",
          commands: ["vapor pool ls", "vapor pool status", "vapor plugin ls"],
        },
      },
    ],
  },
  {
    slug: "reset-claiming",
    path: "/docs/reset-claiming",
    mdPath: "/docs/reset-claiming.md",
    navLabel: "Reset Claiming",
    group: "Architecture",
    eyebrow: "05 // RESETS",
    title: "Claiming Earned Resets",
    description:
      "Claude and Codex sometimes grant a free reset of your usage limit. Vapor uses Codex resets automatically and Claude resets in one click.",
    sections: [
      {
        id: "what-a-reset-is",
        heading: "What a Reset Is",
        paragraphs: [
          "Both vendors occasionally give eligible accounts a free reset of their usage limit. Codex banks it until you redeem it. Claude shows a Reset for free button in its web settings; that button is not available inside Claude Code.",
        ],
      },
      {
        id: "codex",
        heading: "Codex: Automatic",
        paragraphs: [
          "When a Codex account hits its limit during a session and has a reset banked, Vapor redeems it and the session continues on the same account. This needs nothing beyond Vapor and its local service. You can also redeem one whenever you like. OpenAI grants these resets at its discretion; an account may not have one.",
        ],
        terminal: {
          title: "On demand",
          commands: ["vapor pool claim-reset codex:team"],
        },
      },
      {
        id: "claude",
        heading: "Claude: One Click",
        paragraphs: [
          "Claude's reset has to be pressed on claude.ai. A small Mac helper does that for you. It keeps a separate claude.ai sign-in per account, apart from your own browser, checks that the signed-in address matches the account, and presses only a button that reads exactly Reset for free.",
          "Vapor cannot see whether Claude is offering a reset. It shows Claim Reset on a Claude account whose weekly usage is at 98% or more with over a day left before it resets on its own. Claiming then opens claude.ai, and if no reset is on offer the helper says so and clicks nothing.",
        ],
        diagram: {
          title: "Claude reset claim",
          chart: "claude-reset",
        },
        codeBlocks: [
          {
            title: "claude-reset.sh",
            lang: "bash",
            code: `# Install the helper (Apple silicon, macOS 14+)
curl -fsSL https://raw.githubusercontent.com/vaportown/vapor-plugin-claude-reset/main/scripts/install.sh | sh

# Let the local service pick up the new plugin
vapor daemon restart

# Sign each Claude account in to claude.ai once
vapor-plugin-claude-reset login claude:work

# Claim when a reset is offered
vapor pool claim-reset claude:work`,
          },
        ],
        bullets: [
          "In the menu bar app, Connect Reset Browser does the sign-in step and Claim Reset does the claim.",
          "If the helper is signed out, sees a different address, or does not find the offer, it does nothing and says why.",
          "Claude resets are claimed when you ask. They are not claimed in the background.",
        ],
      },
      {
        id: "your-call",
        heading: "Your Call",
        paragraphs: [
          "The Claude helper operates claude.ai on your behalf. Anthropic's consumer terms restrict automated access to its services, so read them and decide whether this suits your account. That is why the helper is a separate install you can leave out.",
        ],
      },
    ],
  },
  {
    slug: "rex-task-dispatch",
    path: "/docs/rex-task-dispatch",
    mdPath: "/docs/rex-task-dispatch.md",
    navLabel: "Sending Tasks",
    group: "Architecture",
    eyebrow: "06 // TASKS",
    title: "Sending Tasks into Rex",
    description:
      "How a task from the menu bar app or vapor dispatch becomes an agent in its own Rex pane, and how to change where tasks go.",
    sections: [
      {
        id: "rex-relationship",
        heading: "Vapor and Rex",
        paragraphs: [
          "Rex is a terminal that keeps sessions alive and can be driven by other programs. Vapor uses it to open a pane for each task. This is the only part of Vapor that needs Rex: vapor claude, vapor codex, vapor agy and the account commands work in any terminal.",
        ],
        terminal: {
          title: "Is Rex reachable?",
          commands: ["vapor rex status", "vapor doctor"],
        },
      },
      {
        id: "deterministic-routing",
        heading: "Where a Task Goes",
        paragraphs: [
          "Every task is placed the same way, so the same prompt always lands in the same kind of place.",
        ],
        bullets: [
          "Project: the one you named with --project or --cwd, then an @name at the start of the prompt, then a match against projects Vapor knows and open Rex sessions, then a project called scratch.",
          "Window: tasks about tests, builds, releases and lint go to a window called ci; interface work to ui; sign-in and account work to auth; everything else to main.",
          "Pane: each window holds two panes by default. A third task for that window opens a new one (ci-2, ci-3).",
          "State: launching, working, waiting, idle, then exited or failed. vapor tasks and the menu bar app show it.",
        ],
        codeBlocks: [
          {
            title: "dispatch.sh",
            lang: "bash",
            code: `vapor dispatch --project api "tighten the retry tests"
vapor dispatch "@api audit the websocket backoff"
vapor dispatch --provider codex --cwd ~/src/web "polish the settings page"
vapor tasks`,
          },
        ],
      },
      {
        id: "programmable-routing",
        heading: "Routing Rules and Capability Hooks",
        paragraphs: [
          "Put routing.toml in ~/.config/vapor (routing.json works too). Rules match on project, cwd_prefix, prompt_contains and provider. Every matcher in a rule must match; prompt_contains matches any listed word. The first matching rule wins. Your own buckets are checked before the built-in ones. The file is read for each task, so saving it changes the next one.",
          "A rule can set the project, working directory, window and pane names, the agent and the pane cap. A rule can override the agent you asked for, so check your rules if a task lands somewhere unexpected. A file that does not parse is ignored and the defaults apply.",
        ],
        codeBlocks: [
          {
            title: "~/.config/vapor/routing.toml",
            lang: "toml",
            code: `max_panes_per_window = 2
default_provider = "claude"

[buckets]
release = ["release", "deploy"]

[[rules]]
project = "my-app"
prompt_contains = ["migration"]
set_window = "database"
set_provider = "codex"
max_panes_per_window = 1`,
          },
          {
            title: "See the rules and hooks in effect",
            lang: "bash",
            code: "curl -fsS http://127.0.0.1:7845/v1/routing",
          },
        ],
        bullets: [
          "For decisions in code, install a plugin with the route_dispatch capability. It receives one JSON request on stdin, including the prompt and the plan the rules produced, and prints a JSON object with window_label, pane_label or provider.",
          "route_dispatch has 1.5 seconds; select_account has 1 second. A plugin that fails, is slow or prints something invalid is ignored and the defaults apply.",
          "A select_account plugin returns an account_id. The account must still be ready and have room.",
          "Plugins are programs you install and trust. A routing plugin sees the prompt.",
        ],
      },
    ],
  },
  {
    slug: "pool-and-rex",
    path: "/docs/pool-and-rex",
    mdPath: "/docs/pool-and-rex.md",
    navLabel: "Accounts & the Local Service",
    group: "Operations",
    eyebrow: "07 // ACCOUNTS",
    title: "Accounts and the Local Service",
    description:
      "How Vapor tracks accounts and usage with vapord, the account commands, and how to share one list of accounts between two machines.",
    sections: [
      {
        id: "pool-topology",
        heading: "The Local Service",
        paragraphs: [
          "vapord is a small program that runs in the background on your machine. It keeps the list of accounts, asks each agent how much of its limits are used, and decides which account a new session gets. The CLI and the menu bar app both talk to it at 127.0.0.1:7845.",
        ],
        terminal: {
          title: "Manage it",
          commands: [
            "vapor daemon install    # macOS: start it now and at login",
            "vapor daemon status",
            "vapor daemon restart",
            "vapor doctor --json",
          ],
        },
        bullets: [
          "vapor daemon manages a macOS LaunchAgent. On Linux, run vapord --state ~/.config/vapor/pool.json under systemd or your own service manager.",
          "If the service is not running, the CLI reads the account list from a file instead. Agents still start and still switch at a limit, but usage is not measured, resets are not claimed, and plugins and tasks are off.",
        ],
      },
      {
        id: "account-commands",
        heading: "Account Commands",
        paragraphs: [
          "An account ID is the agent and a name, such as claude:work or codex:team.",
        ],
        table: {
          headers: ["Command", "Does"],
          rows: [
            ["vapor pool import", "Find the sign-ins on this machine"],
            ["vapor pool add --id … --provider … --label … --config-dir …", "Register another sign-in folder"],
            ["vapor pool ls", "List accounts, their state and their sign-in folders"],
            ["vapor", "Full-screen view with 5-hour and weekly usage and reset times"],
            ["vapor pool status", "Counts of accounts and sessions"],
            ["vapor pool hold <id> --reason …", "Keep Vapor off an account"],
            ["vapor pool unhold <id>", "Let it back on"],
            ["vapor pool rm <id>", "Remove an account from Vapor"],
            ["vapor pool claim-reset <id>", "Use a free reset"],
          ],
        },
      },
      {
        id: "probing-and-resets",
        heading: "Where the Numbers Come From",
        paragraphs: [
          "Vapor asks each agent's own tooling for usage, so the bars match what the vendor shows you.",
        ],
        table: {
          headers: ["Agent", "Source", "What Vapor learns"],
          rows: [
            ["Claude Code", "Claude Code's /usage", "5-hour and weekly usage and reset times"],
            ["Codex", "Codex's app server", "Usage, reset times and banked resets"],
            ["Antigravity", "agy usage --json", "Usage, for choosing an account at the start"],
          ],
        },
      },
      {
        id: "two-machines",
        heading: "Two Machines, One List",
        paragraphs: [
          "To have a laptop and a desktop draw on one list of accounts, point the CLI on one at the service on the other through an SSH tunnel. Each machine still needs its own sign-in for each account: Vapor shares the list and the counts, never credentials. Use --host when adding an account to keep it to one machine.",
        ],
        terminal: {
          title: "On the second machine",
          commands: [
            "ssh -N -L 17845:127.0.0.1:7845 user@first-machine",
            "export VAPOR_DAEMON_URL=http://127.0.0.1:17845",
            "vapor pool status",
          ],
        },
        callout:
          "On 127.0.0.1 the service trusts programs on this machine. It will not listen on any other address without a token (vapord --auth-token, or VAPOR_AUTH_TOKEN on both ends). The connection is plain HTTP, so a tunnel is the simpler and safer choice.",
      },
      {
        id: "osc-7501",
        heading: "Status in Your Terminal",
        paragraphs: [
          "Vapor tells the terminal what the agent is doing using the OSC 7501 status sequence, which Rex shows as a badge: working, idle, blocked, done or error.",
        ],
      },
    ],
  },
  {
    slug: "plugins",
    path: "/docs/plugins",
    mdPath: "/docs/plugins.md",
    navLabel: "Plugins",
    group: "Operations",
    eyebrow: "08 // PLUGINS",
    title: "Plugins",
    description:
      "Run your own program when an account hits a limit or a session moves, choose accounts in code, or claim resets for another provider.",
    sections: [
      {
        id: "manifest-format",
        heading: "A Plugin Is a Folder with a Manifest",
        paragraphs: [
          "Vapor reads ~/.config/vapor/plugins/<name>/plugin.toml (or plugin.json). The manifest names a command. When one of the listed events happens, Vapor runs the command and writes the event as JSON to its stdin. Any language works.",
        ],
        codeBlocks: [
          {
            title: "~/.config/vapor/plugins/notify/plugin.toml",
            lang: "toml",
            code: `name = "notify"
mode = "hook"
events = ["limit_hit", "handoff_committed"]
command = ["/usr/local/bin/notify-slack"]`,
          },
          {
            title: "What the command receives on stdin",
            lang: "json",
            code: `{
  "type": "handoff_committed",
  "session_id": "sess-7f3a",
  "swap_epoch": 4,
  "from_account": "claude:personal",
  "to_account": "claude:work",
  "to_provider": "claude",
  "committed_at_secs": 1796408490
}`,
          },
        ],
      },
      {
        id: "events-and-cli",
        heading: "Events",
        paragraphs: [
          "List the plugins Vapor found and send one a test event before you rely on it.",
        ],
        table: {
          headers: ["Event", "When"],
          rows: [
            ["session_started", "An agent starts on an account"],
            ["session_ended", "An agent exits"],
            ["limit_hit", "An account reaches its limit"],
            ["handoff_committed", "A session has moved to another account"],
            ["reset_eligible", "An account has a free reset waiting"],
          ],
        },
        terminal: {
          title: "Inspect and test",
          commands: ["vapor plugin ls", "vapor plugin test notify"],
        },
        bullets: [
          "Plugins are read when the local service starts. After adding or changing one, run vapor daemon restart.",
          "A plugin has 60 seconds to answer unless its manifest sets timeout_secs. Use events = [\"*\"] to receive every event.",
        ],
      },
      {
        id: "capabilities",
        heading: "Capabilities",
        paragraphs: [
          "A plugin can also answer a question instead of only being told what happened. It declares a capability in its manifest, reads a request on stdin and prints a JSON answer.",
        ],
        table: {
          headers: ["Capability", "Asked when", "Answers with"],
          rows: [
            ["select_account", "A session needs an account", "account_id, from the accounts that are ready"],
            ["route_dispatch", "A task is being placed in Rex", "window_label, pane_label, provider"],
            ["claim_reset:<provider>", "A reset should be claimed", "submitted, not_offered, not_claimed or unavailable"],
          ],
        },
        callout:
          "A plugin that is slow, fails or prints something invalid is ignored and Vapor carries on with its defaults. The Claude reset helper is a public example of claim_reset.",
      },
    ],
  },
  {
    slug: "cloud-relay",
    path: "/docs/cloud-relay",
    mdPath: "/docs/cloud-relay.md",
    navLabel: "Several Machines (Pro)",
    group: "Operations",
    eyebrow: "09 // VAPOR PRO",
    title: "Several Machines with Cloud Relay",
    description:
      "Vapor Pro links your machines through vapor.town so you can see accounts and tasks on all of them and send work to a chosen one. $10 a month.",
    sections: [
      {
        id: "what-it-is",
        heading: "What Cloud Relay Does",
        paragraphs: [
          "Everything on one machine is free. Cloud Relay is for when you have several: each one connects out to vapor.town, and you can list tasks and accounts on all of them and send a task to the machine that has the project.",
        ],
        bullets: [
          "Each machine connects outward. You open no ports and need no VPN.",
          "Sign-ins for Claude Code, Codex and Antigravity stay on each machine.",
          "Limits are still counted per machine. Cloud Relay does not make two machines share one account's sessions.",
        ],
      },
      {
        id: "link",
        heading: "Link a Machine",
        paragraphs: [
          "Start Vapor Pro at vapor.town/pricing, then link each machine. Approve the code shown at vapor.town/device.",
        ],
        codeBlocks: [
          {
            title: "link.sh",
            lang: "bash",
            code: `vapor login
vapor cloud status

# macOS: turn the relay on in the background service
vapor daemon install
vapor daemon restart

# Linux: run the service with the relay under your service manager
vapord --relay --state ~/.config/vapor/pool.json`,
          },
          {
            title: "Use it from any linked machine",
            lang: "bash",
            code: "VAPOR_DAEMON_URL=https://vapor.town/api/relay vapor tasks",
          },
        ],
      },
      {
        id: "what-is-sent",
        heading: "What Leaves Your Machine",
        paragraphs: [
          "To show tasks and accounts elsewhere, the relay carries task prompts, project names and folders, account labels and usage numbers through vapor.town. It does not carry terminal output or any agent sign-in. If your prompts must not leave the machine, do not link it.",
        ],
        terminal: {
          title: "Unlink",
          commands: ["vapor logout", "vapor daemon restart"],
        },
      },
    ],
  },
  {
    slug: "faq",
    path: "/docs/faq",
    mdPath: "/docs/faq.md",
    navLabel: "Questions",
    group: "Operations",
    eyebrow: "10 // QUESTIONS",
    title: "Common Questions",
    description:
      "Is it free, is it allowed, where do my sign-ins go, what works without Rex, and how Vapor compares with other tools.",
    sections: [
      {
        id: "cost",
        heading: "Is Vapor Free?",
        paragraphs: [
          "Yes, on one machine: the Mac app, the CLI, Vapor Browser, the Claude reset helper, plugins, switching at a limit and Codex reset claiming. No account, no telemetry. Vapor Pro is $10 a month and adds Cloud Relay for several machines.",
          "The source is public under FSL-1.1-MIT: you can read it, change it and run it, but not sell a competing product from it. Each release becomes plain MIT two years after it ships.",
        ],
      },
      {
        id: "allowed",
        heading: "Is Using Several Subscriptions Allowed?",
        paragraphs: [
          "Anthropic documents giving each account its own configuration folder with CLAUDE_CONFIG_DIR, which is what Vapor does; Codex keeps its state under CODEX_HOME, which Vapor sets the same way. Vapor signs in through the vendors' own unmodified CLIs, runs no proxy and stores no credentials. It does not raise a limit: each subscription still has its own.",
          "We have not found a published rule about switching between your own paid accounts, but that is not a promise: the vendors' terms can change and are enforced at their discretion, and some tools avoid automatic switching for that reason. Read the terms for your plan. Vapor is not affiliated with or endorsed by Anthropic, OpenAI or Google.",
        ],
      },
      {
        id: "credentials",
        heading: "Where Do My Sign-Ins Go?",
        paragraphs: [
          "Nowhere. Each agent keeps its own credentials where it always has: on a Mac, Claude Code uses the Keychain, one entry per configuration folder; Codex uses a file in its folder or the system keyring. Vapor tells the agent which configuration folder to use (~/.claude, ~/.codex, ~/.gemini/antigravity-cli, or one under ~/.config/vapor/profiles for accounts you add). It reads the account email from that folder to label the account, and does not copy, store or send the credentials.",
        ],
      },
      {
        id: "without-rex",
        heading: "What Works Without Rex?",
        paragraphs: [
          "Everything except sending tasks into panes. vapor claude, vapor codex and vapor agy, switching at a limit, Codex reset claiming, the account commands, the full-screen view, Vapor Browser and the menu bar app's usage display all work in any terminal. vapor dispatch and the menu's Dispatch need Rex.",
        ],
      },
      {
        id: "platforms",
        heading: "What Does It Run On?",
        paragraphs: [
          "The CLI runs on Apple silicon Macs and on Linux (x86_64 and ARM64). The menu bar app, Vapor Browser and the Claude reset helper need an Apple silicon Mac with macOS 14 or later. There is no Windows version and no Intel Mac build.",
        ],
      },
      {
        id: "compare",
        heading: "How Is It Different from Other Tools?",
        paragraphs: [
          "Several tools switch Claude accounts, and several run agents side by side. Vapor covers Claude Code, Codex and Antigravity, continues in the same pane, leaves sign-ins where the vendors' CLIs keep them and claims Codex resets without being asked. It is not an editor: it has no git worktrees or diff review. The comparison page at vapor.town/compare goes tool by tool.",
        ],
      },
    ],
  },
];

export function getDocBySlug(slug: string): DocPage | undefined {
  return DOC_PAGES.find((doc) => doc.slug === slug);
}

export function getAdjacentDocs(slug: string): {
  readonly prev: DocPage | null;
  readonly next: DocPage | null;
} {
  const index = DOC_PAGES.findIndex((doc) => doc.slug === slug);
  if (index === -1) {
    return { prev: null, next: null };
  }
  return {
    prev: index > 0 ? (DOC_PAGES[index - 1] ?? null) : null,
    next: index < DOC_PAGES.length - 1 ? (DOC_PAGES[index + 1] ?? null) : null,
  };
}
