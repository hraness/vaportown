import type { DocPage, SiteMeta } from "@vaportown/contracts";

export const SITE_META: SiteMeta = {
  name: "VAPOR.TOWN",
  domain: "vapor.town",
  url: "https://vapor.town",
  repoUrl: "https://github.com/hraness/vapor",
  tagline: "Dispatch coding agents. Never stall on a quota wall.",
  description:
    "Source-available Rex task dispatcher, macOS menu bar companion, and in-place subscription router for Claude Code, Codex, and Antigravity.",
  licenseLabel: "FSL-1.1-MIT",
};

export const DOC_GROUPS: readonly DocPage["group"][] = [
  "Overview",
  "Architecture",
  "Operations",
];

export interface DocNavItem {
  readonly slug: string;
  readonly path: string;
  readonly navLabel: string;
  readonly group: DocPage["group"];
  readonly title: string;
  readonly description: string;
}

export const DOC_NAV_ITEMS: readonly DocNavItem[] = [
  {
    slug: "getting-started",
    path: "/docs/getting-started",
    navLabel: "Getting Started",
    group: "Overview",
    title: "Getting Started with Vapor",
    description:
      "Install Vapor.app or the vapor/vapord CLI, import local sign-ins, and dispatch tasks into Rex or wrap sessions standalone.",
  },
  {
    slug: "rex-task-dispatch",
    path: "/docs/rex-task-dispatch",
    navLabel: "Rex Task Dispatch",
    group: "Architecture",
    title: "Self-Organizing Rex Task Dispatch",
    description:
      "Deterministic project, window bucket, and 2-pane split routing in Rex—plus standalone subscription router mode.",
  },
  {
    slug: "in-place-rotation",
    path: "/docs/in-place-rotation",
    navLabel: "In-Place Rotation",
    group: "Architecture",
    title: "In-Place PTY Account Rotation",
    description:
      "How vapor-core orchestrates a safe 7-phase PTY handoff without dropping queued prompts or jumping your Rex pane.",
  },
  {
    slug: "pool-and-rex",
    path: "/docs/pool-and-rex",
    navLabel: "Pool Daemon & Rex",
    group: "Architecture",
    title: "Shared Pool Daemon & Rex Integration",
    description:
      "Run vapord across machines over HTTP, WebSocket, or Unix sockets with Kitty Graphics TUI and OSC 7501 status.",
  },
  {
    slug: "plugins",
    path: "/docs/plugins",
    navLabel: "Lifecycle Plugins",
    group: "Operations",
    title: "Lifecycle Hooks & Capability Plugins",
    description:
      "Extend Vapor with plugin.toml hooks for notifications, usage syncing, and automated reset claims.",
  },
];
