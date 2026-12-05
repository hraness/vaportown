import "@vaportown/mockups/styles.css";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  RexWindow,
  getScenarioById,
  getThemeById,
} from "@vaportown/mockups/2d";

export interface LiveMockupFrameProps {
  readonly scenarioId: "multi-agent-fleet" | "in-place-rotation" | "codex-reset-claim";
  readonly initialThemeId?: string;
  readonly wallpaper?: "indigo" | "sage" | "amber";
  readonly showDesktopChrome?: boolean;
  readonly showControls?: boolean;
  readonly startMs?: number;
  readonly menuBarStatus?: string;
}

export function LiveMockupFrame({
  scenarioId,
  initialThemeId = "tokyo-night",
  wallpaper = "indigo",
  showDesktopChrome = true,
  showControls = true,
  startMs = 0,
  menuBarStatus = "vapor · 3 ready",
}: LiveMockupFrameProps) {
  const scenario = useMemo(() => getScenarioById(scenarioId), [scenarioId]);
  const [themeId, setThemeId] = useState(initialThemeId);
  const [playing, setPlaying] = useState(true);
  const [timeMs, setTimeMs] = useState(startMs);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const visibleRef = useRef(true);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        visibleRef.current = entry ? entry.isIntersecting : true;
      },
      { threshold: 0.08 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setTimeMs(Math.round(scenario.durationMs * 0.58));
      return;
    }

    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(now - last, 100);
      last = now;
      if (visibleRef.current) {
        setTimeMs((prev) => (prev + dt) % scenario.durationMs);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, scenario.durationMs]);

  const theme = useMemo(() => getThemeById(themeId), [themeId]);
  const scene = useMemo(
    () => scenario.evaluate(timeMs),
    [scenario, timeMs],
  );

  const windowNode = (
    <div className="sl-window-wrap">
      <RexWindow scene={scene} theme={theme} />
      <div className="sl-screen-overlay" aria-hidden="true">
        <span className="sl-screen-band" />
      </div>
    </div>
  );

  return (
    <div ref={containerRef}>
      {showDesktopChrome ? (
        <div className="sl-desktop" data-wallpaper={wallpaper}>
          <div className="sl-menubar" aria-hidden="true">
            <div className="sl-menubar-left">
              <span></span>
              <span>Rex</span>
              <span className="sl-menubar-muted">Shell</span>
              <span className="sl-menubar-muted">Sessions</span>
              <span className="sl-menubar-muted">Window</span>
            </div>
            <div className="sl-menubar-right">
              <span className="sl-menubar-muted sl-menubar-status font-mono" style={{ fontSize: 11 }}>
                {menuBarStatus}
              </span>
              <span>19:08</span>
            </div>
          </div>
          {windowNode}
        </div>
      ) : (
        windowNode
      )}

      {showControls && (
        <div className="sl-mockup-caption-bar">
          <span className="font-mono" style={{ fontSize: 12 }}>
            {scene.phaseLabel}
          </span>
          <div className="sl-mockup-controls">
            <button
              type="button"
              className="sl-chip-btn"
              onClick={() => setPlaying((p) => !p)}
            >
              {playing ? "Pause" : "Play"}
            </button>
            <button
              type="button"
              className="sl-chip-btn"
              data-active={themeId === "tokyo-night"}
              onClick={() => setThemeId("tokyo-night")}
            >
              Dark
            </button>
            <button
              type="button"
              className="sl-chip-btn"
              data-active={themeId === "catppuccin-latte"}
              onClick={() => setThemeId("catppuccin-latte")}
            >
              Light
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
