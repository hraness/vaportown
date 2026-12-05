import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  SiteHeader,
  ToastProvider,
  useGlobalShortcuts,
  useToast,
  type BrandMenuAction,
  type CommandItem,
  type HeaderNavDropdown,
  type ShortcutHandlerBinding,
} from "@vaportown/ui";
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
  renderVaporIcon,
} from "../lib/vapor-icon";
import { VaporIconMark } from "./VaporMark";

const INSTALL_CMD =
  "curl -fsSL https://raw.githubusercontent.com/hraness/vapor/main/scripts/install.sh | sh";

function AppShellInner({ children }: { readonly children: ReactNode }) {
  const { pathname, hash } = useRouterState({
    select: (s) => ({
      pathname: s.location.pathname,
      hash: s.location.hash,
    }),
  });
  const navigate = useNavigate();
  const toast = useToast();

  const [cmdOpen, setCmdOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    trackPageView(pathname);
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
        label: "Open Command Palette",
        group: "Global",
        allowInInput: true,
        onTrigger: () => setCmdOpen((open) => !open),
      },
      {
        id: "quick-search",
        keys: "/",
        label: "Quick Search",
        group: "Global",
        onTrigger: () => setCmdOpen(true),
      },
      {
        id: "open-shortcuts",
        keys: "?",
        label: "Show Keyboard Shortcuts",
        group: "Global",
        onTrigger: () => setShortcutsOpen((open) => !open),
      },
      {
        id: "go-home",
        keys: "g h",
        label: "Go to Index",
        group: "Navigation",
        onTrigger: () => go("/"),
      },
      {
        id: "go-docs",
        keys: "g d",
        label: "Go to Documentation",
        group: "Navigation",
        onTrigger: () => go("/docs/getting-started"),
      },
      {
        id: "go-buildlog",
        keys: "g b",
        label: "Go to Buildlog",
        group: "Navigation",
        onTrigger: () => go("/buildlog"),
      },
      {
        id: "go-router",
        keys: "g r",
        label: "Go to Vapor Router",
        group: "Navigation",
        onTrigger: () => go("/router"),
      },
      {
        id: "go-dispatch",
        keys: "g p",
        label: "Go to Vapor Dispatch",
        group: "Navigation",
        onTrigger: () => go("/dispatch"),
      },
      {
        id: "go-browser",
        keys: "g w",
        label: "Go to Vapor Browser",
        group: "Navigation",
        onTrigger: () => go("/browser"),
      },
      {
        id: "go-updates",
        keys: "g u",
        label: "Go to Updates",
        group: "Navigation",
        onTrigger: () => go("/updates"),
      },
      {
        id: "go-vision",
        keys: "g v",
        label: "Go to Vision",
        group: "Navigation",
        onTrigger: () => go("/vision"),
      },
      {
        id: "go-download",
        keys: "g i",
        label: "Go to Download",
        group: "Navigation",
        onTrigger: () => go("/download"),
      },
    ],
    [],
  );

  useGlobalShortcuts(shortcutBindings);

  const brandContextActions: readonly BrandMenuAction[] = useMemo(
    () => [
      {
        id: "copy-install",
        label: "Copy install command",
        glyph: "copy",
        onAction: () =>
          void copyText(
            INSTALL_CMD,
            "Install command copied",
            "Paste into any macOS ARM64 or Linux shell.",
          ),
      },
      {
        id: "copy-svg-mark",
        label: "Copy Vapor SVG mark",
        glyph: "copy",
        onAction: () =>
          void copyText(
            renderVaporIcon(CANONICAL_VAPOR_ICON_PARAMS, "vapor-euler").svg,
            "Vapor Euler Spiral SVG copied",
            "Pure 1-color vector mark (currentColor).",
          ),
      },
      {
        id: "open-browser",
        label: "Vapor Browser (/browser)",
        glyph: "globe",
        onAction: () => go("/browser"),
      },
      {
        id: "open-llms",
        label: "Machine-readable /llms.txt",
        glyph: "fileCode",
        onAction: () => go("/llms.txt"),
      },
      {
        id: "open-github",
        label: "github.com/hraness/vapor",
        glyph: "external",
        onAction: () =>
          window.open(SITE_META.repoUrl, "_blank", "noopener,noreferrer"),
      },
    ],
    [],
  );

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
            title: "Machine Readable",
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
      {
        id: "ecosystem-dd",
        label: "Ecosystem",
        active:
          pathname === "/updates" ||
          pathname === "/vision" ||
          pathname === "/changelog" ||
          pathname === "/download" || pathname === "/account" || pathname === "/device",
        groups: [
          {
            id: "surfaces",
            title: "vapor.town",
            items: [
              { id: "nav-account", label: "Account & Billing", description: "Vapor Pro subscription and connected devices", href: "/account" },
              { id: "nav-device", label: "Pair Device", description: "Approve your Mac or iPhone pairing code", href: "/device" },
              {
                id: "nav-music-dd",
                label: "Vapor Music",
                description: "Play and guide a score composed in your browser",
                href: "/music",
              },
              {
                id: "nav-router-dd",
                label: "Vapor Router",
                description: "Subscription & device routing in any terminal",
                shortcut: "g r",
                href: "/router",
              },
              {
                id: "nav-dispatch-dd",
                label: "Vapor Dispatch",
                description: "Floating calm dispatch & self-organizing Rex workspaces",
                shortcut: "g p",
                href: "/dispatch",
              },
              {
                id: "nav-browser-dd",
                label: "Vapor Browser",
                description: "The browser for agents (standalone WKWebView + MCP)",
                shortcut: "g w",
                href: "/browser",
              },
              {
                id: "nav-updates-dd",
                label: "Updates",
                description: "Release notes, essays, and engineering dispatches",
                shortcut: "g u",
                href: "/updates",
              },
              {
                id: "nav-vision-dd",
                label: "Vision",
                description: "Why we are building the continuity layer",
                shortcut: "g v",
                href: "/vision",
              },
              {
                id: "nav-changelog-dd",
                label: "Changelog",
                description: "Release notes across the Vapor suite",
                href: "/changelog",
              },
              {
                id: "nav-buildlog",
                label: "Buildlog",
                description: "Chronological multi-repo chronicle & swimlane",
                shortcut: "g b",
                href: "/buildlog",
              },
            ],
          },
          {
            id: "repos",
            title: "Repositories",
            items: [
              {
                id: "repo-vapor",
                label: "hraness/vapor",
                description: "Subscription router & Rex task dispatcher",
                href: "https://github.com/hraness/vapor",
                external: true,
              },
              {
                id: "repo-mac",
                label: "hraness/vapor-mac",
                description: "Vapor.app macOS 14+ menu bar companion",
                href: "https://github.com/hraness/vapor-mac",
                external: true,
              },
              {
                id: "repo-browser",
                label: "hraness/vapor-browser",
                description: "Isolated macOS WKWebView browser & MCP daemon",
                href: "https://github.com/hraness/vapor-browser",
                external: true,
              },
              {
                id: "repo-diagrams",
                label: "hraness/vapor-diagrams",
                description: "Zero-dependency SVG diagram engine",
                href: "https://github.com/hraness/vapor-diagrams",
                external: true,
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
        description: "Vapor suite overview, modes of use, and live 2D traces",
        group: "Pages",
        shortcut: "g h",
        keywords: ["home", "landing", "vapor"],
        onSelect: () => go("/"),
      },
      {
        id: "cmd-router",
        label: "Vapor Router (/router)",
        description: "Subscription & device router for any terminal or headless Linux",
        group: "Pages",
        shortcut: "g r",
        keywords: ["router", "subscriptions", "devices", "pty", "fleet", "vapord"],
        onSelect: () => go("/router"),
      },
      {
        id: "cmd-dispatch",
        label: "Vapor Dispatch (/dispatch)",
        description: "Floating calm dispatch, self-organizing Rex panes, and ambient monitoring",
        group: "Pages",
        shortcut: "g p",
        keywords: ["dispatch", "rex", "floating calm", "routing.toml", "monitoring", "vapor.app"],
        onSelect: () => go("/dispatch"),
      },
      {
        id: "cmd-music",
        label: "Vapor Music (/music)",
        description: "Play a live score, guide the ensemble and export MIDI",
        group: "Pages",
        keywords: ["listen", "music", "score", "audio", "midi"],
        onSelect: () => go("/music"),
      },
      {
        id: "cmd-browser",
        label: "Vapor Browser (/browser)",
        description: "The browser for agents — persistent macOS WKWebView & MCP",
        group: "Pages",
        shortcut: "g w",
        keywords: ["browser", "webkit", "mcp", "profiles", "vapor-browser"],
        onSelect: () => go("/browser"),
      },
      {
        id: "cmd-buildlog",
        label: "Buildlog (/buildlog)",
        description: "Chronological multi-repo build chronicle & swimlane",
        group: "Pages",
        shortcut: "g b",
        keywords: ["buildlog", "timeline", "commits", "waves", "history", "repos"],
        onSelect: () => go("/buildlog"),
      },
      {
        id: "cmd-updates",
        label: "Updates (/updates)",
        description: "Release notes, essays, and engineering dispatches",
        group: "Pages",
        shortcut: "g u",
        keywords: ["blog", "updates", "release", "news"],
        onSelect: () => go("/updates"),
      },
      {
        id: "cmd-vision",
        label: "Vision (/vision)",
        description: "Why we are building the continuity layer for agent work",
        group: "Pages",
        shortcut: "g v",
        keywords: ["vision", "manifesto", "roadmap"],
        onSelect: () => go("/vision"),
      },
      {
        id: "cmd-changelog",
        label: "Changelog (/changelog)",
        description: "Versioned changes across the Vapor suite",
        group: "Pages",
        keywords: ["changelog", "releases", "v0.2"],
        onSelect: () => go("/changelog"),
      },
      {
        id: "cmd-download",
        label: "Download (/download)",
        description: "Install Vapor.app, vapor CLI, vapord, and vapor-browser",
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
        id: "cmd-llms",
        label: "Open /llms.txt",
        description: "Machine-readable Markdown documentation index",
        group: "Endpoints",
        keywords: ["agent", "ai", "markdown"],
        onSelect: () => go("/llms.txt"),
      },
      {
        id: "cmd-github",
        label: "Open github.com/hraness/vapor",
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
        brandContextActions={brandContextActions}
        links={[
          { id: "nav-pricing", label: "Pricing", href: "/pricing", active: pathname === "/pricing" },
          {
            id: "nav-router",
            label: "Router",
            href: "/router",
            active: pathname === "/router",
          },
          {
            id: "nav-dispatch",
            label: "Dispatch",
            href: "/dispatch",
            active: pathname === "/dispatch",
          },
          {
            id: "nav-browser",
            label: "Browser",
            href: "/browser",
            active: pathname === "/browser" || pathname === "/vapor-browser",
          },
          {
            id: "nav-music",
            label: "Music",
            href: "/music",
          },
          {
            id: "nav-buildlog",
            label: "Buildlog",
            href: "/buildlog",
            active: pathname === "/buildlog",
          },
        ]}
        dropdowns={dropdowns}
        onNavigate={go}
        onOpenCommandPalette={() => setCmdOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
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

      <footer className="sl-footer-wrap">
        <div className="sl-footer-bar">
          <span className="sl-footer-brand">
            <VaporIconMark params={CANONICAL_VAPOR_ICON_PARAMS} size={20} />
            <span>Vapor · hraness © 2026</span>
          </span>
          <nav className="sl-footer-links" aria-label="Footer navigation">
            <a href="/pricing" onClick={(e) => { e.preventDefault(); go("/pricing"); }}>Pricing</a>
            <a href="/account" onClick={(e) => { e.preventDefault(); go("/account"); }}>Account</a>
            <a href="/router" onClick={(e) => { e.preventDefault(); go("/router"); }}>
              Router
            </a>
            <a href="/dispatch" onClick={(e) => { e.preventDefault(); go("/dispatch"); }}>
              Dispatch
            </a>
            <a href="/browser" onClick={(e) => { e.preventDefault(); go("/browser"); }}>
              Browser
            </a>
            <a href="/music">Music</a>
            <a href="/updates" onClick={(e) => { e.preventDefault(); go("/updates"); }}>
              Updates
            </a>
            <a href="/vision" onClick={(e) => { e.preventDefault(); go("/vision"); }}>
              Vision
            </a>
            <a href="/changelog" onClick={(e) => { e.preventDefault(); go("/changelog"); }}>
              Changelog
            </a>
            <a href="/buildlog" onClick={(e) => { e.preventDefault(); go("/buildlog"); }}>
              Buildlog
            </a>
            <a href="/docs/getting-started" onClick={(e) => { e.preventDefault(); go("/docs/getting-started"); }}>
              Docs
            </a>
            <a href="/llms.txt">/llms.txt</a>
            <a href={SITE_META.repoUrl} target="_blank" rel="noreferrer">
              GitHub ↗
            </a>
          </nav>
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
