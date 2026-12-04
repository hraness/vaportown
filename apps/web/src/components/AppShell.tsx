import { Suspense, lazy, useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  NerdGlyph,
  SiteFooter,
  SiteHeader,
  ToastProvider,
  Tooltip,
  useGlobalShortcuts,
  useToast,
  type BrandMenuAction,
  type CommandItem,
  type FooterColumn,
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
import { VaporWatermark } from "./VaporWatermark";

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
        id: "go-lab",
        keys: "g l",
        label: "Go to Component Lab",
        group: "Navigation",
        onTrigger: () => go("/lab"),
      },
      {
        id: "go-auth",
        keys: "g a",
        label: "Go to Auth Sandbox",
        group: "Navigation",
        onTrigger: () => go("/auth"),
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
        id: "open-lab",
        label: "Design System Lab (/lab)",
        glyph: "sliders",
        onAction: () => go("/lab"),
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
        active: pathname === "/lab" || pathname === "/auth",
        groups: [
          {
            id: "surfaces",
            title: "vapor.town",
            items: [
              {
                id: "nav-lab",
                label: "Component Lab",
                description: "Shared React Aria + OpenMono Nerd UI",
                shortcut: "g l",
                href: "/lab",
              },
              {
                id: "nav-auth",
                label: "Auth Sandbox",
                description: "Placeholder Magic Link & Passkey console",
                shortcut: "g a",
                href: "/auth",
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
                description: "Subscription router & PTY wrapper",
                href: "https://github.com/hraness/vapor",
                external: true,
              },
              {
                id: "repo-diagrams",
                label: "hraness/vapor-diagrams",
                description: "Zero-dependency SVG diagram engine",
                href: "https://github.com/hraness/vapor-diagrams",
                external: true,
              },
              {
                id: "repo-vaportown",
                label: "hraness/vaportown",
                description: "Website & shared @vaportown/ui",
                href: "https://github.com/hraness/vaportown",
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
        description: "Vapor overview, architecture diagrams, and Markdown Lab",
        group: "Pages",
        shortcut: "g h",
        keywords: ["home", "landing", "vapor"],
        onSelect: () => go("/"),
      },
      {
        id: "cmd-lab",
        label: "Component Lab (/lab)",
        description: "Shared @vaportown/ui React Aria component gallery",
        group: "Pages",
        shortcut: "g l",
        keywords: ["ui", "components", "aria", "tokens", "tooltip", "menu"],
        onSelect: () => go("/lab"),
      },
      {
        id: "cmd-auth",
        label: "Auth Sandbox (/auth)",
        description: "Placeholder Magic Link & Passkey console",
        group: "Pages",
        shortcut: "g a",
        keywords: ["login", "passkey", "magic link"],
        onSelect: () => go("/auth"),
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

  const footerColumns: readonly FooterColumn[] = useMemo(
    () => [
      {
        title: "Documentation",
        links: DOC_NAV_ITEMS.map((doc) => ({
          label: doc.navLabel,
          href: doc.path,
        })),
      },
      {
        title: "Ecosystem & Endpoints",
        links: [
          { label: "Component Lab", href: "/lab" },
          { label: "/llms.txt", href: "/llms.txt" },
          { label: "/sitemap.xml", href: "/sitemap.xml" },
          { label: "/api/health", href: "/api/health" },
          {
            label: "hraness/vapor",
            href: SITE_META.repoUrl,
            external: true,
          },
        ],
      },
    ],
    [],
  );

  return (
    <>
      <SiteHeader
        brandName="VAPOR"
        brandSub="vapor.town"
        brandMark={
          <VaporIconMark params={CANONICAL_VAPOR_ICON_PARAMS} size={30} />
        }
        onBrandClick={() => go("/")}
        brandContextActions={brandContextActions}
        links={[
          {
            id: "nav-index",
            label: "Overview",
            href: "/",
            active: pathname === "/",
          },
        ]}
        dropdowns={dropdowns}
        onNavigate={go}
        onOpenCommandPalette={() => setCmdOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        auxContent={
          <Tooltip label="Open github.com/hraness/vapor">
            <a
              href={SITE_META.repoUrl}
              target="_blank"
              rel="noreferrer"
              className="pill"
            >
              <span>GitHub</span>
              <NerdGlyph name="external" size="sm" />
            </a>
          </Tooltip>
        }
      />

      <main>{children}</main>

      <SiteFooter
        brandName="VAPOR"
        domain={SITE_META.domain}
        licenseLabel={SITE_META.licenseLabel}
        description={SITE_META.description}
        metaRight="OpenMono Nerd · React Aria · Shiki · vapor-diagrams"
        badgeText="Linux & macOS ARM64"
        badgeSub="Claude Code · Codex · Antigravity"
        columns={footerColumns}
        onNavigate={go}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        backdrop={<VaporWatermark variant="footer" />}
      />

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
