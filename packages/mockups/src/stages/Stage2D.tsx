import type { CSSProperties } from "react";
import type { EvaluatedScene, TerminalTheme } from "../types.js";
import { DesktopCanvas } from "./DesktopCanvas.js";
import { RexWindow } from "../surfaces/RexWindow.js";

export interface Stage2DProps {
  readonly scene: EvaluatedScene;
  readonly theme: TerminalTheme;
}

function resolveCalloutColor(
  tone: "accent" | "ok" | "warn",
  theme: TerminalTheme,
): string {
  switch (tone) {
    case "ok":
      return theme.ok;
    case "warn":
      return theme.warn;
    case "accent":
      return theme.accent;
  }
}

export function Stage2D({ scene, theme }: Stage2DProps) {
  const isDark = theme.mode === "dark";

  const backdropStyle: CSSProperties = {
    position: "relative",
    width: "100%",
    minHeight: "520px",
    padding: "28px 24px 32px",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.stageBg,
    backgroundImage: isDark
      ? `radial-gradient(ellipse 80% 60% at 50% 0%, ${theme.accent}18, transparent 70%)`
      : `radial-gradient(ellipse 80% 60% at 50% 0%, ${theme.accent}12, transparent 70%)`,
    overflow: "hidden",
  };

  const frameStyle: CSSProperties = {
    position: "relative",
    width: "100%",
    maxWidth: "1040px",
    borderRadius: "12px",
    padding: "6px",
    backgroundColor: theme.bezel,
    border: `1px solid ${theme.chromeBorder}`,
    boxShadow: isDark
      ? "0 24px 60px rgba(0, 0, 0, 0.48), 0 2px 8px rgba(0, 0, 0, 0.3)"
      : "0 20px 48px rgba(15, 23, 42, 0.12), 0 2px 6px rgba(15, 23, 42, 0.06)",
    boxSizing: "border-box",
  };

  const innerStyle: CSSProperties = {
    borderRadius: "8px",
    overflow: "hidden",
    backgroundColor: theme.bg,
  };

  const callout = scene.callout;
  const calloutColor = callout ? resolveCalloutColor(callout.tone, theme) : theme.accent;

  const calloutStyle: CSSProperties = {
    position: "absolute",
    right: "20px",
    bottom: "20px",
    maxWidth: "320px",
    padding: "10px 12px",
    borderRadius: "8px",
    backgroundColor: isDark ? `${theme.chromeBg}ee` : `${theme.chromeBg}f5`,
    border: `1px solid ${theme.chromeBorder}`,
    borderLeft: `3px solid ${calloutColor}`,
    boxShadow: isDark
      ? "0 10px 28px rgba(0, 0, 0, 0.45)"
      : "0 10px 24px rgba(15, 23, 42, 0.12)",
    backdropFilter: "blur(8px)",
    WebkitBackdropFilter: "blur(8px)",
    pointerEvents: "none",
    zIndex: 2,
  };

  return (
    <div className="vt-mockup-stage-2d" style={backdropStyle}>
      <div className="vt-mockup-stage-2d-frame" style={frameStyle}>
        <div style={innerStyle}>
          {scene.menubar || scene.coastalStep ? (
            <DesktopCanvas scene={scene} theme={theme} />
          ) : (
            <RexWindow scene={scene} theme={theme} />
          )}
        </div>

        {callout ? (
          <div
            className="vt-mockup-callout"
            role="status"
            aria-live="polite"
            style={calloutStyle}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "7px",
                fontSize: "11px",
                fontWeight: 600,
                letterSpacing: "0.02em",
                color: calloutColor,
                marginBottom: "3px",
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: "6px",
                  height: "6px",
                  borderRadius: "999px",
                  backgroundColor: calloutColor,
                  flexShrink: 0,
                }}
              />
              <span>{callout.title}</span>
            </div>
            <div
              style={{
                fontSize: "11px",
                lineHeight: 1.45,
                color: theme.fg,
                opacity: 0.9,
              }}
            >
              {callout.detail}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
