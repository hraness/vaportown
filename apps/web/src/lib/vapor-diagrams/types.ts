// Source: https://github.com/vaportown/vapor-diagrams (src/types.ts)
import type { IconMode, IconName } from "./icons";
import type { ToneName, VaporThemeName } from "./tokens";

export interface DiagramSubcard {
  readonly tone?: ToneName;
  readonly icon?: IconName;
  readonly badge?: string;
  readonly title: string;
  readonly lines: readonly string[];
}

export interface DiagramRow {
  readonly icon?: IconName;
  readonly tone?: ToneName;
  readonly label: string;
  readonly meta?: string;
}

export interface DiagramCard {
  readonly id: string;
  readonly eyebrow?: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly icon?: IconName;
  readonly accent?: boolean;
  readonly tone?: ToneName;
  readonly subcards?: readonly DiagramSubcard[];
  readonly rows?: readonly DiagramRow[];
}

export interface DiagramColumn {
  readonly id: string;
  /** Optional relative width weight (default: 1). */
  readonly flex?: number;
  /** Optional explicit pixel width override. */
  readonly width?: number;
  readonly cards: readonly DiagramCard[];
}

export type AnchorSide = "left" | "right" | "top" | "bottom";

export interface DiagramArrow {
  /** Card ID or Column ID of source. */
  readonly from: string;
  /** Card ID or Column ID of destination. */
  readonly to: string;
  readonly label?: string;
  readonly sublabel?: string;
  readonly tone?: ToneName;
  readonly dashed?: boolean;
  readonly bidirectional?: boolean;
  readonly fromSide?: AnchorSide;
  readonly toSide?: AnchorSide;
}

export interface DiagramFooterItem {
  readonly icon?: IconName;
  readonly tone?: ToneName;
  readonly label: string;
  readonly detail?: string;
}

export interface DiagramFooter {
  readonly eyebrow?: string;
  readonly items: readonly DiagramFooterItem[];
}

export interface DiagramSpec {
  readonly id: string;
  readonly eyebrow: string;
  readonly headerBadge?: string;
  readonly ariaLabel: string;
  /** Target SVG width in px (default: 960). */
  readonly width?: number;
  /** Minimum SVG height in px (default: 440; auto-expands if content requires more). */
  readonly height?: number;
  readonly columns: readonly DiagramColumn[];
  readonly arrows?: readonly DiagramArrow[];
  readonly footer?: DiagramFooter;
}

export interface RenderDiagramOptions {
  readonly theme?: VaporThemeName;
  readonly iconMode?: IconMode;
}
