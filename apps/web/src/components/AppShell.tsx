import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  SiteHeader,
  ToastProvider,
  useGlobalShortcuts,
  useToast,
  type CommandItem,
  type HeaderNavDropdown,
  type ShortcutHandlerBinding,
} from "@vaportown/ui";
import { BLOG_NAV_ITEMS } from "../data/blog/manifest";
import { DOC_NAV_ITEMS, SITE_META } from "../data/doc-nav";

const CommandMenu = lazy(() =>
  import("@vaportown/ui/CommandMenu").then((m) => ({ default: m.CommandMenu })),
);
const ShortcutCheatsheet = lazy(() =>
  import("@vaportown/ui/ShortcutCheatsheet").then((m) => ({
    default: m.ShortcutCheatsheet,
  })),
);
import { trackPageView } from "../lib/analytics";
import {
  CANONICAL_VAPOR_ICON_PARAMS,
} from "../lib/vapor-icon";
import { CoastalWorld } from "./CoastalWorld";
import { VaporIconMark } from "./VaporMark";

const INSTALL_CMD =
  "curl -fsSL https://raw.githubusercontent.com/vaportown/vapor/main/scripts/install.sh | sh";

const ROUTE_PAGE_TITLES: Readonly<Record<string, { readonly title: string; readonly description: string }>> = {
  "/": {
    title: "Vapor · Keep coding agents running across every subscription",
    description:
      "Vapor pools Claude Code, Codex, and Antigravity across your subscriptions, rotates live in the same terminal pane at quota limits, and isolates agent browsing.",
  },
  "/harness": {
    title: "Vapor CLI · Vapor",
    description:
      "Wrap claude, codex, or agy in Ghostty, Rex, iTerm2, tmux, or SSH. Vapor picks your least-used login and swaps stalled sessions in place.",
  },
  "/app": {
    title: "Vapor for Mac and iOS · Vapor",
    description:
      "Send tasks from the macOS menu bar, review active panes in one desktop window, and get push alerts on iPhone when an agent needs input.",
  },
  "/browser": {
    title: "Vapor Browser · Vapor",
    description:
      "Sign in once per named WebKit profile on your Mac. Claude Code, Codex, and Antigravity reuse that session, hand you 2FA prompts, and skip Chrome.",
  },
  "/compare": {
    title: "Compare Vapor · Vapor",
    description:
      "See how Vapor compares with account switchers, multi-agent workspaces like Conductor, terminals like Rex, and Chrome MCP setups.",
  },
  "/pricing": {
    title: "Plans and pricing · Vapor",
    description:
      "Local subscription pooling, in-place rotation, and Vapor Browser cost nothing. Upgrade to Vapor Pro for multi-host Cloud Relay and iPhone push alerts.",
  },
  "/studio": {
    title: "Vapor Studio · Vapor",
    description:
      "Browse the macOS and iOS apps, terminal router, agent browser, usage ledger, generative music desk, and procedural icon geometry in one place.",
  },
  "/forum": {
    title: "Vapor Forum (Preview) · Vapor",
    description:
      "Vapor Forum stores project channels, conflict-free task claims, and architectural decisions in local SQLite so concurrent agents stop duplicating work.",
  },
  "/download": {
    title: "Download and install · Vapor",
    description:
      "Run the installer for macOS 14+ or Linux, start the local background daemon, and pull in your Claude Code, Codex, and Antigravity logins.",
  },
  "/buildlog": {
    title: "Building Vapor · Vapor",
    description:
      "Chronological multi-repository build chronicle, verification ratchets, and measured prompt-to-merge evidence across the Vapor suite.",
  },
  "/auth": {
    title: "Sign in · Vapor",
    description:
      "Sign in with a single-use email link to manage your Vapor Pro subscription, Cloud Relay hosts, and paired devices.",
  },
  "/auth/verify": {
    title: "Verify sign-in · Vapor",
    description:
      "Verify your single-use Vapor email sign-in link to access account billing and paired hosts.",
  },
  "/account": {
    title: "Account and devices · Vapor",
    description:
      "Manage your Vapor Pro billing status, paired macOS and Linux hosts, and connected iOS devices.",
  },
  "/device": {
    title: "Approve device pairing · Vapor",
    description:
      "Verify an 8-character pairing code to connect Vapor for Mac, Vapor for iOS, or the Vapor CLI to your Cloud Relay account.",
  },
};

