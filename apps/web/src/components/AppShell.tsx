import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import {
  AnnouncementBanner,
  CommandMenu,
  NerdGlyph,
  ShortcutCheatsheet,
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
import { DOC_PAGES, SITE_META } from "../data/docs";
import { trackPageView } from "../lib/analytics";
import { Guides } from "./Guides";

const INSTALL_CMD =
  "curl -fsSL https://raw.githubusercontent.com/hraness/vapor/main/scripts/install.sh | sh";

function AppShellInner({ children }: { readonly children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const toast = useToast();

  const [cmdOpen, setCmdOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    trackPageView(pathname);
  }, [pathname]);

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
    void navigate({ to: href });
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
        label: "Copy install command (curl | sh)",
        glyph: "octTerminal",
        onAction: () =>
          void copyText(
            INSTALL_CMD,
            "Install command copied",
            "Paste into any macOS ARM64 or Linux shell.",
          ),
      },
      {
        id: "copy-wordmark",
        label: "Copy VAPOR wordmark text",
        glyph: "copy",
        onAction: () =>
          void copyText("VAPOR // https://vapor.town", "Brand lockup copied"),
      },
      {
        id: "open-lab",
        label: "Open Design System Lab (/lab)",
        glyph: "sliders",
        onAction: () => go("/lab"),
      },
      {
        id: "open-llms",
        label: "Open /llms.txt index",
        glyph: "markdown",
        onAction: () => go("/llms.txt"),
      },
      {
        id: "open-github",
        label: "Open github.com/hraness/vapor",
        glyph: "repo",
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
        label: "01 / Docs",
        glyph: "book",
        active: pathname === "/docs" || pathname.startsWith("/docs/"),
        groups: [
          {
            id: "vapor-docs",
            title: "Vapor Documentation",
            items: DOC_PAGES.map((doc) => ({
              id: `doc-${doc.slug}`,
              label: doc.navLabel,
              description: doc.eyebrow,
              glyph: "fileCode",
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
                description: "Agent-readable index of all Markdown docs",
                glyph: "markdown",
                href: "/llms.txt",
              },
            ],
          },
        ],
      },
      {
        id: "ecosystem-dd",
        label: "02 / Ecosystem",
        glyph: "layers",
        active: pathname === "/lab" || pathname === "/auth",
        groups: [
          {
            id: "surfaces",
            title: "vapor.town Surfaces",
            items: [
              {
                id: "nav-lab",
                label: "Component Lab",
                description: "Shared React Aria + OpenMono Nerd UI gallery",
                glyph: "sliders",
                shortcut: "g l",
                href: "/lab",
              },
              {
                id: "nav-auth",
                label: "Auth Sandbox",
                description: "Placeholder Magic Link & Passkey console",
                glyph: "lock",
                shortcut: "g a",
                href: "/auth",
              },
            ],
          },
          {
            id: "repos",
            title: "Open Source & Runtime",
            items: [
              {
                id: "repo-vapor",
                label: "hraness/vapor",
                description: "Rust subscription router & PTY wrapper",
                glyph: "rust",
                href: "https://github.com/hraness/vapor",
                external: true,
              },
              {
                id: "repo-vaportown",
                label: "hraness/vaportown",
                description: "This Cloudflare Workers site & design system",
                glyph: "repo",
                href: "https://github.com/hraness/vaportown",
                external: true,
              },
              {
                id: "rex-site",
                label: "Rex (superlogical.com)",
                description: "Native terminal environment for Vapor",
                glyph: "terminal",
                href: "https://superlogical.com",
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
        label: "Index / Home",
        description: "Vapor overview, architecture diagrams, and Markdown Lab",
        group: "Pages",
        glyph: "layers",
        shortcut: "g h",
        keywords: ["home", "landing", "vapor"],
        onSelect: () => go("/"),
      },
      {
        id: "cmd-lab",
        label: "Design System Lab (/lab)",
        description: "Interactive gallery of @vaportown/ui React Aria components",
        group: "Pages",
        glyph: "sliders",
        shortcut: "g l",
        keywords: ["ui", "components", "aria", "tokens", "tooltip", "menu"],
        onSelect: () => go("/lab"),
      },
      {
        id: "cmd-auth",
        label: "Auth Sandbox (/auth)",
        description: "Placeholder Magic Link & Passkey state machine console",
        group: "Pages",
        glyph: "lock",
        shortcut: "g a",
        keywords: ["login", "passkey", "magic link"],
        onSelect: () => go("/auth"),
      },
      ...DOC_PAGES.map((doc) => ({
        id: `cmd-doc-${doc.slug}`,
        label: doc.title,
        description: `${doc.group} · ${doc.path}`,
        group: "Documentation",
        glyph: "book" as const,
        keywords: [doc.slug, doc.navLabel, doc.group, doc.description],
        onSelect: () => go(doc.path),
      })),
      {
        id: "cmd-copy-install",
        label: "Copy Vapor one-line install script",
        description: INSTALL_CMD,
        group: "Actions",
        glyph: "octTerminal",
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
        description: "Inspect all global keybindings and Vim chords",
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
        glyph: "markdown",
        keywords: ["agent", "ai", "markdown"],
        onSelect: () => go("/llms.txt"),
      },
      {
        id: "cmd-github",
        label: "Open github.com/hraness/vapor",
        description: "Source code, TLA+ specs, Lean 4 proofs, and releases",
        group: "Endpoints",
        glyph: "repo",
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
        glyph: "book",
        links: DOC_PAGES.map((doc) => ({
          label: doc.navLabel,
          href: doc.path,
          glyph: "arrowRight",
        })),
      },
      {
        title: "Endpoints & Source",
        glyph: "globe",
        links: [
          { label: "Component Lab (/lab)", href: "/lab", glyph: "sliders" },
          { label: "/llms.txt", href: "/llms.txt", glyph: "markdown" },
          { label: "/sitemap.xml", href: "/sitemap.xml", glyph: "fileCode" },
          { label: "/api/health", href: "/api/health", glyph: "pulse" },
          {
            label: "github.com/hraness/vapor",
            href: SITE_META.repoUrl,
            glyph: "repo",
            external: true,
          },
        ],
      },
    ],
    [],
  );

  return (
    <>
      <AnnouncementBanner
        id="vapor-v01-design-system"
        badge="VAPOR"
        message="OpenMono Nerd + React Aria shared design system & live Pele Mermaid docs."
        ctaLabel="Explore /lab"
        onCtaClick={() => go("/lab")}
      />

      <SiteHeader
        brandName={SITE_META.name}
        brandSub="hraness/vapor"
        brandGlyph="terminal"
        onBrandClick={() => go("/")}
        brandContextActions={brandContextActions}
        links={[
          {
            id: "nav-index",
            label: "00 / Index",
            href: "/",
            glyph: "layers",
            active: pathname === "/",
          },
        ]}
        dropdowns={dropdowns}
        onNavigate={go}
        onOpenCommandPalette={() => setCmdOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        guides={<Guides />}
        auxContent={
          <>
            <Tooltip label="Open github.com/hraness/vapor">
              <a
                href={SITE_META.repoUrl}
                target="_blank"
                rel="noreferrer"
                className="pill"
              >
                <NerdGlyph name="repo" />
                <span>GitHub</span>
              </a>
            </Tooltip>
            <Tooltip label="Check Cloudflare Worker edge health">
              <a href="/api/health" className="pill">
                <NerdGlyph name="pulse" className="glyph-ok" />
                <span>Edge</span>
              </a>
            </Tooltip>
          </>
        }
      />

      <main>{children}</main>

      <SiteFooter
        brandName={SITE_META.name}
        domain={SITE_META.domain}
        licenseLabel={SITE_META.licenseLabel}
        description={SITE_META.description}
        columns={footerColumns}
        onNavigate={go}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        guides={<Guides />}
      />

      <CommandMenu
        isOpen={cmdOpen}
        onOpenChange={setCmdOpen}
        items={commandItems}
      />

      <ShortcutCheatsheet
        isOpen={shortcutsOpen}
        onOpenChange={setShortcutsOpen}
        bindings={shortcutBindings}
      />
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
