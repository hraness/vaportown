import { useRef, useState, type ReactNode } from "react";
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

  function activateItem(item: DropdownItem) {
    if (item.disabled) return;
    setOpen(false);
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
        onClick={() => setOpen((prev) => !prev)}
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
        <div role="menu" className="ui-menu">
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
