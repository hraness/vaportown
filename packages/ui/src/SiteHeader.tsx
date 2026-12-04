import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Button as AriaButton,
  Dialog,
  Heading,
  Menu,
  MenuItem,
  Modal,
  ModalOverlay,
  Popover,
  type Key,
} from "react-aria-components";
import { DropdownMenu, type DropdownGroup } from "./DropdownMenu.js";
import { Kbd } from "./Kbd.js";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph.js";
import { Tooltip } from "./Tooltip.js";

export interface HeaderNavLink {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly glyph?: NerdGlyphName | undefined;
  readonly active?: boolean | undefined;
}

export interface HeaderNavDropdown {
  readonly id: string;
  readonly label: string;
  readonly glyph?: NerdGlyphName | undefined;
  readonly active?: boolean | undefined;
  readonly groups: readonly DropdownGroup[];
}

export interface BrandMenuAction {
  readonly id: string;
  readonly label: string;
  readonly glyph?: NerdGlyphName | undefined;
  readonly onAction: () => void;
}

export interface SiteHeaderProps {
  readonly brandName: string;
  readonly brandSub?: string | undefined;
  readonly brandGlyph?: NerdGlyphName | undefined;
  readonly brandMark?: ReactNode | undefined;
  readonly onBrandClick: () => void;
  readonly brandContextActions?: readonly BrandMenuAction[] | undefined;
  readonly links: readonly HeaderNavLink[];
  readonly dropdowns?: readonly HeaderNavDropdown[] | undefined;
  readonly onNavigate: (href: string) => void;
  readonly onOpenCommandPalette: () => void;
  readonly onOpenShortcuts?: (() => void) | undefined;
  readonly auxContent?: ReactNode | undefined;
  readonly guides?: ReactNode | undefined;
}

