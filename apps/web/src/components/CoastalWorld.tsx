import { Suspense, lazy, useEffect, useRef, type RefObject } from "react";

const Stage = lazy(() =>
  import("@vaportown/mockups").then(({ MockupStage }) => ({ default: MockupStage })),
);

export function CoastalWorld({ footer }: { readonly footer: RefObject<HTMLDivElement | null> }) {
  const world = useRef<HTMLElement>(null);

  useEffect(() => {
    const overlay = footer.current;
    const scene = world.current;
    if (!scene || !overlay) return;
    const measure = () => {
      scene.style.setProperty("--vt-stage-bleed-bottom", `${overlay.getBoundingClientRect().height}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(overlay);
    return () => observer.disconnect();
  }, [footer]);

  return (
    <section ref={world} aria-label="Vapor 3D workstation showcase" className="home-showcase-stage">
      <Suspense fallback={<div className="home-showcase-preview" aria-hidden="true" />}>
        <Stage variant="hero" initialScenarioId="coastal-handoff" initialThemeId="tokyo-night" />
      </Suspense>
    </section>
  );
}
