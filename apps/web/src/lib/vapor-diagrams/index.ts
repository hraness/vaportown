// Source: https://github.com/vaportown/vapor-diagrams (src/index.ts)
export {
  VAPOR_FONT_FAMILY,
  VAPOR_THEMES,
  resolveToneColor,
  resolveToneSoftColor,
} from "./tokens";
export type {
  ToneName,
  VaporThemeName,
  VaporThemeTokens,
} from "./tokens";

export {
  VAPOR_ICONS,
  ICON_NAMES,
  renderIcon,
} from "./icons";
export type {
  IconMode,
  IconName,
  VaporIconDefinition,
} from "./icons";

export type {
  AnchorSide,
  DiagramArrow,
  DiagramCard,
  DiagramColumn,
  DiagramFooter,
  DiagramFooterItem,
  DiagramRow,
  DiagramSpec,
  DiagramSubcard,
  RenderDiagramOptions,
} from "./types";

export { escapeXml, renderDiagram } from "./render";

export {
  CATALOG_IDS,
  CLAUDE_RESET_DIAGRAM_SPEC,
  DIAGRAM_CATALOG,
  VAPOR_BROWSER_DIAGRAM_SPEC,
  VAPOR_DIAGRAM_SPEC,
  VAPORTOWN_AUTH_DIAGRAM_SPEC,
} from "./catalog";
export type { CatalogDiagramId } from "./catalog";
