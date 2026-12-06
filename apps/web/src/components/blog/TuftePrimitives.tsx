import type { ReactNode } from "react";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";

export { VAPOR_FONT_FAMILY };

export interface SectionHeadingProps {
  readonly id: string;
  readonly children: ReactNode;
}

export function SectionHeading({ id, children }: SectionHeadingProps) {
  return (
    <h2 id={id}>
      <span className="anchor-heading">
        <span>{children}</span>
        <a className="anchor-link" href={`#${id}`} aria-label="Link to section">
          #
        </a>
      </span>
    </h2>
  );
}

export interface TufteNoteProps {
  readonly label: string;
  readonly children: ReactNode;
}

export function TufteNote({ label, children }: TufteNoteProps) {
  return (
    <aside className="vb-note" aria-label={label}>
      <span className="vb-note-label">{label}</span>
      <div className="vb-note-body">{children}</div>
    </aside>
  );
}

export interface TufteFigureProps {
  readonly id?: string;
  readonly kicker?: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly readingValue?: string;
  readonly readingLabel?: string;
  readonly controls?: ReactNode;
  readonly caption?: ReactNode;
  readonly children: ReactNode;
}

export function TufteFigure({
  id,
  kicker,
  title,
  subtitle,
  readingValue,
  readingLabel,
  controls,
  caption,
  children,
}: TufteFigureProps) {
  return (
    <figure className="vb-figure" id={id}>
      <div className="vb-fig-head">
        <div className="vb-fig-head-main">
          {kicker && <div className="vb-fig-kicker">{kicker}</div>}
          <h3 className="vb-fig-title">{title}</h3>
          {subtitle && <p className="vb-fig-sub">{subtitle}</p>}
        </div>
        {readingValue && (
          <div className="vb-fig-reading">
            <strong>{readingValue}</strong>
            {readingLabel && <span>{readingLabel}</span>}
          </div>
        )}
      </div>
      {controls && <div className="vb-controls">{controls}</div>}
      <div className="vb-fig-body">{children}</div>
      {caption && <figcaption className="vb-fig-cap">{caption}</figcaption>}
    </figure>
  );
}

export interface TufteChipProps {
  readonly active: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
  readonly disabled?: boolean;
  readonly ariaLabel?: string;
}

export function TufteChip({
  active,
  onClick,
  children,
  disabled = false,
  ariaLabel,
}: TufteChipProps) {
  return (
    <button
      type="button"
      className="vb-chip"
      aria-pressed={active}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export interface TufteStatItem {
  readonly label: string;
  readonly value: string;
  readonly detail?: string;
}

export function TufteStatStrip({
  items,
  ariaLabel,
}: {
  readonly items: readonly TufteStatItem[];
  readonly ariaLabel: string;
}) {
  return (
    <dl className="vb-stat-strip" aria-label={ariaLabel}>
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
          {item.detail && <small>{item.detail}</small>}
        </div>
      ))}
    </dl>
  );
}

export function TufteScrollTable({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <div className="vb-scroll">{children}</div>;
}

export interface SvgTextLabelProps {
  readonly x: number;
  readonly y: number;
  readonly children: ReactNode;
  readonly fontSize?: number;
  readonly fontWeight?: number | string;
  readonly fill?: string;
  readonly textAnchor?: "start" | "middle" | "end";
}

export function SvgMonoText({
  x,
  y,
  children,
  fontSize = 11,
  fontWeight = 400,
  fill = "#141414",
  textAnchor = "start",
}: SvgTextLabelProps) {
  return (
    <text
      x={x}
      y={y}
      fontFamily={VAPOR_FONT_FAMILY}
      fontSize={fontSize}
      fontWeight={fontWeight}
      fill={fill}
      textAnchor={textAnchor}
    >
      {children}
    </text>
  );
}
