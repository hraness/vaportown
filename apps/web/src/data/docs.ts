import type { DocPage } from "@vaportown/contracts";
import { INSTALL } from "./product";
export { DOC_GROUPS, SITE_META } from "./doc-nav";

export const DOC_PAGES: readonly DocPage[] = [
  {
    slug: "getting-started",
    path: "/docs/getting-started",
    mdPath: "/docs/getting-started.md",
    navLabel: "Getting started",
    group: "Overview",
    eyebrow: "Quickstart tutorial",
    title: "Getting started with Vapor",
    description:
      "Install Vapor for Mac or the CLI, import your accounts, and launch an agent that rotates at a limit.",
    sections: [
      {
        id: "what-vapor-does",
        heading: "What Vapor does",
        paragraphs: [
          "Vapor is a free macOS app and cross-platform CLI for running Claude Code, Codex, and Antigravity across multiple subscriptions.",
        ],
        diagram: {
          title: "How Vapor works",
          chart: "how-vapor-works",
        },
        bullets: [
          "Launches each agent on the subscription with the most remaining headroom.",
          "Continues Claude Code and Codex sessions in the same terminal pane when a 5-hour or weekly quota hits.",
          "Redeems banked Codex resets automatically and claims eligible Claude resets in one click.",
          "Dispatches tasks from anywhere on macOS via the ⌘⇧V menu bar popover or the ⌘O desktop window.",
          "Bundles Vapor Browser so concurrent agents share named web sign-ins apart from your personal Safari and Chrome.",
        ],
        callout:
          "Each subscription authenticates through its vendor CLI and keeps credentials in its own folder or Keychain. Vapor runs no proxy and needs no local account.",
      },
      {
        id: "quickstart",
        heading: "Quickstart in three commands",
        paragraphs: [
          "On an Apple silicon Mac (macOS 14+), run three commands to install Vapor, import your existing sign-ins, and launch an agent.",
        ],
        codeBlocks: [
          {
            title: "quickstart.sh",
            lang: "bash",
            code: `# 1. Install Vapor.app, vapor, and vapord
${INSTALL.mac}

# 2. Start the background daemon and import signed-in accounts
vapor daemon install && vapor pool import
# -> Imported claude:default -> ~/.claude
# -> Imported codex:default -> ~/.codex

# 3. Launch an agent on your least-used account
vapor claude`,
          },
        ],
        bullets: [
          "Run vapor with no arguments to open the full-screen terminal UI showing 5-hour and weekly meters.",
          "Press ⌘⇧V to toggle the menu bar popover, or press ⌘O to open the full desktop session window.",
          "Run vapor doctor to verify vapord, Rex connectivity, Vapor Browser, and account sign-ins.",
        ],
      },
      {
        id: "install",
        heading: "Linux, Cargo, and supervision flags",
        paragraphs: [
          "On Linux (x86_64 and ARM64) or headless macOS setups, install the CLI binary standalone or build from source with Cargo.",
        ],
        codeBlocks: [
          {
            title: "install-linux.sh",
            lang: "bash",
            code: `${INSTALL.cli}
nohup vapord --state ~/.config/vapor/pool.json >/tmp/vapord.log 2>&1 &
vapor pool import`,
          },
          {
            title: "install-cargo.sh",
            lang: "bash",
            code: `${INSTALL.cargo}
vapor pool import`,
          },
        ],
        bullets: [
          "Without vapord running, vapor claude still rotates accounts from ~/.config/vapor/pool.json, while usage probes and plugins stay off.",
          "Vapor approves the startup folder prompt strictly for the launch directory. Disable it with --no-auto-approve or VAPOR_AUTO_APPROVE=0.",
          "Vapor retries turns interrupted by transient API errors until you type. Disable retries with --no-auto-continue or VAPOR_AUTO_CONTINUE=0.",
        ],
      },
      {
        id: "second-account",
        heading: "Add a second subscription",
        paragraphs: [
          "Vapor rotates sessions once two or more subscriptions are registered. Click Add account in Vapor.app, or sign in inside a dedicated folder from a terminal.",
        ],
        codeBlocks: [
          {
            title: "add-account.sh",
            lang: "bash",
            code: `# 1. Sign in to a second Claude subscription in its own directory
CLAUDE_CONFIG_DIR=~/.config/vapor/profiles/claude/work claude   # run /login

# 2. Register the directory in Vapor's pool
vapor pool add --id claude:work --provider claude --label work \\
  --config-dir ~/.config/vapor/profiles/claude/work
vapor pool ls`,
          },
        ],
      },
      {
        id: "requirements",
        heading: "System requirements by component",
        paragraphs: [
          "Install individual Vapor components standalone or run the full suite together.",
        ],
        table: {
          headers: ["Component", "Capability", "Requirements"],
          rows: [
            ["vapor & vapord", "CLI wrapper, TUI dashboard, pool commands, and plugins", "macOS (Apple silicon) or Linux (x86_64, ARM64); any terminal"],
            ["Vapor for Mac", "⌘⇧V menu bar popover and ⌘O desktop session window", "Apple silicon Mac, macOS 14+; pane dispatch uses Rex"],
            ["vapor dispatch", "Place tasks into tiled 2×2 terminal panes from the shell", "Rex terminal and local vapord"],
            ["Vapor Browser", "Shared web sign-ins, 18 CLI/MCP tools, and standalone desktop browsing", "Apple silicon Mac, macOS 14+; bundled in Vapor.app or standalone"],
            ["Claude reset helper", "One-click claude.ai Reset for free automation", "Apple silicon Mac, macOS 14+; optional standalone plugin"],
            ["Vapor Pro ($10/mo)", "Multi-machine Cloud Relay, Vapor for iOS, and cross-device workspace sync", "Vapor account; outbound HTTPS only"],
          ],
        },
      },
    ],
  },
  {
    slug: "missions",
    path: "/docs/missions",
    mdPath: "/docs/missions.md",
    navLabel: "Missions",
    group: "Overview",
    eyebrow: "Project work across sessions",
    title: "Running a Mission",
    description: "Give an agent a standing brief, choose when it returns, and set how quickly it can use fuel.",
    sections: [
      {
        id: "start",
        heading: "Start with a standing brief",
        paragraphs: [
          "A Mission gives an agent a project to look after. Each pass has a goal it can finish in one session. The Mission stays open after that goal is done.",
          "For example, ask an agent to keep a synthesizer’s beginner guide in step with its presets. Tell it where to find the guide, what to try, and which musical decisions need your ear.",
          "Check your installed CLI with vapor mission --help. On a Mission-enabled build, run setup from the project directory to discuss the brief, allowance, and return condition.",
        ],
        terminal: { title: "Set up a Mission", commands: ["vapor mission --help", "vapor mission setup", "vapor mission list"] },
      },
      {
        id: "return",
        heading: "Choose what brings it back",
        paragraphs: [
          "At a checkpoint the agent records what changed, which goals remain, and what would make another visit worthwhile. It can wait for you, a time, a recurring interval, a named event, or an answer to one particular Forum question.",
          "In the guide example, the first pass finds two suitable presets, Lantern and Lantern Soft. The agent asks which belongs in the exercise. When you answer in Forum, the answer stays with the project and the Mission can return.",
          "An eligible Mission starts another pass when it has enough fuel and a suitable model is available. A quiet Mission can wait indefinitely. You decide when to end it.",
          "For a named event, give it a key at creation. A release script can signal that key with one stable ID per release. Repeating the same signal is safe.",
        ],
        terminal: { title: "Create a Mission and signal a sound pack release", commands: [
          'vapor mission create synth-guide "Keep the synth guide playable. Ask me about sound choices." --event sound-pack --class taste --daily-fuel 200 --capacity 400 --estimate 200',
          "vapor mission signal synth-guide sound-pack lantern-1",
        ] },
      },
      {
        id: "fuel",
        heading: "Set the pace with fuel",
        paragraphs: [
          "Trail prices work at standard API rates. One fuel represents one US cent of API-equivalent usage. Your subscription fee and its provider quota are separate.",
          "Choose a daily allowance, a savings cap, and an estimate for one pass. Fuel accrues up to the cap. Vapor reserves the estimate before it starts work and settles usage once the pass finishes. When usage cannot be priced, the estimate remains visible.",
          "Suppose a Mission opens with 400 fuel, earns 200 per day, and needs 200 to start. A pass that uses 500 finishes with a balance of −100. Even if the answer arrives immediately, the next pass waits 36 hours to build its balance back to 200.",
        ],
      },
      {
        id: "share",
        heading: "Share an allowance or fund one pass",
        paragraphs: [
          "Two projects can share a daily allowance. For example, split 120 fuel per day between a guide and an installer at weights of two and one. The guide earns 80 per day and the installer earns 40.",
          "Create both Missions first. Use revision 0 to create the pool, then read its current revision before changing the weights. Existing savings and debt stay with each member. Removing a member sets its daily rate to zero.",
          "For one funded pass, create a Mission with a daily rate of zero and set its savings cap to the pass estimate. Its opening balance covers one pass. You can grant more fuel if it needs another visit.",
        ],
        terminal: { title: "Share fuel between two existing Missions", commands: ["vapor mission share studio 120 0 guides=2 installer=1", "vapor mission pool studio"] },
      },
      {
        id: "spare-capacity",
        heading: "Use spare capacity before a reset",
        paragraphs: [
          "A Mission can wait for subscription capacity that would otherwise expire. For example, let an agent check the guide in the last hour before a reset, while keeping 30 fuel’s worth of capacity for your own work.",
          "The Mission still needs enough fuel for its pass. Vapor checks the account’s latest verified usage, Trail’s forecast for the exact model, and the reserve you asked it to protect. If the model has no reference price or the account’s usage is too old to forecast, the Mission waits.",
        ],
        terminal: { title: "Protect a reserve for interactive work", commands: [
          'vapor mission create guide-check "Check that the beginner guide still matches the presets." --every 3600 --class routine --estimate 20 --spare-reserve 30 --within-reset 3600',
        ] },
      },
      {
        id: "route",
        heading: "Choose models for the work",
        paragraphs: [
          "Work that depends on taste, such as writing, visual design, or music, has its own preference list. Complex reasoning and routine tasks have separate lists. Vapor chooses the newest compatible model it can verify in the first available family and requests its highest supported effort.",
          "Use routing setup to discuss your preferences, then preview the choices against the accounts on this host. The preferences live in your user configuration. Automatic dispatch uses them too. An explicit provider choice takes precedence for ordinary tasks. A Mission can change work class at a checkpoint.",
        ],
        bullets: [
          "Taste work tries Fable, Opus, Astra, Carbon, Sol, then Neon.",
          "Complex work tries Astra, Fable, Opus, Neon, then Sol.",
          "Routine work tries Opus, Neon, then Sol.",
        ],
        terminal: { title: "Inspect and edit routing", commands: ["vapor routing show", "vapor routing preview taste", "vapor routing setup"] },
      },
      {
        id: "steer",
        heading: "Read a pass or change course",
        paragraphs: [
          "Use the ID from mission list to see the brief, fuel balance, and last result. Pass history shows the work already admitted. Pause holds future passes while an active pass finishes. Resume to continue, or end the Mission when the project no longer needs attention.",
        ],
        terminal: { title: "Review and pause an example Mission", commands: ["vapor mission show synth-guide", "vapor mission passes synth-guide", "vapor mission pause synth-guide"] },
      },
    ],
  },
  {
    slug: "mac-app",
    path: "/docs/mac-app",
    mdPath: "/docs/mac-app.md",
    navLabel: "Vapor for Mac",
    group: "Overview",
    eyebrow: "Desktop and mobile",
    title: "Vapor for Mac",
    description:
      "Dispatch tasks with ⌘⇧V, manage sessions in the full ⌘O window, watch subscription meters, and claim resets.",
    sections: [
      {
        id: "install-app",
        heading: "Install and launch",
        paragraphs: [
          "Vapor.app runs on Apple silicon Macs with macOS 14 or later. It is Developer ID signed, Apple notarized, and updated via Sparkle 2.",
          "The installer places Vapor.app in /Applications and installs both vapor and vapord into ~/.local/bin.",
        ],
        terminal: {
          title: "Apple silicon, macOS 14+",
          commands: [INSTALL.mac, "open -a Vapor"],
        },
        bullets: [
          "Press ⌘⇧V from any application to toggle the menu bar popover.",
          "Press ⌘O, Option-click the menu bar icon, or launch Vapor from Spotlight to open the full desktop window.",
          "On first launch, click Start Daemon once so vapord starts now and at login, then click Sync Local Logins.",
        ],
      },
      {
        id: "desktop-window",
        heading: "The full desktop window (⌘O)",
        paragraphs: [
          "Alongside the menu bar popover, Open Vapor opens a full macOS session browser built for keyboard triage across repositories and agents.",
        ],
        table: {
          headers: ["Shortcut", "Action"],
          rows: [
            ["⌘O (or Option-click menu bar)", "Open the full Vapor desktop window"],
            ["↑ / ↓ or J / K", "Move selection through active, blocked, and finished sessions"],
            ["⌘K", "Filter sessions by repository, prompt, provider, or state"],
            ["⌘R", "Rename the selected session inline"],
            ["⌘N", "Focus the task composer to dispatch a new session"],
            ["⌘,", "Open Settings and Cloud Relay host controls"],
          ],
        },
        bullets: [
          "When the desktop window is open, Vapor shows a Dock icon with a live badge count of blocked sessions.",
          "Pressing Return (↩) on a selected session focuses its Rex terminal window and pane.",
        ],
      },
      {
        id: "send-a-task",
        heading: "Dispatching tasks",
        paragraphs: [
          "Type a prompt in the composer, choose a project (or leave it on Auto), pick Claude Code or Codex, and press ⌘↩.",
          "Vapor selects your least-used subscription, opens or reuses a pane in Rex, and launches the agent.",
        ],
        bullets: [
          "Auto infers the target repository from your prompt and open Rex workspaces. Prefix a prompt with @name to select a project inline.",
          "Pane dispatch requires Rex and vapord. Without Rex, subscription meters, account management, and reset claiming continue to work.",
          "Needs you lists agents blocked on a permission, question, sign-in, or error first and updates the menu bar badge.",
          "Paste or drag files, folders, and images into the composer (or click the paperclip) to pass their local paths.",
          "Sessions started manually in a shell with vapor claude or vapor codex appear in the same list.",
        ],
      },
      {
        id: "accounts",
        heading: "Subscription meters and actions",
        paragraphs: [
          "Each account row displays 5-hour and weekly usage alongside active session counts, queried directly from Claude Code, Codex, and Antigravity.",
        ],
        table: {
          headers: ["Indicator", "Meaning"],
          rows: [
            ["Green dot", "Account has available quota and accepts new sessions"],
            ["Amber dot + countdown", "At 5-hour or weekly quota; shows remaining time until reset (for example, 44m)"],
            ["N active", "Sessions currently running on this subscription"],
            ["Claim Reset", "Banked Codex reset or eligible Claude reset ready to redeem"],
            ["⋯ menu", "Connect Reset Browser (Claude), Pause Routing, or Remove Account"],
          ],
        },
      },
      {
        id: "add-account",
        heading: "Adding accounts",
        paragraphs: [
          "Choose Add account, select Claude or Codex, assign an optional label, and click Sign In.",
          "Vapor creates an isolated folder under ~/.config/vapor/profiles/ and opens the vendor login. Sync Local Logins imports default accounts on your Mac.",
        ],
        callout:
          "Sync Local Logins imports your primary Antigravity sign-in automatically. Multi-profile Antigravity creation from the UI is not yet supported.",
      },
      {
        id: "activity-and-settings",
        heading: "Activity, notifications, and diagnostics",
        paragraphs: [
          "The Activity tab logs quota hits, account handoffs, reset redemptions, and session exits in chronological order.",
          "Enable macOS notifications in Settings for rate-limited alerts, or sign in to Vapor Pro to switch between paired Macs and Linux hosts.",
        ],
        bullets: [
          "Copy Diagnostics places a redacted health snapshot onto your clipboard for bug reports.",
          "vapor doctor --json runs the same health checks from any script or terminal.",
          "Structured application logs write to ~/Library/Logs/vapor-mac.jsonl.",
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
    eyebrow: "Agent web profiles",
    title: "Vapor Browser",
    description:
      "Share one web sign-in per profile across coding agents, hand off 2FA in a native window, replay workflows, and browse standalone.",
    sections: [
      {
        id: "why",
        heading: "Why isolate agent browsing",
        paragraphs: [
          "Agents inspect staging previews, read cloud dashboards, and test UI flows. Attaching to your personal Chrome exposes mail, banking, and production cookies.",
          "Per-agent Chromium folders force repeat sign-ins and lock to one process. Vapor Browser shares named profiles (backed by macOS WebKit) across all your agents.",
        ],
        diagram: {
          title: "Vapor Browser",
          chart: "vapor-browser",
        },
      },
      {
        id: "install-browser",
        heading: "Install and launch",
        paragraphs: [
          "Vapor Browser runs on Apple silicon Macs (macOS 14+). It ships inside Vapor.app (press ⌘⇧B or choose Open VaporBrowser in the View menu) or installs standalone.",
          "Launching Vapor Browser from /Applications opens a standalone desktop browser in its own isolated macOS storage folder (WKWebsiteDataStore).",
        ],
        terminal: {
          title: "Apple silicon, macOS 14+",
          commands: [
            INSTALL.browser,
            "vapor-browser service install   # run daemon on 127.0.0.1:7846",
            "vapor-browser health",
          ],
        },
      },
      {
        id: "sign-in",
        heading: "Sign in once per profile",
        paragraphs: [
          "Create named profiles such as work or staging and authenticate once per site. Every tab displays a bottom bar naming the active profile and handoff state.",
        ],
        codeBlocks: [
          {
            title: "sign-in.sh",
            lang: "bash",
            code: `vapor-browser login work https://console.example.com --message "Sign in to the work console"
# Complete sign-in in the window, then click Return to agent.

vapor-browser profiles   # list named profiles and open tabs`,
          },
        ],
      },
      {
        id: "connect-agents",
        heading: "Connect CLI and MCP agents",
        paragraphs: [
          "Terminal agents invoke vapor-browser directly via shell commands (run vapor-browser skill for the full reference).",
          "Code editors and desktop apps (Cursor, Windsurf, Zed) connect in one command over MCP.",
        ],
        table: {
          headers: ["Agent", "Configuration command"],
          rows: [
            ["Claude Code", "vapor-browser mcp-config --agent claude"],
            ["Codex CLI", "vapor-browser mcp-config --agent codex"],
            ["Antigravity", "vapor-browser mcp-config --agent antigravity"],
            ["OpenCode", "vapor-browser mcp-config --agent opencode"],
            ["Cursor, Windsurf, Zed, or Goose", "vapor-browser mcp-config --agent cursor (or windsurf, zed, goose)"],
            ["Any HTTP MCP client", "vapor-browser mcp-config --agent generic --url http://127.0.0.1:7846"],
          ],
        },
      },
      {
        id: "commands",
        heading: "18 CLI commands and MCP tools",
        paragraphs: [
          "All 18 page and workflow commands are exposed identically on the CLI and over MCP.",
          "Running snapshot lists clickable elements with short @eN labels and a page version number (--epoch). Every click or type checks --epoch <N> so actions stop safely if the page changed.",
        ],
        table: {
          headers: ["Group", "Commands / MCP tools"],
          rows: [
            ["Navigation & tabs", "tabs, open, navigate, back, reload, wait, close"],
            ["Page interaction", "snapshot, click, type, press, eval"],
            ["Inspection & handoff", "logs, screenshot, show"],
            ["Workflows", "teach, capabilities, run"],
          ],
        },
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
vapor-browser logs tab_1          # console errors, failed requests, and dialogs
vapor-browser close tab_1`,
          },
        ],
      },
      {
        id: "workflows",
        heading: "Handing off prompts and teaching workflows",
        paragraphs: [
          "When a page requires a password, OTP, or CAPTCHA, show --wait brings the window forward with a one-line message until you click Return to agent.",
          "With teach, record a multi-step console demonstration once so agents can list it via capabilities and replay it with run.",
        ],
        codeBlocks: [
          {
            title: "handoff-and-teach.sh",
            lang: "bash",
            code: `# Hand the tab to a human for 2FA
vapor-browser show tab_1 --wait --message "Enter the code from your authenticator"

# Record a reusable workflow demonstration
vapor-browser teach tab_1 --as check-staging

# Inspect and replay saved capabilities in that tab
vapor-browser capabilities tab_1
vapor-browser run tab_1 check-staging`,
          },
        ],
      },
      {
        id: "who-can-call",
        heading: "How local profiles stay protected from other websites",
        paragraphs: [
          "Because driving a profile acts with that profile's cookies, the daemon accepts only local CLI and MCP requests by default.",
        ],
        bullets: [
          "Accepts commands only on your Mac at 127.0.0.1:7846 by default.",
          "Blocks requests from open Safari or Chrome tabs by rejecting browser Origin and cross-site Sec-Fetch-Site headers.",
          "Blocks disguised domain names pointing at 127.0.0.1 (DNS rebinding) by rejecting foreign Host headers.",
          "Refuses non-loopback --listen addresses unless paired with --auth-token-file or VAPOR_BROWSER_SERVE_TOKEN.",
        ],
      },
      {
        id: "limits",
        heading: "Engine trade-offs and limits",
        paragraphs: [
          "Vapor Browser uses macOS WebKit (WKWebView). Chromium-only pages, Chrome extensions, and DevTools performance traces are unsupported.",
          "Physical USB/NFC security keys (WebAuthn) on sites without a six-digit code fallback and Google sign-ins that reject embedded web views are also unsupported.",
        ],
        bullets: [
          "Caps concurrent tabs at 16 by default, evicting the least recently used tab first.",
          "Closes idle tabs after 30 minutes (configurable via vapor-browser serve --max-tabs and --idle-ttl).",
          "Pass --ephemeral on open for a disposable non-persistent tab.",
        ],
      },
    ],
  },
  {
    slug: "in-place-rotation",
    path: "/docs/in-place-rotation",
    mdPath: "/docs/in-place-rotation.md",
    navLabel: "Switching at a limit",
    group: "Architecture",
    eyebrow: "Account rotation",
    title: "What happens at a 5-hour or weekly limit",
    description:
      "How Vapor detects a quota stop, selects the next subscription, and hands off context in the same pane.",
    sections: [
      {
        id: "sequence",
        heading: "Sequence at a quota limit",
        paragraphs: [
          "When you run vapor claude or vapor codex, Vapor runs the agent inside your terminal pane and watches its output for 5-hour or weekly quota messages.",
        ],
        diagram: {
          title: "The CLI, vapord, and native vendor CLIs",
          chart: "vapor",
        },
        markdown: `1. **Quota detected.** Claude Code or Codex prints its 5-hour or weekly limit message.
2. **Banked reset tried.** If the active Codex account has a banked reset, Vapor redeems it immediately and continues on the same account.
3. **Next account selected.** Vapor queries \`vapord\` for the ready subscription with the highest remaining headroom, skipping paused, depleted, or host-pinned accounts.
4. **Handoff file written.** Vapor writes the last 20 conversation turns and a copy of the full transcript under \`~/.local/state/vapor/handoffs\`.
5. **Replacement started.** Once the stalled child process exits, Vapor starts a fresh session on the next account in the same pane.`,
      },
      {
        id: "what-carries-over",
        heading: "What carries over across accounts",
        paragraphs: [
          "The replacement process starts a fresh vendor session from your transcript instead of mutating an active vendor session ID.",
        ],
        table: {
          headers: ["Preserved", "Reset at boundary"],
          rows: [
            ["Terminal pane, window geometry, and working directory", "Any partial assistant turn interrupted mid-stream"],
            ["Last 20 turns summarized in the handoff file", "Unsent keystrokes in the input buffer at the moment of the limit"],
            ["Full conversation transcript saved on disk", "Vendor-internal session ID and ephemeral memory"],
            ["Signed-in profiles in Vapor Browser", "One-time tool permissions granted only for the exited process"],
          ],
        },
      },
      {
        id: "other-provider",
        heading: "Cross-provider fallback",
        paragraphs: [
          "When every subscription for the current vendor is depleted, Vapor continues the task on another signed-in CLI such as Codex.",
          "Because the handoff file is standard Markdown and text on disk, any supported agent can read it directly.",
        ],
      },
      {
        id: "what-does-not-switch",
        heading: "Sessions that stay put",
        paragraphs: [
          "Antigravity emits no machine-readable quota stop, so vapor agy picks your least-used account at launch and stays on it.",
          "If every configured account across all providers is depleted, Vapor leaves the final quota message visible in the pane.",
        ],
        callout:
          "Vapor never circumvents vendor quotas. Every rotation switches between paid subscriptions you own.",
      },
      {
        id: "watching",
        heading: "Inspecting handoffs",
        paragraphs: [
          "Every limit event and handoff is logged in Vapor.app's Activity tab and emitted to subscribed hook plugins.",
        ],
        terminal: {
          title: "Inspect pool and plugin state",
          commands: ["vapor pool ls", "vapor pool status", "vapor plugin ls"],
        },
      },
    ],
  },
  {
    slug: "rex-task-dispatch",
    path: "/docs/rex-task-dispatch",
    mdPath: "/docs/rex-task-dispatch.md",
    navLabel: "Sending tasks",
    group: "Architecture",
    eyebrow: "Rex task routing",
    title: "Sending tasks into Rex",
    description:
      "How tasks tile into 2×2 Rex panes, reuse exited panes, and follow routing.toml rules or plugins.",
    sections: [
      {
        id: "rex-relationship",
        heading: "Vapor and Rex",
        paragraphs: [
          "Rex is a programmable terminal multiplexer that persists sessions and exposes pane layout controls. Vapor uses Rex for menu dispatch and vapor dispatch.",
          "All other commands (vapor claude, vapor codex, vapor agy, TUI, and pool commands) run in any terminal.",
        ],
        terminal: {
          title: "Verify Rex connectivity",
          commands: ["vapor rex status", "vapor doctor"],
        },
      },
      {
        id: "deterministic-routing",
        heading: "Deterministic 2×2 pane placement",
        paragraphs: [
          "Vapor maps every prompt to a project, window, and pane deterministically so related work stays grouped without manual tab management.",
        ],
        bullets: [
          "Project: checks --project or --cwd first, then a leading @name token, then known repositories and Rex sessions, falling back to scratch.",
          "Window: routes test, build, lint, and release prompts to ci; interface work to ui; auth work to auth; and general prompts to main.",
          "Pane: tiles up to four panes per window in a 2×2 grid (max_panes_per_window = 4), reuses exited panes, and opens main-2 on the fifth task.",
          "Lifecycle: tracks launching, working, waiting, idle, exited, and failed states. Rename sessions via vapor tasks rename <id> <name> (or --auto).",
        ],
        codeBlocks: [
          {
            title: "dispatch.sh",
            lang: "bash",
            code: `vapor dispatch --project api "tighten the retry tests"
vapor dispatch "@api audit the websocket backoff"
vapor dispatch --provider codex --cwd ~/src/web "polish the settings page"
vapor tasks
vapor tasks rename task-4f9a "websocket backoff audit"
vapor tasks rename task-4f9a --auto`,
          },
        ],
      },
      {
        id: "programmable-routing",
        heading: "Routing rules and capability hooks",
        paragraphs: [
          "Create ~/.config/vapor/routing.toml (or routing.json) to customize placement. Every field in a rule must match, and the first matching rule wins.",
          "Custom buckets evaluate before built-in buckets, and changes apply on the next dispatch. Invalid TOML falls back to built-in defaults.",
        ],
        codeBlocks: [
          {
            title: "~/.config/vapor/routing.toml",
            lang: "toml",
            code: `max_panes_per_window = 4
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
            title: "Inspect active rules and capability plugins",
            lang: "bash",
            code: "curl -fsS http://127.0.0.1:7845/v1/routing",
          },
        ],
        bullets: [
          "Install a route_dispatch plugin to decide in code. It reads the prompt and plan on stdin and prints window_label, pane_label, or provider.",
          "vapord enforces a 1.5s timeout on route_dispatch and a 1.0s timeout on select_account. Slow or invalid responses fall back to defaults.",
          "A select_account plugin returns an account_id that must still pass readiness and quota checks.",
        ],
      },
    ],
  },
  {
    slug: "reset-claiming",
    path: "/docs/reset-claiming",
    mdPath: "/docs/reset-claiming.md",
    navLabel: "Reset claiming",
    group: "Operations",
    eyebrow: "Quota reset guide",
    title: "Claiming earned resets",
    description:
      "Redeem banked Codex resets automatically and claim eligible Claude resets in one click.",
    sections: [
      {
        id: "what-a-reset-is",
        heading: "How vendor quota resets work",
        paragraphs: [
          "Both Anthropic and OpenAI occasionally grant eligible subscriptions a free quota reset.",
          "Codex exposes banked resets through its local app server, whereas Claude places its Reset for free button inside claude.ai web settings.",
        ],
      },
      {
        id: "codex",
        heading: "Codex: automatic redemption",
        paragraphs: [
          "When a Codex session hits a quota limit with a reset banked, vapord redeems it automatically so the session stays on the same account.",
          "You can also redeem a banked Codex reset on demand from Vapor.app or the CLI.",
        ],
        terminal: {
          title: "Redeem on demand",
          commands: ["vapor pool claim-reset codex:team"],
        },
      },
      {
        id: "claude",
        heading: "Claude: one-click reset helper",
        paragraphs: [
          "Claude's reset lives on claude.ai instead of in the CLI.",
          "The optional vapor-plugin-claude-reset helper keeps a dedicated browser profile (WebKit) per account, checks that the signed-in email matches, and clicks Reset for free.",
          "Vapor shows Claim Reset on a Claude account when weekly usage reaches 98% with over 24 hours left. If no reset is offered, the helper clicks nothing.",
        ],
        diagram: {
          title: "Claude reset claim",
          chart: "claude-reset",
        },
        codeBlocks: [
          {
            title: "claude-reset.sh",
            lang: "bash",
            code: `# 1. Install the helper (Apple silicon, macOS 14+)
${INSTALL.claudeReset}

# vapord watches ~/.config/vapor/plugins/ and reloads within 1-2s
vapor plugin ls

# 2. Sign each Claude account in to claude.ai once
vapor-plugin-claude-reset login claude:work

# 3. Redeem when eligible
vapor pool claim-reset claude:work`,
          },
        ],
        bullets: [
          "In Vapor for Mac, Connect Reset Browser runs the one-time claude.ai sign-in and Claim Reset triggers redemption.",
          "If the profile is signed out, signed in to another email, or sees no offer, the helper aborts and reports why.",
          "Claude resets run strictly on user action, never unattended in the background.",
        ],
      },
      {
        id: "your-call",
        heading: "Terms of service note",
        paragraphs: [
          "The Claude helper clicks a button on claude.ai at your request. Anthropic's consumer terms restrict automated web access, so review your plan's terms first.",
          "Vapor keeps this helper in an optional repository so standard CLI and Mac installs never touch claude.ai.",
        ],
      },
    ],
  },
  {
    slug: "pool-and-rex",
    path: "/docs/pool-and-rex",
    mdPath: "/docs/pool-and-rex.md",
    navLabel: "Accounts & local service",
    group: "Operations",
    eyebrow: "Local daemon guide",
    title: "Accounts and the local service",
    description:
      "Manage subscriptions with Vapor's local background service (vapord), inspect usage probes, and share pools across two hosts.",
    sections: [
      {
        id: "pool-topology",
        heading: "The vapord background service",
        paragraphs: [
          "vapord is Vapor's local background service. It tracks remaining quota across your accounts, claims resets, supervises sessions, and watches ~/.config/vapor/plugins/.",
          "Both Vapor.app and the vapor CLI talk to vapord on 127.0.0.1:7845, keeping meters and active tasks synchronized.",
        ],
        terminal: {
          title: "Daemon management",
          commands: [
            "vapor daemon install    # macOS LaunchAgent: start now and at login",
            "vapor daemon status",
            "vapor daemon restart",
            "vapor doctor --json",
          ],
        },
        bullets: [
          "On Linux, run vapord --state ~/.config/vapor/pool.json under systemd or your preferred supervisor.",
          "If vapord is stopped, the CLI reads ~/.config/vapor/pool.json directly so agents still rotate at limits without live probes or plugins.",
        ],
      },
      {
        id: "account-commands",
        heading: "Pool commands",
        paragraphs: [
          "Account identifiers pair the provider and a short label, such as claude:work or codex:team.",
        ],
        table: {
          headers: ["Command", "Behavior"],
          rows: [
            ["vapor pool import", "Import existing Claude Code, Codex, and Antigravity sign-ins on this machine"],
            ["vapor pool add --id … --provider … --label … --config-dir …", "Register an isolated subscription directory"],
            ["vapor pool ls", "List accounts, readiness state, and configuration paths"],
            ["vapor", "Open the full-screen TUI with 5-hour and weekly meters and reset timers"],
            ["vapor pool status", "Print summary counts of accounts and active sessions"],
            ["vapor pool hold <id> --reason …", "Pause routing to an account"],
            ["vapor pool unhold <id>", "Resume routing to a paused account"],
            ["vapor pool rm <id>", "Remove an account entry from Vapor without deleting vendor files"],
            ["vapor pool claim-reset <id>", "Redeem a banked Codex reset or invoke the Claude reset helper"],
          ],
        },
      },
      {
        id: "probing-and-resets",
        heading: "How usage meters are read",
        paragraphs: [
          "vapord queries each vendor's own local CLI or app server so reported percentages and reset timers match first-party tools.",
        ],
        table: {
          headers: ["Agent", "Probe source", "Metrics collected"],
          rows: [
            ["Claude Code", "Claude Code /usage command", "5-hour and weekly utilization plus reset timestamps"],
            ["Codex", "Codex local app server", "5-hour and weekly utilization, reset timestamps, and banked resets"],
            ["Antigravity", "agy usage --json", "Remaining headroom used to select the best account at launch"],
          ],
        },
      },
      {
        id: "two-machines",
        heading: "Sharing one pool across two hosts over SSH",
        paragraphs: [
          "Without Cloud Relay, forward port 7845 over SSH in the background (-fN) so two machines share one vapord pool.",
          "Each host still signs in to its own local vendor CLIs; pass --host when registering an account present on only one machine.",
        ],
        terminal: {
          title: "Forward vapord over SSH",
          commands: [
            "ssh -fN -L 17845:127.0.0.1:7845 user@primary-host",
            "export VAPOR_DAEMON_URL=http://127.0.0.1:17845",
            "vapor pool status",
          ],
        },
        callout:
          "vapord trusts callers on 127.0.0.1 and refuses non-loopback binds without --auth-token. Use an SSH tunnel or Cloud Relay instead of raw HTTP.",
      },
      {
        id: "osc-7501",
        heading: "Terminal tab badges",
        paragraphs: [
          "Vapor emits terminal status updates (working, idle, blocked, done, and error) so Rex displays live agent state on each tab and pane.",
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
    eyebrow: "Hooks and plugins",
    title: "Plugins",
    description:
      "Scaffold, hot-reload, and test JSON hooks and capability plugins in ~/.config/vapor/plugins/.",
    sections: [
      {
        id: "manifest-format",
        heading: "Plugin directory and manifest",
        paragraphs: [
          "Each plugin lives in ~/.config/vapor/plugins/<name>/plugin.toml (or plugin.json) and points to an executable in any language.",
          "vapord watches the directory and reloads added or modified manifests within 1 to 2 seconds without restarting the daemon.",
        ],
        codeBlocks: [
          {
            title: "~/.config/vapor/plugins/notify/plugin.toml",
            lang: "toml",
            code: `name = "notify"
mode = "hook"
events = ["limit_hit", "handoff_committed", "task_lifecycle"]
command = ["/usr/local/bin/notify-slack"]`,
          },
          {
            title: "Sample handoff_committed payload on stdin",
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
        heading: "Events and plugin CLI commands",
        paragraphs: [
          "Scaffold a new plugin, trigger an immediate reload, send test payloads, or eject built-in plugins from the command line.",
        ],
        table: {
          headers: ["Event", "Emitted when"],
          rows: [
            ["session_started", "A wrapped or dispatched agent session starts on an account"],
            ["session_ended", "An agent process exits"],
            ["limit_hit", "An account reaches a 5-hour or weekly quota stop"],
            ["handoff_committed", "A stalled session rotates in place to another account"],
            ["reset_eligible", "A banked or eligible free quota reset is detected"],
            ["task_lifecycle", "A tracked task changes state (working, waiting, idle, exited, or renamed)"],
          ],
        },
        terminal: {
          title: "Scaffold, reload, test, and eject",
          commands: [
            "vapor plugin new notify",
            "vapor plugin ls",
            "vapor plugin reload",
            "vapor plugin test notify",
            "vapor plugin eject session-namer",
          ],
        },
        bullets: [
          "Hook plugins default to a 60s timeout (override via timeout_secs in plugin.toml). Set events = [\"*\"] to receive every event.",
          "vapor plugin eject session-namer writes the built-in namer into ~/.config/vapor/plugins/session-namer/ so you can customize task titles.",
        ],
      },
      {
        id: "capabilities",
        heading: "Synchronous capabilities",
        paragraphs: [
          "Capability plugins read a JSON request on stdin and write a JSON decision to stdout.",
        ],
        table: {
          headers: ["Capability", "Invoked when", "JSON response"],
          rows: [
            ["select_account", "Choosing an account for a new or rotated session", "{ \"account_id\": \"claude:work\" } from ready candidates"],
            ["route_dispatch", "Placing a dispatched task into Rex", "{ \"window_label\", \"pane_label\", \"provider\" }"],
            ["name_task", "Generating a concise session title (default: builtin:session-namer)", "{ \"title\": \"websocket backoff audit\" }"],
            ["claim_reset:<provider>", "Redeeming a provider quota reset", "submitted, not_offered, not_claimed, or unavailable"],
          ],
        },
        callout:
          "If a capability plugin times out, exits non-zero, or prints invalid JSON, vapord logs the error and uses built-in defaults.",
      },
    ],
  },
  {
    slug: "cloud-relay",
    path: "/docs/cloud-relay",
    mdPath: "/docs/cloud-relay.md",
    navLabel: "Cloud Relay & iOS (Pro)",
    group: "Operations",
    eyebrow: "Multi-host Cloud Relay",
    title: "Multi-machine Cloud Relay and Vapor for iOS",
    description:
      "Link Macs, Linux hosts, and iPhone over Cloud Relay to monitor pools, unblock sessions, and sync state across devices.",
    sections: [
      {
        id: "what-it-is",
        heading: "What Vapor Pro adds",
        paragraphs: [
          "Single-machine Vapor is free. Vapor Pro ($10/month) links Macs, Linux servers, and Vapor for iOS through vapor.town.",
          "Inspect every machine's subscription pools, unblock waiting sessions, and dispatch tasks remotely without opening firewall ports.",
        ],
        bullets: [
          "Outbound-only WebSocket and HTTPS connections from each host with zero VPN setup.",
          "Vapor for iOS companion app with Blocked session views, live 5-hour and weekly meters, remote dispatch, and push alerts.",
          "Cross-device workspace and plugin sync across paired Macs, Linux servers, and iPhone (backed by Cloudflare D1 and R2).",
          "Claude Code, Codex, and Antigravity credentials stay on each host.",
        ],
      },
      {
        id: "link",
        heading: "Pair Macs, Linux hosts, and iPhone",
        paragraphs: [
          "Subscribe at vapor.town/pricing, then run vapor login on each workstation or tap Sign in with Vapor Cloud in Vapor for iOS.",
          "Approve each 8-character device code at vapor.town/device.",
        ],
        codeBlocks: [
          {
            title: "pair-host.sh",
            lang: "bash",
            code: `# Pair this workstation and verify Cloud Relay status
vapor login
vapor cloud status

# macOS: enable relay in the LaunchAgent
vapor daemon install && vapor daemon restart

# Linux: start vapord with --relay under systemd
vapord --relay --state ~/.config/vapor/pool.json`,
          },
          {
            title: "Query all paired hosts from the CLI",
            lang: "bash",
            code: "VAPOR_DAEMON_URL=https://vapor.town/api/relay vapor tasks",
          },
        ],
        bullets: [
          "Revoke any paired Mac, Linux host, or iPhone immediately from vapor.town/account.",
        ],
      },
      {
        id: "what-is-sent",
        heading: "Data transmitted over Cloud Relay",
        paragraphs: [
          "Cloud Relay carries task prompts, session states, repository names, directory labels, account nicknames, and usage percentages.",
          "Full terminal transcripts and model API credentials never leave the host.",
        ],
        terminal: {
          title: "Unpair this machine",
          commands: ["vapor logout", "vapor daemon restart"],
        },
      },
    ],
  },
  {
    slug: "faq",
    path: "/docs/faq",
    mdPath: "/docs/faq.md",
    navLabel: "Common questions",
    group: "Operations",
    eyebrow: "Reference and FAQ",
    title: "Common questions",
    description:
      "Pricing, vendor terms, credential storage, terminal compatibility, iOS pairing, and platform support.",
    sections: [
      {
        id: "cost",
        heading: "What is free vs. paid in Vapor Pro?",
        paragraphs: [
          "Single-machine Vapor is free with zero telemetry and no Vapor account.",
          "Local installs include Vapor.app (⌘⇧V menu bar and ⌘O window), the macOS/Linux CLI, Vapor Browser, hot-reloaded plugins, in-place rotation, and reset helpers.",
          "Vapor Pro ($10/month) adds multi-machine Cloud Relay, Vapor for iOS with push alerts, and cross-device workspace sync. Source is FSL-1.1-MIT (MIT after two years).",
        ],
      },
      {
        id: "allowed",
        heading: "How does multi-subscription switching interact with vendor terms?",
        paragraphs: [
          "Anthropic documents isolating accounts via CLAUDE_CONFIG_DIR, and OpenAI Codex isolates state via CODEX_HOME.",
          "Vapor launches unmodified vendor CLIs against those folders without proxying traffic, spoofing headers, or altering per-account rate limits.",
          "Review your plan's terms before use, especially before installing the optional vapor-plugin-claude-reset helper. Vapor is independent of Anthropic, OpenAI, and Google.",
        ],
      },
      {
        id: "credentials",
        heading: "Where are my model credentials stored?",
        paragraphs: [
          "Inside each vendor CLI's own storage: Keychain entries per CLAUDE_CONFIG_DIR for Claude Code, CODEX_HOME files for Codex, and ~/.gemini/antigravity-cli for Antigravity.",
          "Vapor reads only the account email to label pool rows and never copies or uploads tokens, even when Cloud Relay is enabled.",
        ],
      },
      {
        id: "without-rex",
        heading: "What works without Rex?",
        paragraphs: [
          "Everything works without Rex except managed pane dispatch.",
          "You can run vapor claude, vapor codex, vapor agy, in-place rotation, reset claiming, the TUI, Vapor Browser, and Vapor.app meters in Ghostty, iTerm2, tmux, VS Code, or SSH.",
        ],
      },
      {
        id: "platforms",
        heading: "Which platforms are supported?",
        paragraphs: [
          "The vapor CLI and vapord run on Apple silicon Macs (macOS 14+) and Linux (x86_64 and ARM64).",
          "Vapor for Mac, Vapor Browser, and vapor-plugin-claude-reset require an Apple silicon Mac (macOS 14+). Vapor for iOS pairs over Vapor Pro Cloud Relay.",
        ],
      },
      {
        id: "compare",
        heading: "How does Vapor differ from Conductor, T3 Code, or claude-swap?",
        paragraphs: [
          "Vapor routes Claude Code, Codex, and Antigravity across subscriptions, rotates in place, claims resets, and isolates agent web profiles without touching default Keychain slots.",
          "It leaves git worktrees and pull-request diff viewers to workspaces like Conductor and T3 Code. See vapor.town/compare for the full matrix.",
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