function AppShellInner({ children }: { readonly children: ReactNode }) {
  const { pathname, hash } = useRouterState({
    select: (s) => ({
      pathname: s.location.pathname,
      hash: s.location.hash,
    }),
  });
  const navigate = useNavigate();
  const toast = useToast();
  const footerContent = useRef<HTMLDivElement>(null);
  const showCoastalWorld = pathname === "/";

  const [cmdOpen, setCmdOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    trackPageView(pathname);
    if (pathname === "/blog" || pathname.startsWith("/blog/")) return;
    let nextMeta = ROUTE_PAGE_TITLES[pathname];
    if (!nextMeta && (pathname === "/docs" || pathname.startsWith("/docs/"))) {
      const slug = pathname === "/docs" ? "getting-started" : pathname.slice("/docs/".length);
      const doc = DOC_NAV_ITEMS.find((item) => item.slug === slug);
      nextMeta = doc
        ? { title: `${doc.title} · Vapor`, description: doc.description }
        : { title: "Guide not found · Vapor", description: "Browse Vapor documentation and guides." };
    }
    if (nextMeta) {
      document.title = nextMeta.title;
      const descEl = document.querySelector('meta[name="description"]');
      if (descEl) descEl.setAttribute("content", nextMeta.description);
    }
  }, [pathname]);

  // Site-wide anchor autoscroll convention:
  // Handles initial load with #hash, cross-route /page#hash navigation, and hashchange.
  useEffect(() => {
    const scrollToTarget = (rawHash: string) => {
      const cleanId = decodeURIComponent(rawHash.replace(/^#/, ""));
      if (!cleanId) return false;
      const el = document.getElementById(cleanId);
      if (!el) return false;
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      el.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "start",
      });
      return true;
    };

    const activeHash = hash || window.location.hash;
    let rafId = 0;
    let timerId = 0;

    if (activeHash) {
      rafId = window.requestAnimationFrame(() => {
        if (!scrollToTarget(activeHash)) {
          timerId = window.setTimeout(() => {
            scrollToTarget(activeHash);
          }, 120);
        }
      });
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    }

    const onHashChange = () => {
      if (window.location.hash) {
        scrollToTarget(window.location.hash);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [pathname, hash]);

  function go(href: string) {
    if (
      href === "/music" ||
      href.startsWith("http://") ||
      href.startsWith("https://") ||
      href.endsWith(".md") ||
      href.endsWith(".txt") ||
      href.endsWith(".xml") ||
      href.startsWith("/api/")
    ) {
      window.location.assign(href);
      return;
    }
    const [rawPath, rawHash] = href.split("#");
    const targetPath = rawPath || pathname;
    if (rawHash) {
      void navigate({ to: targetPath, hash: rawHash });
      return;
    }
    void navigate({ to: targetPath });
  }

  async function copyText(text: string, title: string, description?: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.push({ title, description, tone: "ok" });
    } catch {
      toast.push({
        title: "Clipboard unavailable",
        description: "Copy manually from the terminal block.",
        tone: "warn",
      });
    }
  }

  const shortcutBindings: readonly ShortcutHandlerBinding[] = useMemo(
    () => [
      {
        id: "open-command-palette",
        keys: "mod+k",
        label: "Open command palette",
        group: "Global",
        allowInInput: true,
        onTrigger: () => setCmdOpen((open) => !open),
      },
      {
        id: "quick-search",
        keys: "/",
        label: "Quick search",
        group: "Global",
        onTrigger: () => setCmdOpen(true),
      },
      {
        id: "open-shortcuts",
        keys: "?",
        label: "Show keyboard shortcuts",
        group: "Global",
        onTrigger: () => setShortcutsOpen((open) => !open),
      },
      {
        id: "go-home",
        keys: "g h",
        label: "Go to index",
        group: "Navigation",
        onTrigger: () => go("/"),
      },
      {
        id: "go-docs",
        keys: "g d",
        label: "Go to documentation",
        group: "Navigation",
        onTrigger: () => go("/docs/getting-started"),
      },
      {
        id: "go-buildlog",
        keys: "g b",
        label: "Go to buildlog",
        group: "Navigation",
        onTrigger: () => go("/buildlog"),
      },
      {
        id: "go-blog",
        keys: "g e",
        label: "Go to engineering blog",
        group: "Navigation",
        onTrigger: () => go("/blog"),
      },
      {
        id: "go-harness",
        keys: "g r",
        label: "Go to the CLI",
        group: "Navigation",
        onTrigger: () => go("/harness"),
      },
      {
        id: "go-app",
        keys: "g a",
        label: "Go to the app",
        group: "Navigation",
        onTrigger: () => go("/app"),
      },
      {
        id: "go-browser",
        keys: "g w",
        label: "Go to Vapor Browser",
        group: "Navigation",
        onTrigger: () => go("/browser"),
      },
      {
        id: "go-studio",
        keys: "g s",
        label: "Go to Vapor Studio",
        group: "Navigation",
        onTrigger: () => go("/studio"),
      },
      {
        id: "go-download",
        keys: "g i",
        label: "Go to download",
        group: "Navigation",
        onTrigger: () => go("/download"),
      },
    ],
    [],
  );

  useGlobalShortcuts(shortcutBindings);

  const dropdowns: readonly HeaderNavDropdown[] = useMemo(
    () => [
      {
        id: "docs-dd",
        label: "Docs",
        active: pathname === "/docs" || pathname.startsWith("/docs/"),
        groups: [
          {
            id: "vapor-docs",
            title: "Documentation",
            items: DOC_NAV_ITEMS.map((doc) => ({
              id: `doc-${doc.slug}`,
              label: doc.navLabel,
              description: doc.group,
              href: doc.path,
            })),
          },
          {
            id: "machine-docs",
            title: "Machine-readable",
            items: [
              {
                id: "llms-txt",
                label: "/llms.txt",
                description: "Index of all raw Markdown pages",
                href: "/llms.txt",
              },
            ],
          },
        ],
      },
    ],
    [pathname],
  );

  const commandItems: readonly CommandItem[] = useMemo(
    () => [
      {
        id: "cmd-home",
        label: "Home",
        description: "Pool AI subscriptions, rotate stalled agents in place, and share web sign-ins",
        group: "Pages",
        shortcut: "g h",
        keywords: ["home", "landing", "vapor"],
        onSelect: () => go("/"),
      },
      {
        id: "cmd-harness",
        label: "Vapor CLI (/harness)",
        description: "Rotate rate-limited agents live in the same terminal pane on Mac and Linux",
        group: "Pages",
        shortcut: "g r",
        keywords: ["cli", "harness", "router", "subscriptions", "accounts", "limit", "terminal", "linux", "vapord"],
        onSelect: () => go("/harness"),
      },
      {
        id: "cmd-app",
        label: "Vapor App (/app)",
        description: "Dispatch and unblock coding agents from the Mac menu bar, ⌘O window, and iPhone",
        group: "Pages",
        shortcut: "g a",
        keywords: ["mac", "ios", "iphone", "menu bar", "app", "dispatch", "rex", "routing.toml", "vapor.app"],
        onSelect: () => go("/app"),
      },
      {
        id: "cmd-studio",
        label: "Vapor Studio (/studio)",
        description: "Every app, CLI, browser, usage ledger, music desk, and icon study in Vapor",
        group: "Pages",
        shortcut: "g s",
        keywords: ["studio", "suite", "products", "music", "forum", "browser", "trail"],
        onSelect: () => go("/studio"),
      },
      {
        id: "cmd-forum",
        label: "Vapor Forum (/forum)",
        description: "Project channels, conflict-free task claims, and shared decisions for parallel agents",
        group: "Pages",
        keywords: ["forum", "board", "agents", "sqlite", "d1", "sync", "plugins"],
        onSelect: () => go("/forum"),
      },
      {
        id: "cmd-music",
        label: "Vapor Music (/music)",
        description: "Play a live score, guide the ensemble, and export MIDI",
        group: "Pages",
        keywords: ["listen", "music", "score", "audio", "midi"],
        onSelect: () => go("/music"),
      },
      {
        id: "cmd-browser",
        label: "Vapor Browser (/browser)",
        description: "Share one web sign-in across every coding agent outside personal Chrome",
        group: "Pages",
        shortcut: "g w",
        keywords: ["browser", "webkit", "mcp", "profiles", "chrome", "handoff", "vapor-browser"],
        onSelect: () => go("/browser"),
      },
      {
        id: "cmd-compare",
        label: "Compare (/compare)",
        description: "Where Vapor fits next to account switchers, agent workspaces, and Chrome setups",
        group: "Pages",
        keywords: ["compare", "alternatives", "versus", "claude-swap", "conductor", "codexbar"],
        onSelect: () => go("/compare"),
      },
      {
        id: "cmd-buildlog",
        label: "Buildlog (/buildlog)",
        description: "Chronological multi-repo build chronicle and swimlane",
        group: "Pages",
        shortcut: "g b",
        keywords: ["buildlog", "timeline", "commits", "waves", "history", "repos"],
        onSelect: () => go("/buildlog"),
      },
      {
        id: "cmd-blog",
        label: "Engineering blog (/blog)",
        description: "Deep dives on verification, live terminal handoffs, agent browsers, and token economics",
        group: "Pages",
        shortcut: "g e",
        keywords: ["blog", "essays", "engineering", "writing", "tla", "rex", "browser", "trail"],
        onSelect: () => go("/blog"),
      },
      ...BLOG_NAV_ITEMS.filter((post) => post.indexable).map((post) => ({
        id: `cmd-blog-${post.slug}`,
        label: post.title,
        description: `${post.category} · /blog/${post.slug}`,
        group: "Engineering blog",
        keywords: [post.slug, post.category, post.dek],
        onSelect: () => go(`/blog/${post.slug}`),
      })),
      {
        id: "cmd-pricing",
        label: "Pricing (/pricing)",
        description: "Free on one machine; Vapor Pro for several",
        group: "Pages",
        keywords: ["pricing", "subscription", "pro"],
        onSelect: () => go("/pricing"),
      },
      {
        id: "cmd-account",
        label: "Account (/account)",
        description: "Manage billing and connected devices",
        group: "Pages",
        keywords: ["account", "billing", "pair", "device"],
        onSelect: () => go("/account"),
      },
      {
        id: "cmd-download",
        label: "Download (/download)",
        description: "Install the Mac app, the CLI, or Vapor Browser",
        group: "Pages",
        shortcut: "g i",
        keywords: ["download", "install", "dmg", "cargo"],
        onSelect: () => go("/download"),
      },
      ...DOC_NAV_ITEMS.map((doc) => ({
        id: `cmd-doc-${doc.slug}`,
        label: doc.title,
        description: `${doc.group} · ${doc.path}`,
        group: "Documentation",
        keywords: [doc.slug, doc.navLabel, doc.group, doc.description],
        onSelect: () => go(doc.path),
      })),
      {
        id: "cmd-copy-install",
        label: "Copy Vapor install command",
        description: INSTALL_CMD,
        group: "Actions",
        glyph: "copy",
        keywords: ["curl", "install", "cli", "setup"],
        onSelect: () =>
          void copyText(
            INSTALL_CMD,
            "Install command copied",
            "Run in macOS ARM64 or Linux shell.",
          ),
      },
      {
        id: "cmd-shortcuts",
        label: "Show keyboard shortcuts",
        description: "Global keybindings and Vim chords",
        group: "Actions",
        glyph: "keyboard",
        shortcut: "?",
        keywords: ["keys", "hotkeys", "help"],
        onSelect: () => setShortcutsOpen(true),
      },
      {
        id: "cmd-github",
        label: "Open github.com/vaportown/vapor",
        description: "Source code, CLI releases, and plugins",
        group: "Endpoints",
        glyph: "external",
        keywords: ["git", "source", "rust"],
        onSelect: () =>
          window.open(SITE_META.repoUrl, "_blank", "noopener,noreferrer"),
      },
    ],
    [],
  );

  return (
    <>
      <SiteHeader
        brandName="Vapor"
        brandMark={
          <VaporIconMark params={CANONICAL_VAPOR_ICON_PARAMS} size={26} />
        }
        onBrandClick={() => go("/")}
        links={[
          {
            id: "nav-app",
            label: "App",
            href: "/app",
            active: pathname === "/app",
          },
          {
            id: "nav-cli",
            label: "CLI",
            href: "/harness",
            active: pathname === "/harness",
          },
          {
            id: "nav-browser",
            label: "Browser",
            href: "/browser",
            active: pathname === "/browser",
          },
          {
            id: "nav-studio",
            label: "Studio",
            href: "/studio",
            active: pathname === "/studio" || pathname === "/forum",
          },
          {
            id: "nav-blog",
            label: "Blog",
            href: "/blog",
            active: pathname === "/blog" || pathname.startsWith("/blog/"),
          },
          {
            id: "nav-pricing",
            label: "Pricing",
            href: "/pricing",
            active: pathname === "/pricing",
          },
        ]}
        dropdowns={dropdowns}
        onNavigate={go}
        onOpenCommandPalette={() => setCmdOpen(true)}
        mobileActions={[{ id: "download", label: "Download", href: "/download" }]}
        auxContent={
          <button
            type="button"
            className="sl-pill-cta"
            onClick={() => go("/download")}
          >
            <span>Download</span>
          </button>
        }
      />

      <main>{children}</main>

      <footer className="sl-footer-wrap" data-world={showCoastalWorld || undefined}>
        {showCoastalWorld && <CoastalWorld footer={footerContent} />}
        <div className="sl-footer-content" ref={footerContent}>
          <div className="sl-footer-bar">
            <span className="sl-footer-brand">
              <VaporIconMark params={CANONICAL_VAPOR_ICON_PARAMS} size={20} />
              <span>Vapor · vaportown © 2026</span>
            </span>
            <nav className="sl-footer-links" aria-label="Footer navigation">
              {([
                ["Studio", "/studio"],
                ["Blog", "/blog"],
                ["Docs", "/docs/getting-started"],
                ["Compare", "/compare"],
                ["Buildlog", "/buildlog"],
                ["Pricing", "/pricing"],
                ["Account", "/account"],
              ] as const).map(([label, href]) => (
                <a
                  key={href}
                  href={href}
                  onClick={(event) => {
                    event.preventDefault();
                    go(href);
                  }}
                >
                  {label}
                </a>
              ))}
              <a href={SITE_META.repoUrl} target="_blank" rel="noreferrer">
                GitHub ↗
              </a>
            </nav>
          </div>
        </div>
      </footer>

      {cmdOpen && (
        <Suspense fallback={null}>
          <CommandMenu
            isOpen={cmdOpen}
            onOpenChange={setCmdOpen}
            items={commandItems}
          />
        </Suspense>
      )}

      {shortcutsOpen && (
        <Suspense fallback={null}>
          <ShortcutCheatsheet
            isOpen={shortcutsOpen}
            onOpenChange={setShortcutsOpen}
            bindings={shortcutBindings}
          />
        </Suspense>
      )}
    </>
  );
}

export function AppShell({ children }: { readonly children: ReactNode }) {
  return (
    <ToastProvider>
      <AppShellInner>{children}</AppShellInner>
    </ToastProvider>
  );
}