export function SiteHeader({
  brandName,
  brandSub,
  brandGlyph = "terminal",
  brandMark,
  onBrandClick,
  brandContextActions = [],
  links,
  dropdowns = [],
  onNavigate,
  onOpenCommandPalette,
  onOpenShortcuts,
  auxContent,
  guides,
}: SiteHeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [brandMenuOpen, setBrandMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const brandTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 12);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function handleBrandContextMenu(e: React.MouseEvent) {
    if (brandContextActions.length === 0) return;
    e.preventDefault();
    setBrandMenuOpen(true);
  }

  function handleBrandKeyDown(e: React.KeyboardEvent) {
    if (
      brandContextActions.length > 0 &&
      ((e.shiftKey && e.key === "F10") || e.key === "ContextMenu")
    ) {
      e.preventDefault();
      setBrandMenuOpen(true);
    }
  }

  function handleBrandMenuAction(key: Key) {
    const found = brandContextActions.find((a) => a.id === String(key));
    setBrandMenuOpen(false);
    found?.onAction();
  }

  return (
    <header
      className="panel t-black nav-panel ui-sticky-header"
      data-scrolled={scrolled}
    >
      {guides}
      <div className="panel-inner nav-bar">
        <div className="ui-brand-wrap">
          <Tooltip
            label={
              brandContextActions.length > 0
                ? "Home · Right-click or Shift+F10 for brand menu"
                : "Go to index"
            }
          >
            <button
              ref={brandTriggerRef}
              type="button"
              className="nav-brand ui-brand-btn"
              onClick={onBrandClick}
              onContextMenu={handleBrandContextMenu}
              onKeyDown={handleBrandKeyDown}
            >
              <span className="nav-mark" aria-hidden="true">
                {brandMark ?? <NerdGlyph name={brandGlyph} />}
              </span>
              <span>{brandName}</span>
              {brandSub && <span className="nav-sub">{brandSub}</span>}
            </button>
          </Tooltip>

          {brandContextActions.length > 0 && (
            <Popover
              triggerRef={brandTriggerRef}
              isOpen={brandMenuOpen}
              onOpenChange={setBrandMenuOpen}
              placement="bottom start"
              offset={10}
              className="ui-popover"
            >
              <div className="ui-menu-header">Brand &amp; Quick Copy</div>
              <Menu className="ui-menu" onAction={handleBrandMenuAction}>
                {brandContextActions.map((action) => (
                  <MenuItem
                    key={action.id}
                    id={action.id}
                    textValue={action.label}
                    className="ui-menu-item"
                  >
                    <div className="ui-menu-item-main">
                      {action.glyph && (
                        <NerdGlyph name={action.glyph} className="ui-menu-glyph" />
                      )}
                      <span className="ui-menu-item-label">{action.label}</span>
                    </div>
                  </MenuItem>
                ))}
              </Menu>
            </Popover>
          )}
        </div>

        <nav className="nav-links ui-desktop-nav" aria-label="Primary navigation">
          {links.map((link) => (
            <button
              key={link.id}
              type="button"
              className="nav-link ui-nav-btn"
              data-active={link.active ?? false}
              onClick={() => onNavigate(link.href)}
            >
              {link.glyph && <NerdGlyph name={link.glyph} />}
              <span>{link.label}</span>
            </button>
          ))}

          {dropdowns.map((dd) => (
            <DropdownMenu
              key={dd.id}
              triggerLabel={dd.label}
              triggerGlyph={dd.glyph}
              triggerActive={dd.active}
              groups={dd.groups}
              onNavigate={onNavigate}
            />
          ))}
        </nav>

        <div className="nav-aux">
          <Tooltip label="Open command palette" shortcut="mod+k">
            <AriaButton
              className="pill ui-cmd-trigger"
              onPress={onOpenCommandPalette}
            >
              <NerdGlyph name="search" />
              <span className="ui-cmd-label">Search</span>
              <Kbd keys="mod+k" />
            </AriaButton>
          </Tooltip>

          {onOpenShortcuts && (
            <Tooltip label="Keyboard shortcuts" shortcut="?">
              <AriaButton
                className="pill ui-desktop-only"
                aria-label="Keyboard shortcuts"
                onPress={onOpenShortcuts}
              >
                <NerdGlyph name="keyboard" />
              </AriaButton>
            </Tooltip>
          )}

          <div className="ui-desktop-only ui-aux-slot">{auxContent}</div>

          <AriaButton
            className="pill ui-mobile-only"
            aria-label="Open navigation menu"
            onPress={() => setMobileOpen(true)}
          >
            <NerdGlyph name="menu" />
            <span>Menu</span>
          </AriaButton>
        </div>
      </div>

      <ModalOverlay
        isOpen={mobileOpen}
        onOpenChange={setMobileOpen}
        isDismissable
        className="ui-modal-overlay ui-drawer-overlay"
      >
        <Modal className="ui-drawer">
          <Dialog aria-label="Mobile navigation" className="ui-drawer-dialog">
            <div className="ui-shortcuts-head">
              <Heading slot="title" className="ui-shortcuts-title">
                <NerdGlyph name={brandGlyph} className="glyph-accent" />
                <span>{brandName}</span>
              </Heading>
              <AriaButton
                className="ui-icon-btn"
                aria-label="Close navigation menu"
                onPress={() => setMobileOpen(false)}
              >
                <NerdGlyph name="close" />
              </AriaButton>
            </div>

            <div className="ui-drawer-body">
              <div className="ui-command-group-label">Navigation</div>
              {links.map((link) => (
                <button
                  key={link.id}
                  type="button"
                  className="ui-drawer-link"
                  data-active={link.active ?? false}
                  onClick={() => {
                    setMobileOpen(false);
                    onNavigate(link.href);
                  }}
                >
                  {link.glyph && <NerdGlyph name={link.glyph} />}
                  <span>{link.label}</span>
                </button>
              ))}

              {dropdowns.map((dd) => (
                <div key={dd.id} className="ui-drawer-group">
                  <div className="ui-command-group-label">{dd.label}</div>
                  {dd.groups.flatMap((g) => g.items).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="ui-drawer-link"
                      onClick={() => {
                        setMobileOpen(false);
                        if (item.onAction) {
                          item.onAction();
                        } else if (item.href) {
                          if (item.external) {
                            window.open(item.href, "_blank", "noopener,noreferrer");
                          } else {
                            onNavigate(item.href);
                          }
                        }
                      }}
                    >
                      {item.glyph && <NerdGlyph name={item.glyph} />}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </header>
  );
}
