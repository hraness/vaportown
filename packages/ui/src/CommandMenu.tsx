import { useEffect, useMemo, useRef, useState } from "react";
import {
  Button as AriaButton,
  Dialog,
  Heading,
  Modal,
  ModalOverlay,
} from "react-aria-components";
import { Kbd } from "./Kbd.js";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph.js";

export interface CommandItem {
  readonly id: string;
  readonly label: string;
  readonly description?: string | undefined;
  readonly group: string;
  readonly glyph?: NerdGlyphName | undefined;
  readonly shortcut?: string | undefined;
  readonly keywords?: readonly string[] | undefined;
  readonly onSelect: () => void;
}

export interface CommandMenuProps {
  readonly isOpen: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly items: readonly CommandItem[];
  readonly placeholder?: string | undefined;
}

function scoreItem(item: CommandItem, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const label = item.label.toLowerCase();
  if (label === q) return 100;
  if (label.startsWith(q)) return 80;
  if (label.includes(q)) return 60;
  const hay = [item.description ?? "", item.group, ...(item.keywords ?? [])]
    .join(" ")
    .toLowerCase();
  if (hay.includes(q)) return 30;
  return 0;
}

export function CommandMenu({
  isOpen,
  onOpenChange,
  items,
  placeholder = "Jump to docs, commands, or actions...",
}: CommandMenuProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const scored = items
      .map((item) => ({ item, score: scoreItem(item, query) }))
      .filter((entry) => entry.score > 0);
    if (query.trim()) {
      scored.sort((a, b) => b.score - a.score);
    }
    return scored.map((entry) => entry.item);
  }, [items, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, CommandItem[]>();
    for (const item of filtered) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  function runItem(item: CommandItem | undefined) {
    if (!item) return;
    onOpenChange(false);
    item.onSelect();
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) =>
        filtered.length === 0 ? 0 : (prev + 1) % filtered.length,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) =>
        filtered.length === 0
          ? 0
          : (prev - 1 + filtered.length) % filtered.length,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      runItem(filtered[activeIndex]);
    }
  }

  let runningIndex = 0;

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      isDismissable
      className="ui-modal-overlay"
    >
      <Modal className="ui-modal ui-command-modal">
        <Dialog
          aria-label="Command Palette"
          className="ui-command-dialog"
        >
          <div onKeyDown={handleKeyDown}>
            <Heading slot="title" className="ui-sr-only">
              Command Palette
            </Heading>
          <div className="ui-command-input-row">
            <NerdGlyph name="search" className="glyph-accent" />
            <input
              ref={inputRef}
              type="text"
              className="ui-command-input"
              placeholder={placeholder}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search commands"
            />
            <AriaButton
              className="ui-icon-btn"
              aria-label="Close command palette"
              onPress={() => onOpenChange(false)}
            >
              <Kbd>Esc</Kbd>
            </AriaButton>
          </div>

          <div className="ui-command-list" role="listbox" aria-label="Results">
            {filtered.length === 0 ? (
              <div className="ui-command-empty">
                <NerdGlyph name="search" /> No commands match &ldquo;{query}&rdquo;
              </div>
            ) : (
              grouped.map(([groupName, groupItems]) => (
                <div key={groupName} className="ui-command-group">
                  <div className="ui-command-group-label">{groupName}</div>
                  {groupItems.map((item) => {
                    const idx = runningIndex++;
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        data-active={isActive}
                        className="ui-command-item"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => runItem(item)}
                      >
                        <div className="ui-command-item-main">
                          <NerdGlyph
                            name={item.glyph ?? "arrowRight"}
                            className="ui-menu-glyph"
                          />
                          <div className="ui-menu-item-text">
                            <span className="ui-menu-item-label">
                              {item.label}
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
                    );
                  })}
                </div>
              ))
            )}
          </div>

          <div className="ui-command-footer">
            <span>
              <Kbd>↑</Kbd> <Kbd>↓</Kbd> navigate
            </span>
            <span>
              <Kbd>↵</Kbd> select
            </span>
            <span>
              <Kbd>Esc</Kbd> close
            </span>
          </div>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
