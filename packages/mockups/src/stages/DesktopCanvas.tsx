import { useEffect, useRef } from "react";
import type { EvaluatedScene, TerminalTheme } from "../types.js";
import { CANVAS_HEIGHT, CANVAS_WIDTH, renderSceneToCanvas } from "../webgl/canvas-renderer.js";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";

export function DesktopCanvas({ scene, theme }: {
  readonly scene: EvaluatedScene;
  readonly theme: TerminalTheme;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latestScene = useRef(scene);
  const lastDraw = useRef("");

  useEffect(() => {
    latestScene.current = scene;
    const key = scene.revisionKey + ":" + theme.id;
    if (canvas.current && key !== lastDraw.current) {
      renderSceneToCanvas(canvas.current, scene, theme);
      lastDraw.current = key;
    }
  }, [scene, theme]);

  useEffect(() => {
    const fontSpec = `500 11px ${VAPOR_FONT_FAMILY}`;
    if (!document.fonts || document.fonts.check(fontSpec)) return;
    let active = true;
    void document.fonts.load(fontSpec).then(() => {
      if (active && canvas.current) {
        renderSceneToCanvas(canvas.current, latestScene.current, theme);
        lastDraw.current = latestScene.current.revisionKey + ":" + theme.id;
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [theme]);

  return (
    <canvas
      ref={canvas}
      width={CANVAS_WIDTH}
      height={CANVAS_HEIGHT}
      aria-label={scene.phaseLabel}
      role="img"
      className="vt-desktop-preview"
      style={{ display: "block", width: "var(--vt-preview-width, 100%)", height: "auto" }}
    />
  );
}
