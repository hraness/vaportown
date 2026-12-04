import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { NerdGlyph, type NerdGlyphName } from "./NerdGlyph.js";

export interface TabItem {
  readonly id: string;
  readonly label: string;
  readonly glyph?: NerdGlyphName | undefined;
  readonly badge?: string | undefined;
  readonly content: ReactNode;
}

export interface TabsProps {
  readonly ariaLabel: string;
  readonly items: readonly TabItem[];
  readonly defaultSelectedKey?: string | undefined;
  readonly className?: string | undefined;
}

export function Tabs({
  ariaLabel,
  items,
  defaultSelectedKey,
  className,
}: TabsProps) {
  const baseId = useId();
  const [selectedId, setSelectedId] = useState<string>(
    () => defaultSelectedKey ?? items[0]?.id ?? "",
  );
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function handleKeyDown(e: KeyboardEvent, idx: number) {
    if (items.length === 0) return;
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % items.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + items.length) % items.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = items.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const target = items[nextIdx];
      if (target) {
        setSelectedId(target.id);
        tabRefs.current[nextIdx]?.focus();
      }
    }
  }

  return (
    <div className={className ? `ui-tabs ${className}` : "ui-tabs"}>
      <div role="tablist" aria-label={ariaLabel} className="ui-tab-list">
        {items.map((item, idx) => {
          const isSelected = item.id === selectedId;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={`${baseId}-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={`${baseId}-panel-${item.id}`}
              tabIndex={isSelected ? 0 : -1}
              data-selected={isSelected ? "true" : undefined}
              className="ui-tab"
              onClick={() => setSelectedId(item.id)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              {item.glyph && <NerdGlyph name={item.glyph} />}
              <span>{item.label}</span>
              {item.badge && <span className="ui-tab-badge">{item.badge}</span>}
            </button>
          );
        })}
      </div>

      {items.map((item) => {
        const isSelected = item.id === selectedId;
        if (!isSelected) return null;
        return (
          <div
            key={item.id}
            id={`${baseId}-panel-${item.id}`}
            role="tabpanel"
            aria-labelledby={`${baseId}-tab-${item.id}`}
            className="ui-tab-panel"
          >
            {item.content}
          </div>
        );
      })}
    </div>
  );
}
