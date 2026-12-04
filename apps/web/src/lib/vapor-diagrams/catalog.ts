// Source: https://github.com/hraness/vapor-diagrams (src/catalog.ts)
import type { DiagramSpec } from "./types";

/**
 * Built-in canonical Vapor ecosystem architecture diagrams (https://vapor.town).
 */

export const VAPOR_DIAGRAM_SPEC: DiagramSpec = {
  id: "vapor",
  eyebrow: "VAPOR ARCHITECTURE  ·  vapor.town",
  headerBadge: "SUBSCRIPTION & TASK ROUTER",
  ariaLabel:
    "Vapor architecture showing standalone Terminal, Rex, and Vapor.app entrypoints connecting to vapord Router and Pool Daemon, Pooled Accounts for Claude Code, Codex, and Antigravity, and Lifecycle Plugins",
  width: 960,
  height: 460,
  columns: [
    {
      id: "col-client",
      flex: 0.98,
      cards: [
        {
          id: "pty-client",
          eyebrow: "01 · ENTRYPOINTS",
          title: "Terminal / Rex / Vapor.app",
          subtitle: "Standalone CLI or ⌘⇧V dispatch",
          icon: "terminal",
          subcards: [
            {
              tone: "accent",
              icon: "zap",
              badge: "PTY",
              title: "Zero-Flicker Handover",
              lines: [
                "Wraps claude, codex & agy PTY",
                "Standalone or Rex session/pane",
              ],
            },
            {
              tone: "ok",
              icon: "sync",
              badge: "AUTO",
              title: "Limit Intercept & Status",
              lines: [
                "Rotates lease on 5h / 7d cap",
                "Emits OSC 7501 live task state",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-daemon",
      flex: 1.15,
      cards: [
        {
          id: "vapord",
          eyebrow: "02 · ROUTER & POOL",
          title: "vapord Router Daemon",
          subtitle: "Deterministic router & quota ledger",
          icon: "server",
          accent: true,
          subcards: [
            {
              tone: "accent",
              icon: "layers",
              badge: "ROUTER",
              title: "Ranked Lease & Task Router",
              lines: [
                "Scores headroom, tier & reset ETA",
                "Routes tasks to Rex or local PTY",
              ],
            },
            {
              tone: "ok",
              icon: "graph",
              badge: "PROBES",
              title: "Native Quota Probers",
              lines: [
                "Claude /usage, Codex RPC & agy",
                "Inline Codex reset credit consume",
              ],
            },
            {
              tone: "warn",
              icon: "code",
              badge: "EVENTS",
              title: "WS /v1/events & Control API",
              lines: [
                "Live pool & task diffs to Vapor.app",
                "Exclusive fenced account leases",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-backends",
      flex: 1.05,
      cards: [
        {
          id: "accounts",
          eyebrow: "03 · POOL",
          title: "Pooled Accounts",
          subtitle: "Isolated auth homes & tokens",
          icon: "key",
          rows: [
            { icon: "verified", tone: "ok", label: "Claude Pro / Max", meta: "isolated dir" },
            { icon: "verified", tone: "ok", label: "Codex / ChatGPT", meta: "OAuth + RPC" },
            { icon: "verified", tone: "ok", label: "Antigravity (agy)", meta: "local profile" },
          ],
        },
        {
          id: "plugins",
          eyebrow: "04 · EXTENSIONS",
          title: "Lifecycle Plugins",
          subtitle: "JSON stdin/stdout hook binaries",
          icon: "extensions",
          rows: [
            { icon: "sync", tone: "accent", label: "vapor-plugin-claude-reset", meta: "WKWebView" },
            { icon: "graph", tone: "warn", label: "tokscale", meta: "cost telemetry" },
            { icon: "globe", tone: "ok", label: "vapor-browser", meta: "WKWebView MCP" },
          ],
        },
      ],
    },
  ],
  arrows: [
    {
      from: "pty-client",
      to: "vapord",
      label: "route / lease",
      sublabel: "WS + HTTP",
      tone: "accent",
      bidirectional: true,
    },
    {
      from: "vapord",
      to: "accounts",
      label: "probe",
      tone: "ok",
    },
    {
      from: "vapord",
      to: "plugins",
      label: "actions",
      sublabel: "JSON I/O",
      tone: "warn",
      bidirectional: true,
    },
  ],
  footer: {
    eyebrow: "DESIGN GUARANTEES",
    items: [
      { icon: "lock", tone: "ok", label: "Local-First", detail: "Credentials stay on host" },
      { icon: "shield", tone: "accent", label: "Lease Safety", detail: "No double-spend races" },
      { icon: "terminal", tone: "warn", label: "Standalone or Rex", detail: "Any terminal + Rex pairing" },
      { icon: "verified", tone: "ok", label: "vapor.town", detail: "Open ecosystem specs" },
    ],
  },
};

export const VAPOR_BROWSER_DIAGRAM_SPEC: DiagramSpec = {
  id: "vapor-browser",
  eyebrow: "VAPOR-BROWSER ARCHITECTURE  ·  vapor.town",
  headerBadge: "NATIVE WKWEBVIEW MCP",
  ariaLabel:
    "vapor-browser architecture showing coding agents connecting via local stdio or remote Streamable HTTP MCP to vapor-browser serve and isolated WKWebsiteDataStore profiles",
  width: 960,
  height: 450,
  columns: [
    {
      id: "col-agents",
      flex: 1.05,
      cards: [
        {
          id: "coding-agents",
          eyebrow: "01 · ANY CODING AGENT",
          title: "MCP Clients",
          subtitle: "Claude Code, Codex, Antigravity, OpenCode",
          icon: "terminal",
          subcards: [
            {
              tone: "ok",
              icon: "plug",
              badge: "LOCAL",
              title: "stdio Bridge",
              lines: [
                "vapor-browser mcp -> HTTP /mcp",
                "Cursor, Windsurf, Zed & Goose",
              ],
            },
            {
              tone: "accent",
              icon: "globe",
              badge: "REMOTE",
              title: "Streamable HTTP POST /mcp",
              lines: [
                "Mac, Linux devbox or cloud VM",
                "Tunneled via rex forward / Tailscale",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-server",
      flex: 1.15,
      cards: [
        {
          id: "vb-serve",
          eyebrow: "02 · MACOS DAEMON",
          title: "vapor-browser serve",
          subtitle: "127.0.0.1:7846 · Single native host",
          icon: "server",
          accent: true,
          subcards: [
            {
              tone: "accent",
              icon: "layers",
              badge: "STATE",
              title: "BrowserSessionLedger",
              lines: [
                "Exclusive per-profile session locks",
                "Tab lifecycle & idle cleanup",
              ],
            },
            {
              tone: "ok",
              icon: "eye",
              badge: "A11Y",
              title: "@eN Snapshotter",
              lines: [
                "Compact semantic element refs",
                "Click, fill, eval & screenshot RPC",
              ],
            },
            {
              tone: "warn",
              icon: "key",
              badge: "HUMAN",
              title: "login / show Handoff",
              lines: [
                "Opens visible window for MFA/SSO",
                "Returns to headless once signed in",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-stores",
      flex: 0.95,
      cards: [
        {
          id: "wk-stores",
          eyebrow: "03 · ISOLATED STORES",
          title: "WKWebsiteDataStore",
          subtitle: "Per-profile cookies & IndexedDB",
          icon: "lock",
          subcards: [
            {
              tone: "ok",
              icon: "verified",
              badge: "UUIDv5",
              title: "default / work",
              lines: [
                "Persistent macOS WebKit jar",
                "Zero cross-profile cookie leak",
              ],
            },
            {
              tone: "warn",
              icon: "beaker",
              badge: "UUIDv5",
              title: "staging / personal",
              lines: [
                "Separate localStorage & cache",
              ],
            },
            {
              tone: "accent",
              icon: "shield",
              badge: "POOL",
              title: "claude:<id>",
              lines: [
                "Dedicated Vapor account session",
              ],
            },
          ],
        },
      ],
    },
  ],
  arrows: [
    {
      from: "coding-agents",
      to: "vb-serve",
      label: "POST /mcp",
      sublabel: "JSON-RPC",
      tone: "accent",
      bidirectional: true,
    },
    {
      from: "vb-serve",
      to: "wk-stores",
      label: "WebKit",
      sublabel: "isolated",
      tone: "ok",
      bidirectional: true,
    },
  ],
  footer: {
    eyebrow: "NATIVE WEBVIEW ADVANTAGES",
    items: [
      { icon: "cpu", tone: "ok", label: "No Chrome CDP", detail: "Zero personal profile risk" },
      { icon: "lock", tone: "accent", label: "UUIDv5 Stores", detail: "Strict cookie isolation" },
      { icon: "globe", tone: "warn", label: "Remote Ready", detail: "rex forward & Tailscale" },
      { icon: "eye", tone: "ok", label: "@eN Refs", detail: "Low-token DOM snapshots" },
    ],
  },
};

export const CLAUDE_RESET_DIAGRAM_SPEC: DiagramSpec = {
  id: "claude-reset",
  eyebrow: "VAPOR-PLUGIN-CLAUDE-RESET  ·  vapor.town",
  headerBadge: "TLA+ VERIFIED RESET CLAIM",
  ariaLabel:
    "vapor-plugin-claude-reset 3-step architecture showing vapord cap detection, WKWebView claim with flock journal, and native re-probe to Ready state",
  width: 960,
  height: 455,
  columns: [
    {
      id: "col-step1",
      flex: 0.95,
      cards: [
        {
          id: "step-detect",
          eyebrow: "STEP 1 · TRIGGER",
          title: "vapord Cap Detector",
          subtitle: "Weekly limit >= 98% & > 24h left",
          icon: "graph",
          subcards: [
            {
              tone: "warn",
              icon: "zap",
              badge: "GUARD",
              title: "Eligibility Gate",
              lines: [
                "Weekly usage >= 98% threshold",
                "Remaining window > 24 hours",
              ],
            },
            {
              tone: "accent",
              icon: "code",
              badge: "STDIN",
              title: "PluginActionRequest",
              lines: [
                "action: claim_reset:claude",
                "account_id + expected email",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-step2",
      flex: 1.2,
      cards: [
        {
          id: "step-plugin",
          eyebrow: "STEP 2 · MACOS PLUGIN",
          title: "vapor-plugin-claude-reset",
          subtitle: "Isolated macOS WKWebView executor",
          icon: "sync",
          accent: true,
          subcards: [
            {
              tone: "ok",
              icon: "lock",
              badge: "STORE",
              title: "UUIDv5 StoreId",
              lines: [
                "Deterministic per-account WebKit",
                "Loads claude.ai/settings/usage",
              ],
            },
            {
              tone: "accent",
              icon: "shield",
              badge: "VERIFY",
              title: "Identity & Button Check",
              lines: [
                "Verifies signed-in email matches",
                "Locates \"Reset for free\" control",
              ],
            },
            {
              tone: "warn",
              icon: "verified",
              badge: "FLOCK",
              title: "Atomic Journal Before Click",
              lines: [
                "flock + fsync claim record first",
                "Prevents double-claim on crash",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-step3",
      flex: 0.95,
      cards: [
        {
          id: "step-reprobe",
          eyebrow: "STEP 3 · CONFIRMATION",
          title: "Re-Probe -> Ready",
          subtitle: "Closed-loop quota verification",
          icon: "check",
          subcards: [
            {
              tone: "ok",
              icon: "code",
              badge: "STDOUT",
              title: "Plugin Result",
              lines: [
                "{\"status\":\"submitted\"}",
                "No blind trust of UI click",
              ],
            },
            {
              tone: "ok",
              icon: "terminal",
              badge: "READY",
              title: "Native Usage Re-Probe",
              lines: [
                "vapord runs claude -p /usage",
                "Promotes account back to Ready",
              ],
            },
          ],
        },
      ],
    },
  ],
  arrows: [
    {
      from: "step-detect",
      to: "step-plugin",
      label: "stdin",
      sublabel: "claim_reset",
      tone: "accent",
    },
    {
      from: "step-plugin",
      to: "step-reprobe",
      label: "stdout",
      sublabel: "submitted",
      tone: "ok",
    },
  ],
  footer: {
    eyebrow: "ResetClaim.tla INVARIANTS",
    items: [
      { icon: "shield", tone: "ok", label: "AtMostOneClaim", detail: "flock journal before click" },
      { icon: "lock", tone: "accent", label: "EmailMatchRequired", detail: "Abort on account mismatch" },
      { icon: "sync", tone: "warn", label: "CrashSafeJournal", detail: "fsync precedes DOM click" },
      { icon: "verified", tone: "ok", label: "ProbeBeforeReady", detail: "Verified via /usage probe" },
    ],
  },
};

export const VAPORTOWN_AUTH_DIAGRAM_SPEC: DiagramSpec = {
  id: "vaportown-auth",
  eyebrow: "VAPOR.TOWN AUTH & VERIFICATION  ·  vapor.town",
  headerBadge: "FORMALLY VERIFIED AUTH",
  ariaLabel:
    "vapor.town verification and auth architecture showing Client Passkey and Magic Link connecting to TanStack Start Worker, pure packages/domain state machine, Cloudflare D1, and Email Service",
  width: 960,
  height: 455,
  columns: [
    {
      id: "col-client",
      flex: 0.95,
      cards: [
        {
          id: "auth-client",
          eyebrow: "01 · CLIENT",
          title: "Browser / CLI",
          subtitle: "Passwordless WebAuthn & email",
          icon: "globe",
          subcards: [
            {
              tone: "ok",
              icon: "key",
              badge: "FIDO2",
              title: "Passkey (WebAuthn)",
              lines: [
                "Hardware-backed challenge sign",
                "Origin & RP ID strictly bound",
              ],
            },
            {
              tone: "accent",
              icon: "sparkle",
              badge: "OTP",
              title: "Magic Link",
              lines: [
                "Single-use SHA-256 token hash",
                "Short TTL + IP/UA audit trail",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-worker",
      flex: 1.2,
      cards: [
        {
          id: "auth-worker",
          eyebrow: "02 · EDGE RUNTIME",
          title: "TanStack Start Worker",
          subtitle: "Cloudflare Workers + pure domain core",
          icon: "cpu",
          accent: true,
          subcards: [
            {
              tone: "accent",
              icon: "shield",
              badge: "PURE",
              title: "packages/domain State Machine",
              lines: [
                "Zero I/O pure transition functions",
                "Deterministic token & session rules",
              ],
            },
            {
              tone: "ok",
              icon: "lock",
              badge: "COOKIE",
              title: "Session Issuance",
              lines: [
                "HttpOnly, Secure, SameSite=Lax",
                "Atomic replay & expiry rejection",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-infra",
      flex: 0.95,
      cards: [
        {
          id: "auth-d1",
          eyebrow: "03 · STORAGE",
          title: "Cloudflare D1",
          subtitle: "SQLite edge ledger",
          icon: "server",
          rows: [
            { icon: "key", tone: "ok", label: "passkey_credentials", meta: "sign_count" },
            { icon: "lock", tone: "accent", label: "auth_tokens", meta: "hash + used_at" },
            { icon: "verified", tone: "ok", label: "sessions", meta: "sliding TTL" },
          ],
        },
        {
          id: "auth-email",
          eyebrow: "04 · DELIVERY",
          title: "Email Service",
          subtitle: "Transactional magic link dispatch",
          icon: "rocket",
          rows: [
            { icon: "shield", tone: "warn", label: "DKIM / SPF signed", meta: "outbox" },
          ],
        },
      ],
    },
  ],
  arrows: [
    {
      from: "auth-client",
      to: "auth-worker",
      label: "HTTPS",
      sublabel: "TLS 1.3",
      tone: "accent",
      bidirectional: true,
    },
    {
      from: "auth-worker",
      to: "auth-d1",
      label: "SQL",
      sublabel: "atomic",
      tone: "ok",
      bidirectional: true,
    },
    {
      from: "auth-worker",
      to: "auth-email",
      label: "send",
      tone: "warn",
    },
  ],
  footer: {
    eyebrow: "VERIFICATION LAYERS",
    items: [
      { icon: "book", tone: "accent", label: "TLA+ Model", detail: "Replay & race invariants" },
      { icon: "verified", tone: "ok", label: "Lean 4 Proofs", detail: "Domain transition theorems" },
      { icon: "beaker", tone: "warn", label: "PBT Fuzzing", detail: "Property-based edge cases" },
      { icon: "cpu", tone: "ok", label: "DST Harness", detail: "Deterministic sim testing" },
    ],
  },
};

export const VAPOR_MAC_DIAGRAM_SPEC: DiagramSpec = {
  id: "vapor-mac",
  eyebrow: "VAPOR-MAC & REX DISPATCH  ·  vapor.town",
  headerBadge: "QUICK DISPATCH + POOL ROUTER",
  ariaLabel:
    "Vapor.app v0.2 architecture showing Cmd+Shift+V Quick Dispatch and live Tasks and Pool menu bar connecting to vapord deterministic router and account pool, dispatching into Rex sessions, tabs, and panes or running standalone with Sparkle 2 auto-updates",
  width: 980,
  height: 465,
  columns: [
    {
      id: "col-app",
      flex: 1.12,
      cards: [
        {
          id: "vapor-app",
          eyebrow: "01 · MACOS MENU BAR",
          title: "Vapor.app",
          subtitle: "⌘⇧V Quick Dispatch · Live Tasks & Pool",
          icon: "layers",
          accent: true,
          subcards: [
            {
              tone: "accent",
              icon: "zap",
              badge: "⌘⇧V",
              title: "Quick Dispatch",
              lines: [
                "Dispatch task from any macOS app",
                "1-click jump to live Rex pane",
              ],
            },
            {
              tone: "ok",
              icon: "layers",
              badge: "LIVE",
              title: "Tasks & Pool Popover",
              lines: [
                "OSC 7501 status & quota bars",
                "Active leases, resets & alerts",
              ],
            },
            {
              tone: "warn",
              icon: "rocket",
              badge: "SPARKLE 2",
              title: "Signed .dmg Updates",
              lines: [
                "Notarized app + EdDSA appcast",
                "Background in-place upgrades",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-daemon",
      flex: 1.06,
      cards: [
        {
          id: "vapord",
          eyebrow: "02 · ROUTER & POOL",
          title: "vapord",
          subtitle: "127.0.0.1:7845 · Deterministic Router",
          icon: "server",
          subcards: [
            {
              tone: "accent",
              icon: "cpu",
              badge: "ROUTER",
              title: "Task & Workspace Router",
              lines: [
                "Matches repo -> Rex session/tab",
                "Picks best ready pool account",
              ],
            },
            {
              tone: "ok",
              icon: "graph",
              badge: "POOL",
              title: "Account Pool & Probes",
              lines: [
                "Claude, Codex & Antigravity",
                "Live /usage & inline reset claims",
              ],
            },
            {
              tone: "warn",
              icon: "zap",
              badge: "STREAM",
              title: "WS /v1/events + HTTP",
              lines: [
                "Pushes live tasks & quota diffs",
                "LaunchAgent town.vapor.vapord",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-targets",
      flex: 1.12,
      cards: [
        {
          id: "rex-workspace",
          eyebrow: "03 · PAIRED WORKSPACE",
          title: "Rex Session / Tab / Pane",
          subtitle: "Self-organizing multi-session workspace",
          icon: "terminal",
          rows: [
            { icon: "terminal", tone: "accent", label: "vapor claude | codex", meta: "in-place PTY" },
            { icon: "eye", tone: "ok", label: "OSC 7501 live status", meta: "1-click jump" },
          ],
        },
        {
          id: "standalone-router",
          eyebrow: "04 · STANDALONE ROUTER",
          title: "Any Terminal + Plugins",
          subtitle: "Use Vapor standalone without Rex",
          icon: "plug",
          rows: [
            { icon: "key", tone: "ok", label: "Ghostty / iTerm / tmux", meta: "vapor run" },
            { icon: "extensions", tone: "warn", label: "claude-reset & browser", meta: "JSON hooks" },
          ],
        },
      ],
    },
  ],
  arrows: [
    {
      from: "vapor-app",
      to: "vapord",
      label: "⌘⇧V / WS",
      sublabel: "HTTP /v1/*",
      tone: "accent",
      bidirectional: true,
    },
    {
      from: "vapord",
      to: "rex-workspace",
      label: "dispatch",
      sublabel: "OSC 7501",
      tone: "ok",
      bidirectional: true,
    },
    {
      from: "vapord",
      to: "standalone-router",
      label: "lease RPC",
      sublabel: "standalone",
      tone: "warn",
      bidirectional: true,
    },
  ],
  footer: {
    eyebrow: "VAPOR v0.2 HIGHLIGHTS",
    items: [
      { icon: "zap", tone: "accent", label: "⌘⇧V Dispatch", detail: "Routes tasks into Rex panes" },
      { icon: "terminal", tone: "ok", label: "Standalone Ready", detail: "Works in any terminal" },
      { icon: "rocket", tone: "warn", label: "Signed .dmg", detail: "Sparkle 2 auto-updates" },
      { icon: "lock", tone: "ok", label: "Local-First", detail: "127.0.0.1:7845 loopback" },
    ],
  },
};

export const HOW_VAPOR_WORKS_DIAGRAM_SPEC: DiagramSpec = {
  id: "how-vapor-works",
  eyebrow: "HOW VAPOR WORKS  ·  vapor.town",
  headerBadge: "SUBSCRIPTION & TASK ROUTER",
  ariaLabel:
    "How Vapor works: dispatch tasks with Cmd+Shift+V from Vapor.app or run vapor claude, codex, or agy standalone in any terminal; vapord routes accounts and swaps in-place without losing prompts, and pairs with Rex for live OSC 7501 status and 1-click jump",
  width: 960,
  height: 435,
  columns: [
    {
      id: "col-you",
      flex: 0.98,
      cards: [
        {
          id: "your-terminal",
          eyebrow: "01 · DISPATCH OR CLI",
          title: "Vapor.app or Terminal",
          subtitle: "⌘⇧V Quick Dispatch · vapor claude | codex",
          icon: "terminal",
          subcards: [
            {
              tone: "accent",
              icon: "zap",
              badge: "⌘⇧V",
              title: "Quick Dispatch to Rex",
              lines: [
                "Route tasks into Rex tabs & panes",
                "1-click jump from menu bar",
              ],
            },
            {
              tone: "ok",
              icon: "code",
              badge: "CLI",
              title: "Standalone In Any Terminal",
              lines: [
                "Run in Ghostty, iTerm, tmux or Rex",
                "Same pane, same scrollback",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-handoff",
      flex: 1.15,
      cards: [
        {
          id: "in-place-switch",
          eyebrow: "02 · ROUTER & HANDOFF",
          title: "vapord Routes & Swaps",
          subtitle: "No new tabs · No dropped prompts",
          icon: "sync",
          accent: true,
          subcards: [
            {
              tone: "accent",
              icon: "graph",
              badge: "PICK",
              title: "Choose Best Ready Account",
              lines: [
                "Scores live headroom across pool",
                "Redeems Codex resets before rotating",
              ],
            },
            {
              tone: "ok",
              icon: "verified",
              badge: "SAFE",
              title: "Carry Full Context",
              lines: [
                "Stages transcript & queued prompts",
                "Backs off if original resumes work",
              ],
            },
            {
              tone: "accent",
              icon: "terminal",
              badge: "RESUME",
              title: "Continue In Same Pane",
              lines: [
                "Swaps process behind your terminal",
                "Scrollback & keystrokes stay intact",
              ],
            },
          ],
        },
      ],
    },
    {
      id: "col-pool",
      flex: 1.0,
      cards: [
        {
          id: "account-pool",
          eyebrow: "03 · LOCAL POOL",
          title: "Your Accounts",
          subtitle: "Native dirs · Tokens never leave disk",
          icon: "key",
          rows: [
            { icon: "verified", tone: "ok", label: "Claude Code", meta: "multi-account" },
            { icon: "verified", tone: "ok", label: "Codex CLI", meta: "auto-reset" },
            { icon: "verified", tone: "ok", label: "Antigravity", meta: "isolated profiles" },
          ],
        },
        {
          id: "visibility",
          eyebrow: "04 · LIVE VIEW",
          title: "Vapor.app, TUI & Rex",
          subtitle: "OSC 7501 status & quota bars",
          icon: "layers",
          rows: [
            { icon: "layers", tone: "accent", label: "Vapor.app (.dmg)", meta: "Tasks & Pool" },
            { icon: "globe", tone: "ok", label: "Rex Desktop & iOS", meta: "1-click jump" },
          ],
        },
      ],
    },
  ],
  arrows: [
    {
      from: "your-terminal",
      to: "in-place-switch",
      label: "Dispatch / cap",
      sublabel: "auto-route",
      tone: "warn",
    },
    {
      from: "in-place-switch",
      to: "account-pool",
      label: "Select",
      sublabel: "best quota",
      tone: "accent",
      bidirectional: true,
    },
    {
      from: "in-place-switch",
      to: "visibility",
      label: "OSC 7501",
      tone: "ok",
    },
  ],
  footer: {
    eyebrow: "BUILT-IN GUARANTEES",
    items: [
      { icon: "verified", tone: "ok", label: "Never kills live work", detail: "Backs off if original recovers" },
      { icon: "key", tone: "accent", label: "Local credentials only", detail: "Never reads or sends tokens" },
      { icon: "terminal", tone: "ok", label: "Standalone or Rex", detail: "Works in any terminal + Rex" },
    ],
  },
};

export const DIAGRAM_CATALOG = {
  "how-vapor-works": HOW_VAPOR_WORKS_DIAGRAM_SPEC,
  vapor: VAPOR_DIAGRAM_SPEC,
  "vapor-mac": VAPOR_MAC_DIAGRAM_SPEC,
  "vapor-browser": VAPOR_BROWSER_DIAGRAM_SPEC,
  "claude-reset": CLAUDE_RESET_DIAGRAM_SPEC,
  "vaportown-auth": VAPORTOWN_AUTH_DIAGRAM_SPEC,
} as const satisfies Record<string, DiagramSpec>;

export type CatalogDiagramId = keyof typeof DIAGRAM_CATALOG;

export const CATALOG_IDS: readonly CatalogDiagramId[] = Object.keys(
  DIAGRAM_CATALOG,
) as CatalogDiagramId[];
