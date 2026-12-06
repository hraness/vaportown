import type { DocPage, SiteMeta } from "@vaportown/contracts";

export const SITE_META: SiteMeta = {
  name: "VAPOR.TOWN",
  domain: "vapor.town",
  url: "https://vapor.town",
  repoUrl: "https://github.com/vaportown/vapor",
  tagline:
    "Send coding agents a task from your menu bar. Keep working when a subscription hits its limit.",
  description:
    "Vapor is a free Mac menu bar app and CLI for Claude Code, Codex and Antigravity. It starts each agent on the subscription with the most room, continues in the same terminal pane on another when one hits its limit, claims earned resets, and includes a browser your agents share.",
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

function item(
  slug: string,
  navLabel: string,
  group: DocPage["group"],
  title: string,
  description: string,
): DocNavItem {
  return { slug, path: `/docs/${slug}`, navLabel, group, title, description };
}

/** Mirrors DOC_PAGES in ./docs.ts without its bodies, so the shell stays small. */
export const DOC_NAV_ITEMS: readonly DocNavItem[] = [
  item(
    "getting-started",
    "Getting Started",
    "Overview",
    "Getting Started with Vapor",
    "Install the Mac menu bar app or the CLI and start an agent that switches subscriptions at a limit.",
  ),
  item(
    "mac-app",
    "Mac Menu Bar App",
    "Overview",
    "The Mac Menu Bar App",
    "Send tasks with ⌘⇧V, watch usage for every subscription, add accounts and claim resets.",
  ),
  item(
    "vapor-browser",
    "Vapor Browser",
    "Overview",
    "Vapor Browser",
    "A browser your agents share: sign in once per site and take over when a site needs a human.",
  ),
  item(
    "in-place-rotation",
    "Switching at a Limit",
    "Architecture",
    "What Happens at a 5-Hour or Weekly Limit",
    "How Vapor notices a limit, picks the next subscription and continues in the same pane.",
  ),
  item(
    "reset-claiming",
    "Reset Claiming",
    "Architecture",
    "Claiming Earned Resets",
    "Codex resets are used automatically; Claude resets take one click.",
  ),
  item(
    "rex-task-dispatch",
    "Sending Tasks",
    "Architecture",
    "Sending Tasks into Rex",
    "How a task becomes an agent in its own Rex pane, and how to change where tasks go.",
  ),
  item(
    "pool-and-rex",
    "Accounts & the Local Service",
    "Operations",
    "Accounts and the Local Service",
    "Account commands, where usage numbers come from, and sharing one list between two machines.",
  ),
  item(
    "plugins",
    "Plugins",
    "Operations",
    "Plugins",
    "Run your own program on a limit or a switch, or choose accounts in code.",
  ),
  item(
    "cloud-relay",
    "Several Machines (Pro)",
    "Operations",
    "Several Machines with Cloud Relay",
    "Vapor Pro links your machines through vapor.town. $10 a month.",
  ),
  item(
    "faq",
    "Questions",
    "Operations",
    "Common Questions",
    "Is it free, is it allowed, where do sign-ins go, what works without Rex.",
  ),
];
