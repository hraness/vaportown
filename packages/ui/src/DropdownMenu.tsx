import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Kbd } from "./Kbd.js";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph.js";
import { AnchoredPopover } from "./primitives.js";

export interface DropdownItem {
  readonly id: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly glyph?: NerdGlyphName | undefined;
  readonly shortcut?: string | undefined;
  readonly href?: string | undefined;
  readonly external?: boolean | undefined;
  readonly tone?: "default" | "danger" | undefined;
  readonly disabled?: boolean | undefined;
  readonly onAction?: (() => void) | undefined;
}

export interface DropdownGroup {
  readonly id: string;
  readonly title?: string | undefined;
  readonly items: readonly DropdownItem[];
}

export interface DropdownMenuProps {
  readonly triggerLabel: string;
  readonly triggerGlyph?: NerdGlyphName | undefined;
  readonly triggerClassName?: string | undefined;
  readonly triggerActive?: boolean | undefined;
  readonly groups: readonly DropdownGroup[];
  readonly onNavigate?: ((href: string) => void) | undefined;
  readonly footer?: ReactNode | undefined;
}

export function DropdownMenu({
  triggerLabel,
  triggerGlyph,
  triggerClassName = "nav-link",
  triggerActive = false,
  groups,
  onNavigate,
  footer,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const initialItem = useRef<"first" | "last">("first");
  const menuId = useId();

  function enabledItems() {
    return Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>(
      'button[role="menuitem"]:not(:disabled)',
    ) ?? []);
  }

  useLayoutEffect(() => {
    if (!open) return;
    const items = enabledItems();
    (initialItem.current === "last" ? items.at(-1) : items[0])?.focus();
  }, [open]);

  function handleMenuKeyDown(event: React.KeyboardEvent) {
    const items = enabledItems();
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    let next: HTMLButtonElement | undefined;
    if (event.key === "ArrowDown") next = items[(index + 1) % items.length];
    else if (event.key === "ArrowUp") next = items[(index - 1 + items.length) % items.length];
    else if (event.key === "Home") next = items[0];
    else if (event.key === "End") next = items.at(-1);
    else if (event.key === "Tab") {
      setOpen(false);
      triggerRef.current?.focus();
    }
    if (next) {
      event.preventDefault();
      next.focus();
      next.scrollIntoView({ block: "nearest" });
    }
  }

  function activateItem(item: DropdownItem) {
    if (item.disabled) return;
    setOpen(false);
    triggerRef.current?.focus();
    if (item.onAction) {
      item.onAction();
      return;
    }
    if (item.href) {
      if (item.external) {
        window.open(item.href, "_blank", "noopener,noreferrer");
      } else if (onNavigate) {
        onNavigate(item.href);
      } else {
        window.location.assign(item.href);
      }
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`${triggerClassName} ui-menu-trigger`}
        data-active={triggerActive}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          initialItem.current = "first";
          setOpen((prev) => !prev);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            initialItem.current = event.key === "ArrowUp" ? "last" : "first";
            setOpen(true);
          }
        }}
      >
        {triggerGlyph && <NerdGlyph name={triggerGlyph} />}
        <span>{triggerLabel}</span>
        <NerdGlyph name="chevronDown" className="ui-chevron" />
      </button>

      <AnchoredPopover
        isOpen={open}
        onOpenChange={setOpen}
        triggerRef={triggerRef}
        offset={8}
        className="ui-popover"
      >
        <div ref={menuRef} id={menuId} role="menu" aria-label={triggerLabel}
          className="ui-menu" onKeyDown={handleMenuKeyDown}>
          {groups.map((group, gIdx) => (
            <div key={group.id} role="group" className="ui-menu-section">
              {gIdx > 0 && <div role="separator" className="ui-menu-sep" />}
              {group.title && (
                <div className="ui-menu-header">{group.title}</div>
              )}
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  disabled={item.disabled}
                  data-disabled={item.disabled ? "true" : undefined}
                  data-tone={item.tone ?? "default"}
                  className="ui-menu-item"
                  onClick={() => activateItem(item)}
                >
                  <div className="ui-menu-item-main">
                    {item.glyph && (
                      <NerdGlyph name={item.glyph} className="ui-menu-glyph" />
                    )}
                    <div className="ui-menu-item-text">
                      <span className="ui-menu-item-label">
                        {item.label}
                        {item.external && (
                          <NerdGlyph
                            name="external"
                            className="ui-menu-ext"
                          />
                        )}
                      </span>
                      {item.description && (
                        <span className="ui-menu-item-desc">
                          {item.description}
                        </span>
                      )}
                    </div>
                  </div>
                  {item.shortcut && <Kbd keys={item.shortcut} />}
                </button>
              ))}
            </div>
          ))}
        </div>
        {footer && <div className="ui-menu-footer">{footer}</div>}
      </AnchoredPopover>
    </>
  );
}
