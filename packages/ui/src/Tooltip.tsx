import type { ReactElement } from "react";
import {
  Tooltip as AriaTooltip,
  TooltipTrigger as AriaTooltipTrigger,
  type TooltipProps as AriaTooltipProps,
} from "react-aria-components";
import { Kbd } from "./Kbd.js";

export interface TooltipProps {
  readonly label: string;
  readonly shortcut?: string | undefined;
  readonly placement?: AriaTooltipProps["placement"] | undefined;
  readonly delay?: number | undefined;
  readonly children: ReactElement;
}

export function Tooltip({
  label,
  shortcut,
  placement = "bottom",
  delay = 250,
  children,
}: TooltipProps) {
  return (
    <AriaTooltipTrigger delay={delay} closeDelay={100}>
      {children}
      <AriaTooltip
        placement={placement}
        offset={8}
        className="ui-tooltip"
      >
        <span>{label}</span>
        {shortcut && <Kbd keys={shortcut} />}
      </AriaTooltip>
    </AriaTooltipTrigger>
  );
}
