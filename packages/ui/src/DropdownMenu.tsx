import type { ReactNode } from "react";
import {
  Button as AriaButton,
  Header,
  Menu,
  MenuItem,
  MenuSection,
  MenuTrigger,
  Popover,
  Separator,
  type Key,
} from "react-aria-components";
import { Kbd } from "./Kbd.js";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph.js";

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
  const flatItems = groups.flatMap((g) => g.items);

  function handleAction(key: Key) {
    const item = flatItems.find((entry) => entry.id === String(key));
    if (!item || item.disabled) return;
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
    <MenuTrigger>
      <AriaButton
        className={`${triggerClassName} ui-menu-trigger`}
        data-active={triggerActive}
      >
        {triggerGlyph && <NerdGlyph name={triggerGlyph} />}
        <span>{triggerLabel}</span>
        <NerdGlyph name="chevronDown" className="ui-chevron" />
      </AriaButton>

      <Popover placement="bottom start" offset={8} className="ui-popover">
        <Menu
          className="ui-menu"
          onAction={handleAction}
          disabledKeys={flatItems.filter((i) => i.disabled).map((i) => i.id)}
        >
          {groups.map((group, gIdx) => (
            <MenuSection key={group.id} className="ui-menu-section">
              {gIdx > 0 && <Separator className="ui-menu-sep" />}
              {group.title && (
                <Header className="ui-menu-header">{group.title}</Header>
              )}
              {group.items.map((item) => (
                <MenuItem
                  key={item.id}
                  id={item.id}
                  textValue={item.label}
                  className="ui-menu-item"
                  data-tone={item.tone ?? "default"}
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
                </MenuItem>
              ))}
            </MenuSection>
          ))}
        </Menu>
        {footer && <div className="ui-menu-footer">{footer}</div>}
      </Popover>
    </MenuTrigger>
  );
}
