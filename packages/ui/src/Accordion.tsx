import { useId, useState, type ReactNode } from "react";
import { NerdGlyph } from "./NerdGlyph.js";

export interface AccordionItem {
  readonly id: string;
  readonly title: string;
  readonly tag?: string | undefined;
  readonly content: ReactNode;
}

export interface AccordionProps {
  readonly items: readonly AccordionItem[];
  readonly allowsMultipleExpanded?: boolean | undefined;
  readonly defaultExpandedKeys?: readonly string[] | undefined;
}

export function Accordion({
  items,
  allowsMultipleExpanded = true,
  defaultExpandedKeys,
}: AccordionProps) {
  const baseId = useId();
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(defaultExpandedKeys ?? []),
  );

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(allowsMultipleExpanded ? prev : []);
      if (prev.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  return (
    <div className="ui-accordion">
      {items.map((item, idx) => {
        const isOpen = expanded.has(item.id);
        const panelId = `${baseId}-panel-${item.id}`;
        const triggerId = `${baseId}-trigger-${item.id}`;
        return (
          <div
            key={item.id}
            className="ui-accordion-item"
            data-expanded={isOpen ? "true" : undefined}
          >
            <h3 className="ui-accordion-heading">
              <button
                id={triggerId}
                type="button"
                className="ui-accordion-trigger"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
              >
                <span className="ui-accordion-left">
                  <span className="ui-accordion-num">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <span className="ui-accordion-title">{item.title}</span>
                </span>
                <span className="ui-accordion-right">
                  {item.tag && <span className="ui-accordion-tag">{item.tag}</span>}
                  <NerdGlyph name="chevronRight" className="ui-accordion-chevron" />
                </span>
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={triggerId}
              className="ui-accordion-panel"
              hidden={!isOpen}
            >
              {isOpen && <div className="ui-accordion-body">{item.content}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
