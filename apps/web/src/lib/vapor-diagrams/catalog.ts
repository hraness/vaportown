// Source: https://github.com/hraness/vapor-diagrams (src/catalog.ts)
import type { DiagramSpec } from "./types";

/**
 * Built-in canonical Vapor ecosystem architecture diagrams (https://vapor.town).
 */

export const VAPOR_DIAGRAM_SPEC: DiagramSpec = {
  id: "vapor",
  eyebrow: "VAPOR ARCHITECTURE  ·  vapor.town",
  headerBadge: "MULTI-ACCOUNT POOL ENGINE",
  ariaLabel:
    "Vapor architecture showing Terminal and Rex PTY wrapper connecting to vapord Pool Coordinator, Pooled Accounts, and Lifecycle Plugins",
  width: 960,
  height: 440,
  columns: [
    {
      id: "col-client",
      flex: 0.95,
      cards: [
        {
          id: "pty-client",
          eyebrow: "01 · FRONTEND",
          title: "Terminal / Rex",
          subtitle: "In-place PTY wrapper (vapor run)",
          icon: "terminal",
          subcards: [
            {
              tone: "accent",
              icon: "zap",
              badge: "PTY",
              title: "Zero-Flicker Handover",
              lines: [
                "Wraps claude, codex & agents",
                "Transparent stdin/stdout pipe",
              ],
            },
            {
              tone: "ok",
              icon: "sync",
              badge: "AUTO",
              title: "Limit Intercept",
              lines: [
                "Detects 429 / weekly quota cap",
                "Rotates lease & resumes session",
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
          eyebrow: "02 · COORDINATOR",
          title: "vapord Pool Daemon",
          subtitle: "Local Unix socket & quota orchestrator",
          icon: "server",
          accent: true,
          subcards: [
            {
              tone: "accent",
              icon: "layers",
              badge: "LEDGER",
              title: "Ranked Lease Ledger",
              lines: [
                "Scores headroom, tier & reset ETA",
                "Exclusive per-session account lease",
              ],
            },
            {
              tone: "ok",
              icon: "graph",
              badge: "PROBES",
              title: "Native Quota Probers",
              lines: [
                "claude -p /usage & OAuth usage API",
                "Inline Codex reset credit consume",
              ],
            },
            {
              tone: "warn",
              icon: "code",
              badge: "CODEX",
              title: "account/rateLimitResetCredit",
              lines: [
                "Inline /consume RPC on cap hit",
                "Immediate re-probe -> Ready state",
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
      label: "lease RPC",
      sublabel: "unix sock",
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
      { icon: "plug", tone: "warn", label: "Composable", detail: "Unix stdin/stdout plugins" },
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

export const HOW_VAPOR_WORKS_DIAGRAM_SPEC: DiagramSpec = {
  id: "how-vapor-works",
  eyebrow: "HOW VAPOR WORKS  ·  vapor.town",
  headerBadge: "SEAMLESS SESSION CONTINUITY",
  ariaLabel:
    "How Vapor works: you run an AI coding agent in your terminal; when one account hits a quota limit, Vapor picks the next ready account, hands off your conversation and queued prompts, and resumes in the same pane",
  width: 960,
  height: 430,
  columns: [
    {
      id: "col-you",
      flex: 0.95,
      cards: [
        {
          id: "your-terminal",
          eyebrow: "01 · YOUR TERMINAL",
          title: "Run Your Agent",
          subtitle: "vapor claude · vapor codex · vapor agy",
          icon: "terminal",
          subcards: [
            {
              tone: "ok",
              icon: "code",
              badge: "NORMAL",
              title: "Work As Usual",
              lines: [
                "Type, edit, and queue prompts",
                "Same pane, same scrollback",
              ],
            },
            {
              tone: "warn",
              icon: "zap",
              badge: "CAP HIT",
              title: "Quota Wall Reached",
              lines: [
                "5-hour or weekly limit hits mid-task",
                "Vapor steps in automatically",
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
          eyebrow: "02 · AUTOMATIC HANDOFF",
          title: "Vapor Swaps In-Place",
          subtitle: "No new tabs · No dropped prompts",
          icon: "sync",
          accent: true,
          subcards: [
            {
              tone: "accent",
              icon: "graph",
              badge: "PICK",
              title: "Choose Ready Account",
              lines: [
                "Checks live headroom across your pool",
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
          title: "Pool TUI & Rex",
          subtitle: "See headroom & reset timers",
          icon: "layers",
          rows: [
            { icon: "graph", tone: "accent", label: "vapor TUI", meta: "Rex & Ghostty" },
            { icon: "globe", tone: "ok", label: "Desktop & iOS", meta: "live status" },
          ],
        },
      ],
    },
  ],
  arrows: [
    {
      from: "your-terminal",
      to: "in-place-switch",
      label: "Limit hit",
      sublabel: "auto-detect",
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
      label: "Status",
      tone: "ok",
    },
  ],
  footer: {
    eyebrow: "BUILT-IN GUARANTEES",
    items: [
      { icon: "verified", tone: "ok", label: "Never kills live work", detail: "Backs off if original recovers" },
      { icon: "key", tone: "accent", label: "Local credentials only", detail: "Never reads or sends tokens" },
      { icon: "terminal", tone: "ok", label: "Zero lost prompts", detail: "Queued input survives handoff" },
    ],
  },
};

export const DIAGRAM_CATALOG = {
  "how-vapor-works": HOW_VAPOR_WORKS_DIAGRAM_SPEC,
  vapor: VAPOR_DIAGRAM_SPEC,
  "vapor-browser": VAPOR_BROWSER_DIAGRAM_SPEC,
  "claude-reset": CLAUDE_RESET_DIAGRAM_SPEC,
  "vaportown-auth": VAPORTOWN_AUTH_DIAGRAM_SPEC,
} as const satisfies Record<string, DiagramSpec>;

export type CatalogDiagramId = keyof typeof DIAGRAM_CATALOG;

export const CATALOG_IDS: readonly CatalogDiagramId[] = Object.keys(
  DIAGRAM_CATALOG,
) as CatalogDiagramId[];
