import type { DocPage, SiteMeta } from "@vaportown/contracts";

export const SITE_META: SiteMeta = {
  name: "VAPOR.TOWN",
  domain: "vapor.town",
  url: "https://vapor.town",
  repoUrl: "https://github.com/vaportown/vapor",
  tagline:
    "Send coding agents a task from your menu bar. Keep working when a subscription hits its limit.",
  description:
    "Vapor is a free macOS menu bar app, desktop session browser, and cross-platform CLI for Claude Code, Codex, and Antigravity. It launches each agent on your least-used subscription, rotates in the same terminal pane at a limit, claims banked resets, and isolates agent web profiles.",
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
  readonly mdPath: string;
  readonly navLabel: string;
  readonly group: DocPage["group"];
  readonly title: string;
  readonly description: string;
}

function item(
  slug: string,
  navLabel: string,
  group: DocPage["group"],
  title: string,
  description: string,
): DocNavItem {
  return {
    slug,
    path: `/docs/${slug}`,
    mdPath: `/docs/${slug}.md`,
    navLabel,
    group,
    title,
    description,
  };
}

/** Mirrors DOC_PAGES in ./docs.ts without its bodies, so the shell stays small. */
export const DOC_NAV_ITEMS: readonly DocNavItem[] = [
  item(
    "getting-started",
    "Getting started",
    "Overview",
    "Getting started with Vapor",
    "Install Vapor for Mac or the CLI, import your accounts, and launch an agent that rotates at a limit.",
  ),
  item(
    "mac-app",
    "Vapor for Mac",
    "Overview",
    "Vapor for Mac",
    "Dispatch tasks with ⌘⇧V, manage sessions in the full ⌘O window, watch subscription meters, and claim resets.",
  ),
  item(
    "vapor-browser",
    "Vapor Browser",
    "Overview",
    "Vapor Browser",
    "Isolated WebKit profiles for your agents, human two-factor handoffs, workflow teaching, and standalone browsing.",
  ),
  item(
    "in-place-rotation",
    "Switching at a limit",
    "Architecture",
    "What happens at a 5-hour or weekly limit",
    "How Vapor detects a quota stop, selects the next subscription, and hands off context in the same pane.",
  ),
  item(
    "rex-task-dispatch",
    "Sending tasks",
    "Architecture",
    "Sending tasks into Rex",
    "How tasks tile into 2×2 Rex panes, reuse exited panes, and follow routing.toml rules or plugins.",
  ),
  item(
    "reset-claiming",
    "Reset claiming",
    "Operations",
    "Claiming earned resets",
    "Redeem banked Codex resets automatically and claim eligible Claude resets in one click.",
  ),
  item(
    "pool-and-rex",
    "Accounts & local service",
    "Operations",
    "Accounts and the local service",
    "Manage subscriptions with vapord, inspect vendor usage probes, and tunnel pools across two hosts.",
  ),
  item(
    "plugins",
    "Plugins",
    "Operations",
    "Plugins",
    "Scaffold, hot-reload, and test JSON hooks and capability plugins in ~/.config/vapor/plugins/.",
  ),
  item(
    "cloud-relay",
    "Cloud Relay & iOS (Pro)",
    "Operations",
    "Multi-machine Cloud Relay and Vapor for iOS",
    "Link Macs, Linux hosts, and iPhone over outbound Cloud Relay with managed SQLite-to-D1 sync.",
  ),
  item(
    "faq",
    "Common questions",
    "Operations",
    "Common questions",
    "Pricing, vendor terms, credential storage, terminal compatibility, iOS pairing, and platform support.",
  ),
];
