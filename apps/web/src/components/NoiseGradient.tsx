export interface NoiseGradientProps {
  readonly variant?: "day" | "warm" | "dusk";
}

export function NoiseGradient({ variant = "day" }: NoiseGradientProps) {
  return (
    <div
      className="sl-noise-gradient"
      data-variant={variant}
      aria-hidden="true"
    >
      <div className="sl-noise-gradient-bg" />
      <div className="sl-noise-grain" />
    </div>
  );
}
