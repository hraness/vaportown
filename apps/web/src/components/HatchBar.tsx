import { Guides } from "./Guides";

export interface HatchBarProps {
  readonly theme?: "t-light" | "t-paper" | "t-dark" | "t-black";
  readonly label?: string;
}

export function HatchBar({ theme = "t-light", label = "VERIFIED EDGE PIPELINE" }: HatchBarProps) {
  return (
    <section className={`panel ${theme} hatch-panel`} aria-label={label}>
      <Guides />
      <div className="panel-inner hatch-row">
        <div className="ico-ring-group" aria-hidden="true">
          <span className="ico-ring" title="Protocol Spec">
            <svg viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="7" />
              <line x1="12" y1="5" x2="12" y2="19" />
            </svg>
          </span>
          <span className="ico-ring" title="Functional Core">
            <svg viewBox="0 0 24 24">
              <rect x="6" y="6" width="12" height="12" />
              <line x1="6" y1="12" x2="18" y2="12" />
            </svg>
          </span>
        </div>
        <div className="hatch" />
        <span className="idx">
          <span className="idx-num">{label}</span>
        </span>
        <div className="ico-ring-group" aria-hidden="true">
          <span className="ico-ring" title="Single Worker">
            <svg viewBox="0 0 24 24">
              <polygon points="12,4 20,18 4,18" />
            </svg>
          </span>
        </div>
      </div>
    </section>
  );
}
