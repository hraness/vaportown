import type { ReactNode } from "react";
import {
  Button as AriaButton,
  Disclosure,
  DisclosureGroup,
  DisclosurePanel,
  Heading,
} from "react-aria-components";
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
  return (
    <DisclosureGroup
      className="ui-accordion"
      allowsMultipleExpanded={allowsMultipleExpanded}
      {...(defaultExpandedKeys ? { defaultExpandedKeys } : {})}
    >
      {items.map((item, idx) => (
        <Disclosure key={item.id} id={item.id} className="ui-accordion-item">
          <Heading className="ui-accordion-heading">
            <AriaButton slot="trigger" className="ui-accordion-trigger">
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
            </AriaButton>
          </Heading>
          <DisclosurePanel className="ui-accordion-panel">
            <div className="ui-accordion-body">{item.content}</div>
          </DisclosurePanel>
        </Disclosure>
      ))}
    </DisclosureGroup>
  );
}
