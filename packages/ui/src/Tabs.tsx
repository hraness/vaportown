import type { ReactNode } from "react";
import {
  Tab as AriaTab,
  TabList as AriaTabList,
  TabPanel as AriaTabPanel,
  Tabs as AriaTabs,
} from "react-aria-components";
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
  const initialKey = defaultSelectedKey ?? items[0]?.id;
  return (
    <AriaTabs
      {...(initialKey !== undefined ? { defaultSelectedKey: initialKey } : {})}
      className={className ? `ui-tabs ${className}` : "ui-tabs"}
    >
      <AriaTabList aria-label={ariaLabel} className="ui-tab-list">
        {items.map((item) => (
          <AriaTab key={item.id} id={item.id} className="ui-tab">
            {item.glyph && <NerdGlyph name={item.glyph} />}
            <span>{item.label}</span>
            {item.badge && <span className="ui-tab-badge">{item.badge}</span>}
          </AriaTab>
        ))}
      </AriaTabList>

      {items.map((item) => (
        <AriaTabPanel key={item.id} id={item.id} className="ui-tab-panel">
          {item.content}
        </AriaTabPanel>
      ))}
    </AriaTabs>
  );
}
