import type { DocPage, SiteMeta } from "@vaportown/contracts";

export const SITE_META: SiteMeta = {
  name: "VAPOR.TOWN",
  domain: "vapor.town",
  url: "https://vapor.town",
  repoUrl: "https://github.com/hraness/vapor",
  tagline: "Dispatch coding agents. Never stall on a quota wall.",
  description:
    "Open-source Rex task dispatcher, macOS menu bar companion, and in-place subscription router for Claude Code, Codex, and Antigravity.",
  licenseLabel: "MIT",
};

export const DOC_GROUPS: readonly DocPage["group"][] = [
  "Overview",
  "Architecture",
  "Verification",
  "Operations",
];

export const DOC_PAGES: readonly DocPage[] = [
  {
    slug: "getting-started",
    path: "/docs/getting-started",
    mdPath: "/docs/getting-started.md",
    navLabel: "Getting Started",
    group: "Overview",
    eyebrow: "01 // OVERVIEW",
    title: "Getting Started with Vapor",
    description:
      "Install vapor and vapord, import your local Claude Code, Codex, and Antigravity sign-ins, and launch sessions with automatic in-place account rotation inside Rex.",
    sections: [
      {
        id: "what-vapor-does",
        heading: "What Vapor Does",
        paragraphs: [
          "Vapor pools your local Claude Code, Codex, and Antigravity accounts behind one terminal wrapper so long coding sessions don't stall when a single subscription hits its quota cap.",
        ],
        diagram: {
          title: "How Vapor Works",
          chart: "how-vapor-works",
        },
        markdown: `Instead of manually juggling terminal panes or losing scrollback when an account hits a 5-hour or weekly limit, use Vapor with **Rex** (or standalone in any terminal):

- **Self-organizing Rex task dispatch**: Run \`vapor dispatch @project "fix flaky CI"\` to deterministically route the prompt into the right Rex session, window bucket (\`ci\`, \`ui\`, \`auth\`, \`main\`), and calm 2-pane split—tracked live via \`vapor tasks\`.
- **In-place account rotation**: Launch \`vapor claude\`, \`vapor codex\`, or \`vapor agy\` (inside Rex or standalone). On a quota wall, Vapor checks live headroom, stages the handoff and queued prompts, and swaps the agent **in place** without jumping your pane.
- **Vapor for macOS (\`Vapor.app\`)**: Native menu bar command center showing live quota bars, reset countdowns, one-click reset claims, and handoff notifications.
- **Native usage probing & Codex resets**: Reads real quota windows from Claude, Codex, and Antigravity, and redeems earned Codex resets inline before rotating.`,
      },
      {
        id: "install",
        heading: "Installation (macOS App & CLI)",
        paragraphs: [
          "On macOS 14+, install the signed, notarized Vapor.app menu bar companion alongside the vapor and vapord binaries—or install the CLI alone on macOS ARM64, Linux x86_64, and Linux ARM64.",
        ],
        terminal: {
          title: "macOS App + CLI or Linux CLI",
          commands: [
            "# macOS 14+ (Vapor.app menu bar companion + vapor/vapord CLI):",
            "curl -fsSL https://raw.githubusercontent.com/hraness/vapor-mac/main/scripts/install.sh | sh -s -- --with-vapor",
            "# CLI & daemon only (macOS ARM64 / Linux x86_64 & ARM64):",
            "curl -fsSL https://raw.githubusercontent.com/hraness/vapor/main/scripts/install.sh | sh",
            "# Or build from source with Cargo (stable Rust, edition 2024):",
            "cargo install --git https://github.com/hraness/vapor.git vapor vapord",
          ],
        },
      },
      {
        id: "quickstart",
        heading: "Quick Start Loop",
        paragraphs: [
          "Import your existing local sign-ins (~/.claude, ~/.codex, ~/.gemini/antigravity-cli, plus any $CLAUDE_CONFIG_DIR, $CODEX_HOME, or ~/.config/vapor/profiles/*), inspect the pool, and wrap your agent.",
        ],
        codeBlocks: [
          {
            title: "quickstart.sh",
            lang: "bash",
            code: `# 1. Import existing local agent accounts into the Vapor pool
vapor pool import
vapor pool ls

# 2. Launch the live Pool TUI (Kitty Graphics in Rex/Ghostty, Unicode elsewhere)
vapor
vapor tui --no-graphics   # Force Unicode-only mode
vapor tui --graphics      # Force Kitty Graphics Protocol

# 3. Dispatch a self-organizing task into Rex (auto-selects session, window, and pane)
vapor dispatch @vaportown "audit icon contrast on light panels"
vapor tasks

# 4. Or launch an agent directly with in-place rotation (works in any terminal)
vapor claude
vapor codex
vapor agy

# 5. Inspect pool health and Rex integration
vapor pool status
vapor rex status`,
          },
        ],
        callout:
          "Vapor never reads, logs, or transmits raw auth tokens. Account credentials stay inside their native provider profile directories on your machines.",
      },
    ],
  },
  {
    slug: "rex-task-dispatch",
    path: "/docs/rex-task-dispatch",
    mdPath: "/docs/rex-task-dispatch.md",
    navLabel: "Rex Task Dispatch",
    group: "Architecture",
    eyebrow: "02 // REX + VAPOR",
    title: "Self-Organizing Rex Task Dispatch",
    description:
      "How Vapor pairs with Rex to route prompts into calm sessions, window buckets, and 2-pane splits—while keeping standalone subscription routing loosely coupled.",
    sections: [
      {
        id: "rex-relationship",
        heading: "Built for Rex, Loosely Coupled as a Router",
        paragraphs: [
          "Vapor is designed as the native agent layer on top of Rex (persistent terminal sessions, split panes, remote forwarding, and desktop/iOS sync). When Rex is installed, vapor dispatch turns prompts into organized, trackable agent panes automatically.",
          "At the same time, Vapor's subscription router remains loosely coupled: if you prefer Ghostty, Kitty, iTerm2, or a headless Linux shell, vapor claude, vapor codex, vapor agy, vapord, and Vapor.app all work standalone without requiring Rex.",
        ],
      },
      {
        id: "deterministic-routing",
        heading: "Deterministic Project, Bucket & Pane Routing",
        paragraphs: [
          "Every dispatch runs through a pure, zero-I/O router (route_dispatch in vapor-core) before spawning a Rex pane:",
        ],
        bullets: [
          "Project resolution: explicit --project / --cwd → @project prefix in the prompt → token match against known projects and active Rex sessions → fallback scratch.",
          "Window bucket classification: automatically groups work into ci (CI/test/build/release), ui (UI/Swift/CSS/SVG), auth (auth/login/account/reset), or main.",
          "Calm pane density cap: defaults to max_panes_per_window = 2. If a matching window has room, Vapor splits the last pane; otherwise it opens a clean new window (<bucket>-2, <bucket>-3, ...).",
          "Live task lifecycle: vapord tracks each task through launching → working → waiting → idle → exited/failed via /v1/dispatch, /v1/tasks, /v1/tasks/{id}/attach, and /v1/tasks/{id}/focus.",
        ],
        codeBlocks: [
          {
            title: "dispatch.sh",
            lang: "bash",
            code: `# Dispatch a prompt into Rex (auto-routes project, window bucket, and pane)
vapor dispatch @vapor "tighten rotation timeout tests"

# Override provider or working directory explicitly
vapor dispatch --provider codex --cwd ~/src/vapor-mac "polish popover spacing"

# Inspect live tracked tasks and their Rex session / window / pane
vapor tasks`,
          },
        ],
      },
    ],
  },
  {
    slug: "in-place-rotation",
    path: "/docs/in-place-rotation",
    mdPath: "/docs/in-place-rotation.md",
    navLabel: "In-Place Rotation",
    group: "Architecture",
    eyebrow: "02 // ARCHITECTURE",
    title: "In-Place PTY Account Rotation",
    description:
      "How vapor-core orchestrates a 7-phase formally verified PTY handoff without dropping queued prompts, killing live turns, or jumping your Rex pane.",
    sections: [
      {
        id: "state-machine",
        heading: "Seven-Phase Rotation State Machine",
        paragraphs: [
          "Every account rotation is driven by a pure, zero-I/O state machine in crates/vapor-core/src/rotation.rs whose transitions mirror specs/InPlaceRotation.tla 1:1.",
        ],
        diagram: {
          title: "Vapor Architecture — PTY Wrapper, vapord & Pool Engine",
          chart: "vapor",
        },
        markdown: `Before Vapor ever tears down the original child PTY, it enters \`confirming_original\` and re-checks three conditions:

1. Has the original transcript advanced since \`limit_hit\`?
2. Did the original account's quota window renew while staging?
3. Is the original account still confirmed rate-limited?

If **any** check indicates the original session recovered or kept making progress, Vapor transitions to \`withdrawing\` instead of stopping it — enforcing \`NoStaleOriginalStop\`.`,
      },
      {
        id: "safety-invariants",
        heading: "Protocol Safety Invariants",
        paragraphs: [
          "These invariants are model-checked exhaustively by TLC in specs/InPlaceRotation.tla and validated against execution traces from vapor-sim.",
        ],
        table: {
          headers: ["Invariant", "Guarantee", "Failure Mode Prevented"],
          rows: [
            [
              "NoStaleOriginalStop",
              "Original child is never stopped if transcript_advanced \\/ quota_renewed \\/ ~still_limited",
              "Killing an agent that resumed working after a transient error",
            ],
            [
              "KeepTypedReplacement",
              "If the operator typed into the replacement before commit/withdraw, release it independently",
              "Destroying user keystrokes during a rollback",
            ],
            [
              "NoLostQueuedPrompts",
              "all_queued_ever = queued_prompts U delivered_prompts across commit and withdraw",
              "Silently dropping prompts typed while swapping",
            ],
            [
              "MonotonicSwapEpoch",
              "swap_epoch never decreases and increments by 1 only on swap commit",
              "Out-of-order late events corrupting the active PTY",
            ],
          ],
        },
      },
      {
        id: "rust-types",
        heading: "Compile-Time Contracts in vapor-core",
        paragraphs: [
          "Vapor follows parse-don't-validate with zero-I/O newtypes so invalid states are unrepresentable on stable Rust.",
        ],
        codeBlocks: [
          {
            title: "crates/vapor-core/src/contracts.rs",
            lang: "rust",
            code: `#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RotationPhase {
    Running,
    LookingForAccount,
    StagingReplacement,
    AwaitingAdmission,
    ConfirmingOriginal,
    SwappingInPlace,
    Withdrawing,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct SwapEpoch(pub u64);

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub struct LeaseToken(pub u64);`,
          },
        ],
      },
    ],
  },
  {
    slug: "pool-and-rex",
    path: "/docs/pool-and-rex",
    mdPath: "/docs/pool-and-rex.md",
    navLabel: "Pool Daemon & Rex",
    group: "Architecture",
    eyebrow: "03 // MULTI-MACHINE POOLING",
    title: "Multi-Machine Pool Daemon & Rex Integration",
    description:
      "Coordinate leases, native usage probes, Codex reset claiming, and OSC 7501 status across your Rex home server and remote workstations.",
    sections: [
      {
        id: "pool-topology",
        heading: "Fenced Lease Coordination with vapord",
        paragraphs: [
          "Run one vapord coordinator on your Rex home server (rex home). Remote laptops and workstations connect via rex forward or Tailscale to share account leases, usage telemetry, and fallback routing.",
        ],
        diagram: {
          title: "vapor-browser — Native WKWebView MCP & Isolated Stores",
          chart: "vapor-browser",
        },
        terminal: {
          title: "Run & Connect to vapord",
          commands: [
            "# Start the pool daemon on your Rex home server (default :7845)",
            "vapord",
            "# Point remote machines to the shared coordinator",
            "export VAPOR_DAEMON_URL=http://127.0.0.1:7845",
            "vapor pool status",
          ],
        },
      },
      {
        id: "probing-and-resets",
        heading: "Native Usage Probing & Codex Auto-Reset",
        paragraphs: [
          "vapord probes live quota windows directly using each provider's native surface rather than brittle HTML scraping.",
        ],
        table: {
          headers: ["Provider", "Probe Surface", "Capabilities"],
          rows: [
            ["Claude Code", "Native /usage probe", "5h & 7d utilization windows, 5h-window demotion, frontier cap"],
            ["Codex", "Native app-server RPC", "Live quota windows + inline or on-demand earned reset claiming"],
            ["Antigravity (agy)", "agy usage --json", "Structured quota telemetry and readiness ranking"],
          ],
        },
        codeBlocks: [
          {
            title: "claim-reset.sh",
            lang: "bash",
            code: `# Claim an earned Codex reset on demand without rotating away
vapor pool claim-reset codex:work

# Inspect live pool ranking and active fencing leases
vapor pool ls --json`,
          },
        ],
      },
      {
        id: "osc-7501",
        heading: "Native Rex & Mobile Status (OSC 7501)",
        paragraphs: [
          "crates/vapor-vt/src/osc7501.rs translates terminal activity and rotation transitions into Program Status Protocol (OSC 7501) sequences so Rex desktop, Rex iOS, and Moshi display accurate agent state in real time.",
        ],
        markdown: `Supported \`OSC 7501\` states emitted by Vapor:

- [x] \`working\` — agent is streaming output or actively executing tools
- [x] \`idle\` — agent is waiting at prompt for the next instruction
- [x] \`blocked\` — agent needs user confirmation or approval
- [x] \`done\` — task completed cleanly
- [x] \`error\` — unrecoverable failure or pool exhaustion`,
      },
    ],
  },
  {
    slug: "plugins",
    path: "/docs/plugins",
    mdPath: "/docs/plugins.md",
    navLabel: "Lifecycle Plugins",
    group: "Operations",
    eyebrow: "04 // EXTENSIBILITY",
    title: "Lifecycle Plugin Seam",
    description:
      "Drop plugin.toml or plugin.json manifests into ~/.config/vapor/plugins/<name>/ to react to session events or supply custom capabilities like claim_reset.",
    sections: [
      {
        id: "manifest-format",
        heading: "Manifest Configuration",
        paragraphs: [
          "Vapor discovers plugins automatically from ~/.config/vapor/plugins/<name>/plugin.toml (or plugin.json). Hook plugins receive structured JSON event payloads on stdin with zero daemon recompilation.",
        ],
        diagram: {
          title: "vapor-plugin-claude-reset — TLA+ Verified Reset Claim",
          chart: "claude-reset",
        },
        codeBlocks: [
          {
            title: "~/.config/vapor/plugins/tokscale/plugin.toml",
            lang: "toml",
            code: `name = "tokscale"
mode = "hook"
events = ["session_ended", "handoff_committed"]
command = ["tokscale", "sync"]`,
          },
          {
            title: "Example JSON Event Payload (stdin)",
            lang: "json",
            code: `{
  "event": "handoff_committed",
  "provider": "claude",
  "from_account": "claude:pro-2",
  "to_account": "claude:pro-3",
  "swap_epoch": 4,
  "fencing_token": 43,
  "timestamp_ms": 1796408490000
}`,
          },
        ],
      },
      {
        id: "events-and-cli",
        heading: "Supported Events & Testing",
        paragraphs: [
          "Inspect discovered manifests and fire synthetic test events before relying on a plugin in production.",
        ],
        table: {
          headers: ["Lifecycle Event", "Emitted When"],
          rows: [
            ["session_started", "A wrapped agent PTY acquires a lease and boots"],
            ["session_ended", "An agent session exits cleanly or is closed"],
            ["limit_hit", "Quota exhaustion is detected on the active account"],
            ["handoff_committed", "In-place PTY swap commits onto a replacement account"],
            ["reset_eligible", "A probed account exposes a claimable earned reset"],
          ],
        },
        terminal: {
          title: "Inspect & Test Plugins",
          commands: [
            "vapor plugin ls",
            "vapor plugin test tokscale",
          ],
        },
      },
    ],
  },
  {
    slug: "verification",
    path: "/docs/verification",
    mdPath: "/docs/verification.md",
    navLabel: "Verification Pyramid",
    group: "Verification",
    eyebrow: "05 // VERIFICATION",
    title: "Formally Verified Rust Core & Verification Matrix",
    description:
      "How Vapor applies TLA+, Lean 4, Kani, seeded DST, and proptest strictly where each tool delivers the highest bug-catching ROI — keeping local cargo test under 5 seconds.",
    sections: [
      {
        id: "workspace-graph",
        heading: "Eight-Crate Rust Workspace",
        paragraphs: [
          "vapor-proto, vapor-core, and vapor-vt are strictly zero-I/O with minimal dependencies so incremental checks finish in under one second.",
        ],
        diagram: {
          title: "vapor.town — Formally Verified Auth & Verification Layers",
          chart: "vaportown-auth",
        },
      },
      {
        id: "verification-matrix",
        heading: "Verification Matrix by Crate",
        paragraphs: [
          "Zero verification theater: heavy formal checks run in parallel GitHub Actions Linux CI jobs, while high-velocity UI crates rely on headless Ratatui snapshots and proptest fuzzing instead of CBMC.",
        ],
        table: {
          headers: ["Crate / Dir", "Required Verification", "What It Proves"],
          rows: [
            [
              "vapor-core",
              "Newtypes + proptest + vapor-sim DST + TLA+ + Lean 4",
              "InPlaceRotation & PoolLease safety, ranking total order, 5h demotion, lease conservation",
            ],
            [
              "vapor-vt",
              "proptest (arbitrary byte-chunk invariance) + Kani",
              "Bounded memory, index safety, and panic-freedom on untrusted terminal bytes",
            ],
            [
              "vapor-providers",
              "Unit fixtures + proptest + real-PTY E2E",
              "Robust parsing of agy, Codex rollout, and Claude transcripts",
            ],
            [
              "vapor-tui",
              "ratatui::TestBackend snapshots + proptest + DST chaos",
              "Resize/key-sequence crash freedom, Kitty APC chunking, OSC 8 safety",
            ],
            [
              "vapord & vapor",
              "Loopback HTTP/WS + Unix socket + portable-pty E2E",
              "PoolLedger::verify_invariants() and end-to-end PTY swap behavior",
            ],
          ],
        },
      },
      {
        id: "run-locally",
        heading: "Running the Verification Suite",
        paragraphs: [
          "Contributors need only stable Rust for the sub-5s inner loop. Formal TLA+, Lean 4, and Kani checks can be invoked on demand or in CI.",
        ],
        terminal: {
          title: "Verify Workspace & Formal Specs",
          commands: [
            "cargo fmt --all -- --check",
            "cargo clippy --workspace --all-targets -- -D warnings",
            "cargo test --workspace",
            "# Formal specs & proofs:",
            "bash specs/check.sh",
            "cd proofs && lake build",
            "cargo kani -p vapor-vt",
          ],
        },
        callout:
          "Every bug fix in vapor-core, vapor-vt, vapor-providers, vapor-tui, or vapord must add a failing regression test — or a pinned vapor-sim DST seed — before applying the fix.",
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
