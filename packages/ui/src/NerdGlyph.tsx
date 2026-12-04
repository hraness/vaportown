/**
 * Verified OpenMono Nerd Font v1.001 glyphs (Nerd Fonts v3.5.1 patcher).
 *
 * Design system policy (Tufte / Alexander):
 * - Use icons strictly for functional affordances & semantic states
 *   (search, copy/check, chevron, close, external link, status), not decoration.
 * - Default optical size is "md" (18px) so single-cell Nerd glyphs read with
 *   clear weight alongside 13-15px monospace text.
 */
export const NERD_GLYPHS = {
  terminal: "\uEA85", // cod-terminal
  octTerminal: "\uF489", // oct-terminal
  book: "\uEA7B", // cod-book
  shield: "\uF132", // fa-shield
  lock: "\uEA75", // cod-lock
  key: "\uF084", // fa-key
  octKey: "\uF43D", // oct-key
  copy: "\uEBCC", // cod-copy
  check: "\uEAB2", // cod-check
  code: "\uEAC4", // cod-code
  branch: "\uE0A0", // pl-branch
  repo: "\uF401", // oct-repo
  plug: "\uF492", // oct-plug
  cpu: "\uF4BC", // oct-cpu
  server: "\uF473", // oct-server
  serverProcess: "\uEB50", // cod-server_process
  verified: "\uF4A1", // oct-verified
  markdown: "\uF48A", // oct-markdown
  arrowRight: "\uF432", // oct-arrow_right
  arrowLeft: "\uF434", // oct-arrow_left
  sync: "\uF46A", // oct-sync
  zap: "\u26A1", // oct-zap
  eye: "\uF441", // oct-eye
  graph: "\uF437", // oct-graph
  fileCode: "\uF40D", // oct-file_code
  pulse: "\uF469", // oct-pulse
  rust: "\uE7A8", // dev-rust
  linux: "\uF31A", // linux-tux
  layers: "\uEBC6", // cod-layers
  sparkle: "\uEC1E", // cod-sparkle
  info: "\uEA74", // cod-info
  warning: "\uEA6C", // cod-warning
  pass: "\uEBA4", // cod-pass
  error: "\uEA87", // cod-error
  extensions: "\uEAE6", // cod-extensions
  preview: "\uEB2F", // cod-preview
  symbolEnum: "\uEA95", // cod-symbol_enum
  beaker: "\uEA79", // cod-beaker
  rocket: "\uEB2D", // cod-rocket
  globe: "\uEB01", // cod-globe
  external: "\uEB14", // cod-link_external
  chevronDown: "\uEAB4", // cod-chevron_down
  chevronRight: "\uEAB6", // cod-chevron_right
  search: "\uEA6D", // cod-search
  close: "\uEA76", // cod-close
  menu: "\uEB94", // cod-menu
  keyboard: "\uF11C", // fa-keyboard_o
  question: "\uEB32", // cod-question
  sliders: "\uEB52", // cod-settings
  megaphone: "\uEA7E", // cod-megaphone
  flame: "\uEB92", // cod-flame
} as const;

export type NerdGlyphName = keyof typeof NERD_GLYPHS;
export type NerdGlyphSize = "sm" | "md" | "lg";

export interface NerdGlyphProps {
  readonly name: NerdGlyphName;
  readonly size?: NerdGlyphSize | undefined;
  readonly className?: string | undefined;
  readonly title?: string | undefined;
}

export function NerdGlyph({
  name,
  size = "md",
  className,
  title,
}: NerdGlyphProps) {
  return (
    <span
      className={className ? `nf-glyph ${className}` : "nf-glyph"}
      data-size={size}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      aria-label={title}
      title={title}
    >
      {NERD_GLYPHS[name]}
    </span>
  );
}
