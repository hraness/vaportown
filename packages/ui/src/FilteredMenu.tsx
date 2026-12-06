import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import type { DropdownGroup, DropdownItem } from "./DropdownMenu.js";
import { Kbd } from "./Kbd.js";
import { NerdGlyph } from "./NerdGlyph.js";
import { matchingChoices } from "./search-select.js";

type InitialFocus = "filter" | "first" | "last";

interface FilteredMenuProps {
  readonly name: string;
  readonly groups: readonly DropdownGroup[];
  readonly id?: string | undefined;
  readonly initialFocus?: InitialFocus | undefined;
  readonly initialQuery?: string | undefined;
  readonly drawer?: boolean | undefined;
  readonly onClose: () => void;
  readonly onNavigate?: ((href: string) => void) | undefined;
}

export function FilteredMenu({ name, groups, id, drawer, initialFocus, initialQuery = "", onClose, onNavigate }: FilteredMenuProps) {
  const generatedId = useId();
  const listId = id ?? generatedId;
  const [query, setQuery] = useState(initialQuery);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const choices = groups.flatMap(group => group.items.map(item => ({
    label: item.label, group: [group.title, item.description].filter(Boolean).join(" "), section: group, item,
  })));
  const matches = matchingChoices(choices, query);
  const sections = new Map<DropdownGroup, DropdownItem[]>();
  for (const { section, item } of matches) {
    const items = sections.get(section);
    if (items) items.push(item);
    else sections.set(section, [item]);
  }

  function enabledItems() {
    return Array.from(list.current?.querySelectorAll<HTMLElement>("[data-menu-choice]:not(:disabled)") ?? []);
  }

  useLayoutEffect(() => {
    if (!initialFocus) return;
    if (initialFocus === "filter") input.current?.focus();
    else {
      const items = enabledItems();
      (initialFocus === "first" ? items[0] : items.at(-1))?.focus();
    }
  }, [initialFocus]);

  function keys(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing || event.altKey || event.metaKey || event.ctrlKey) return;
    const inFilter = event.target === input.current;
    const items = enabledItems();
    const index = items.indexOf(event.target as HTMLElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || (!inFilter && ["Home", "End"].includes(event.key))) {
      event.preventDefault();
      if (!items.length) return;
      let next = event.key === "Home" ? 0 : items.length - 1;
      if (event.key === "ArrowDown") next = (index + 1) % items.length;
      if (event.key === "ArrowUp" && index >= 0) next = (index - 1 + items.length) % items.length;
      const target = items[next];
      if (target) {
        target.focus();
        target.scrollIntoView({ block: "nearest" });
      }
    } else if (inFilter && event.key === "Enter") {
      event.preventDefault();
      items[0]?.click();
    } else if (event.key === "Tab" && !drawer) {
      if (inFilter && !event.shiftKey && items[0]) {
        event.preventDefault();
        items[0].focus();
      } else if (!inFilter && event.shiftKey) {
        event.preventDefault();
        input.current?.focus();
      } else onClose();
    } else if (event.key === " " && !drawer && event.target instanceof HTMLAnchorElement) {
      event.preventDefault();
      event.target.click();
    } else if (!inFilter && event.key.length === 1 && event.key !== " ") {
      event.preventDefault();
      event.stopPropagation();
      input.current?.focus();
      setQuery(value => value + event.key);
    }
  }

  function linkClick(event: MouseEvent<HTMLAnchorElement>, item: DropdownItem) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    onClose();
    if (item.href && !item.external && onNavigate) {
      event.preventDefault();
      onNavigate(item.href);
    }
  }

  const searchLabel = `Filter ${name}`;
  return <div onKeyDown={keys}>
    <div className="ui-menu-filter">
      <NerdGlyph name="search" />
      <input ref={input} type="search" aria-label={searchLabel} placeholder={searchLabel}
        aria-controls={listId} autoComplete="off" autoCapitalize="none" spellCheck={false}
        value={query} onChange={e => setQuery(e.target.value)} />
    </div>
    <div id={listId} ref={list} role={drawer ? "navigation" : "menu"} aria-label={name} className="ui-menu">
      {[...sections].map(([group, items], index) => <div key={group.id} role="group" aria-label={group.title} className="ui-menu-section">
        {index > 0 && <div role="separator" className="ui-menu-sep" />}
        {group.title && <div className="ui-menu-header">{group.title}</div>}
        {items.map(item => {
          const props = {
            className: drawer ? "ui-drawer-link" : "ui-menu-item",
            role: drawer ? undefined : "menuitem",
            tabIndex: drawer ? 0 : -1,
            "data-menu-choice": "",
            "data-tone": item.tone,
            "data-active": item.active || undefined,
          };
          const content = <>
            <span className="ui-menu-item-main">
              {item.glyph && <NerdGlyph name={item.glyph} className="ui-menu-glyph" />}
              <span className="ui-menu-item-text">
                <span className="ui-menu-item-label">{item.label}{item.external && <NerdGlyph name="external" className="ui-menu-ext" />}</span>
                {!drawer && item.description && <span className="ui-menu-item-desc">{item.description}</span>}
              </span>
            </span>
            {item.shortcut && <Kbd keys={item.shortcut} />}
          </>;
          return item.href && !item.onAction && !item.disabled
            ? <a key={item.id} {...props} href={item.href} aria-current={item.active ? "page" : undefined}
                target={item.external ? "_blank" : undefined} rel={item.external ? "noopener noreferrer" : undefined}
                onClick={event => linkClick(event, item)}>{content}</a>
            : <button key={item.id} {...props} type="button" disabled={item.disabled} data-disabled={item.disabled || undefined}
                onClick={() => { onClose(); item.onAction?.(); }}>{content}</button>;
        })}
      </div>)}
    </div>
    {matches.length === 0 && <div role="status" className="ui-menu-empty">No matches</div>}
  </div>;
}
