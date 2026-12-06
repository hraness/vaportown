import { SearchSelect } from "@vaportown/ui/SearchSelect";
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import type {
  CameraPreset,
  RenderMode,
  TerminalTheme,
} from "./types.js";
import {
  DEFAULT_SCENARIO_ID,
  SCENARIOS,
  getScenarioById,
} from "./scenarios.js";
import {
  DEFAULT_THEME_ID,
  TERMINAL_THEMES,
  getThemeById,
} from "./themes.js";
import { clampTime } from "./timeline.js";
import { useReducedMotion, useStageVisibility } from "./use-stage-visibility.js";
import { Stage2D } from "./stages/Stage2D.js";

const LazyStageWebGL = lazy(() => import("./stages/StageWebGL.js"));

export interface MockupStageProps {
  readonly initialScenarioId?: string | undefined;
  readonly initialThemeId?: string | undefined;
  readonly initialMode?: RenderMode | undefined;
  readonly autoPlay?: boolean | undefined;
  readonly variant?: "studio" | "hero" | undefined;
}

type PlaybackSpeed = 0.5 | 1 | 2;

const PLAYBACK_SPEEDS: readonly PlaybackSpeed[] = [0.5, 1, 2];

const CAMERA_PRESETS: readonly {
  readonly id: CameraPreset;
  readonly label: string;
}[] = [
  { id: "hero", label: "Hero" },
  { id: "isometric", label: "Iso" },
  { id: "front", label: "Front" },
  { id: "side", label: "Side" },
];

function formatTimecode(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalTenths = Math.floor(safeMs / 100);
  const tenths = totalTenths % 10;
  const totalSeconds = Math.floor(totalTenths / 10);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return `${mm}:${ss}.${String(tenths)}`;
}

function findOppositeModeTheme(current: TerminalTheme): TerminalTheme | undefined {
  const targetMode = current.mode === "dark" ? "light" : "dark";
  const sameFamily = TERMINAL_THEMES.find(
    (t) => t.mode === targetMode && t.family === current.family,
  );
  if (sameFamily) {
    return sameFamily;
  }
  return TERMINAL_THEMES.find((t) => t.mode === targetMode);
}

export function MockupStage({
  initialScenarioId,
  initialThemeId,
  initialMode = "3d",
  autoPlay = true,
  variant = "studio",
}: MockupStageProps) {
  const [scenarioId, setScenarioId] = useState<string>(
    () => initialScenarioId ?? DEFAULT_SCENARIO_ID,
  );
  const [themeId, setThemeId] = useState<string>(
    () => initialThemeId ?? DEFAULT_THEME_ID,
  );
  const [mode, setMode] = useState<RenderMode>(initialMode);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("hero");
  const [play, setPlay] = useState<boolean | null>(null);
  const reducedMotion = useReducedMotion();
  const playing = play ?? (autoPlay && !reducedMotion);
  const stageRef = useRef<HTMLDivElement>(null);
  const visible = useStageVisibility(stageRef);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [timeMs, setTimeMs] = useState<number>(0);

  const scenario = getScenarioById(scenarioId);
  const theme = getThemeById(themeId);
  const durationMs = scenario.durationMs;
  const clampedTime = clampTime(timeMs, durationMs);

  const scene = useMemo(
    () => scenario.evaluate(clampedTime),
    [scenario, clampedTime],
  );

  const darkThemes = useMemo(
    () => TERMINAL_THEMES.filter((t) => t.mode === "dark"),
    [],
  );
  const lightThemes = useMemo(
    () => TERMINAL_THEMES.filter((t) => t.mode === "light"),
    [],
  );

  const lastFrameRef = useRef<number | null>(null);
  const timeMsRef = useRef<number>(clampedTime);
  const lastCommittedTimeRef = useRef<number>(clampedTime);
  const lastRevRef = useRef<string>(scene.revisionKey);

  useEffect(() => {
    if (variant === "hero" || !playing || !visible || durationMs <= 0) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;

    const tick = (now: number) => {
      const prev = lastFrameRef.current;
      lastFrameRef.current = now;

      if (prev !== null) {
        const delta = Math.min(Math.max(now - prev, 0), 100);
        const rawNext = timeMsRef.current + delta * speed;
        const nextTime = rawNext >= durationMs ? rawNext % durationMs : rawNext;
        timeMsRef.current = nextTime;

        const nextScene = scenario.evaluate(nextTime);
        if (
          nextScene.revisionKey !== lastRevRef.current ||
          Math.floor(nextTime / 100) !==
            Math.floor(lastCommittedTimeRef.current / 100)
        ) {
          lastRevRef.current = nextScene.revisionKey;
          lastCommittedTimeRef.current = nextTime;
          setTimeMs(nextTime);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      lastFrameRef.current = null;
    };
  }, [variant, playing, visible, speed, durationMs, scenario]);

  const handleSelectScenario = useCallback((nextId: string) => {
    const nextScenario = getScenarioById(nextId);
    timeMsRef.current = 0;
    lastCommittedTimeRef.current = 0;
    lastRevRef.current = nextScenario.evaluate(0).revisionKey;
    setScenarioId(nextId);
    setTimeMs(0);
  }, []);

  const handleTogglePlay = useCallback(() => {
    setPlay(!playing);
  }, [playing]);

  const handleRestart = useCallback(() => {
    timeMsRef.current = 0;
    lastCommittedTimeRef.current = 0;
    lastRevRef.current = scenario.evaluate(0).revisionKey;
    setTimeMs(0);
  }, [scenario]);

  const handleCycleSpeed = useCallback(() => {
    setSpeed((current) => {
      const idx = PLAYBACK_SPEEDS.indexOf(current);
      const next = PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length];
      return next ?? 1;
    });
  }, []);

  const handleFlipThemeMode = useCallback(() => {
    const next = findOppositeModeTheme(theme);
    if (next) {
      setThemeId(next.id);
    }
  }, [theme]);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.code !== "Space") {
        return;
      }
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "BUTTON" || tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") {
        return;
      }
      event.preventDefault();
      handleTogglePlay();
    },
    [handleTogglePlay],
  );

  const rootStyle: CSSProperties = {
    display: "flex",
    flexDirection: "column",
    width: "100%",
    borderRadius: "12px",
    overflow: "hidden",
    border: `1px solid ${theme.chromeBorder}`,
    backgroundColor: theme.chromeBg,
    color: theme.fg,
    fontSize: "12px",
    lineHeight: 1.4,
    outline: "none",
  };

  const barStyle: CSSProperties = {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "10px 14px",
    padding: "10px 14px",
    backgroundColor: theme.chromeBg,
  };

  const groupStyle: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    flexWrap: "wrap",
  };

  const segmentedStyle: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    padding: "2px",
    borderRadius: "7px",
    backgroundColor: theme.surface,
    border: `1px solid ${theme.border}`,
    gap: "2px",
  };

  const pillButtonStyle = (active: boolean): CSSProperties => ({
    appearance: "none",
    border: `1px solid ${active ? theme.accent : "transparent"}`,
    backgroundColor: active ? `${theme.accent}1f` : "transparent",
    color: active ? theme.fg : theme.muted,
    fontSize: "11px",
    fontWeight: active ? 600 : 500,
    padding: "4px 9px",
    borderRadius: "6px",
    cursor: "pointer",
    lineHeight: 1.3,
    whiteSpace: "nowrap",
    transition: "background-color 120ms ease, color 120ms ease, border-color 120ms ease",
  });

  const segmentButtonStyle = (active: boolean): CSSProperties => ({
    appearance: "none",
    border: "none",
    backgroundColor: active ? theme.selection : "transparent",
    color: active ? theme.fg : theme.muted,
    fontSize: "11px",
    fontWeight: active ? 600 : 500,
    padding: "3px 8px",
    borderRadius: "5px",
    cursor: "pointer",
    lineHeight: 1.3,
    whiteSpace: "nowrap",
  });

  const controlButtonStyle: CSSProperties = {
    appearance: "none",
    border: `1px solid ${theme.border}`,
    backgroundColor: theme.surface,
    color: theme.fg,
    fontSize: "11px",
    fontWeight: 500,
    padding: "4px 8px",
    borderRadius: "6px",
    cursor: "pointer",
    lineHeight: 1.3,
    whiteSpace: "nowrap",
  };

  const loadingFallback = (
    <div
      className="vt-mockup-stage-loading"
      style={{
        minHeight: "520px",
        width: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: theme.stageBg,
        color: theme.muted,
        fontSize: "12px",
        letterSpacing: "0.02em",
      }}
    >
      Loading WebGL stage…
    </div>
  );

  if (variant === "hero") {
    return (
      <div
        ref={stageRef}
        className="vt-mockup-hero-stage"
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          background: "#e6b88e",
          overflow: "hidden",
        }}
      >
        <Suspense
          fallback={
            <div
              style={{
                width: "100%",
                height: "100%",
                background:
                  "linear-gradient(180deg, #b88b76 0%, #e6b88e 58%, #c79a74 100%)",
              }}
              aria-hidden="true"
            />
          }
        >
          <LazyStageWebGL
            scene={scene}
            theme={theme}
            cameraPreset={cameraPreset}
            onCameraPresetChange={setCameraPreset}
            hideCallout
          />
        </Suspense>
        <button
          type="button"
          className="vt-coastal-playback"
          style={{
            ...controlButtonStyle,
            position: "absolute",
            zIndex: 21,
            insetBlockStart: "14px",
            insetInlineStart: "14px",
          }}
          onClick={handleTogglePlay}
        >
          {playing ? "Pause demo" : "Play demo"}
        </button>
      </div>
    );
  }

  return (
    <div
      ref={stageRef}
      className="vt-mockup-stage"
      data-playing={playing && visible ? "true" : "false"}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      style={rootStyle}
      aria-label="Interactive Rex mockup stage"
    >
      {/* Top Tufte-inspired control bar */}
      <div
        className="vt-mockup-toolbar"
        style={{
          ...barStyle,
          borderBottom: `1px solid ${theme.chromeBorder}`,
        }}
      >
        {/* Scenario switcher pills */}
        <div
          className="vt-mockup-scenarios"
          role="group"
          aria-label="Scenarios"
          style={groupStyle}
        >
          {SCENARIOS.map((item) => {
            const active = item.id === scenario.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                title={item.subtitle}
                onClick={() => handleSelectScenario(item.id)}
                style={pillButtonStyle(active)}
              >
                {item.title}
              </button>
            );
          })}
        </div>

        {/* Right cluster: Render mode, Camera presets (3D), Theme selector + Dark/Light flip */}
        <div style={{ ...groupStyle, gap: "8px" }}>
          {/* 2D / 3D WebGL segmented toggle */}
          <div
            role="group"
            aria-label="Render mode"
            style={segmentedStyle}
          >
            <button
              type="button"
              aria-pressed={mode === "2d"}
              onClick={() => setMode("2d")}
              style={segmentButtonStyle(mode === "2d")}
            >
              2D
            </button>
            <button
              type="button"
              aria-pressed={mode === "3d"}
              onClick={() => setMode("3d")}
              style={segmentButtonStyle(mode === "3d")}
            >
              3D WebGL
            </button>
          </div>

          {/* Camera presets (only in 3D mode) */}
          {mode === "3d" ? (
            <div
              role="group"
              aria-label="Camera presets"
              style={segmentedStyle}
            >
              {CAMERA_PRESETS.map((preset) => {
                const active = cameraPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCameraPreset(preset.id)}
                    style={segmentButtonStyle(active)}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          ) : null}

          {/* Theme selector + quick Dark/Light flip */}
          <div className="vt-terminal-theme-picker" style={{
            "--select-bg": theme.surface, "--select-ink": theme.fg, "--select-muted": theme.muted,
            "--select-rule": theme.border, "--select-active": theme.chromeBg,
          } as CSSProperties}>
            <SearchSelect
              aria-label="Terminal theme"
              value={theme.id}
              onChange={(e) => setThemeId(e.target.value)}
            >
              <optgroup label="Dark">
                {darkThemes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Light">
                {lightThemes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </optgroup>
            </SearchSelect>

            <button
              type="button"
              onClick={handleFlipThemeMode}
              title={`Switch to ${theme.mode === "dark" ? "light" : "dark"} theme`}
              aria-label={`Switch to ${theme.mode === "dark" ? "light" : "dark"} theme`}
              style={controlButtonStyle}
            >
              {theme.mode === "dark" ? "☀ Light" : "☾ Dark"}
            </button>
          </div>
        </div>
      </div>

      {/* Stage viewport */}
      <div
        className="vt-mockup-viewport"
        style={{
          position: "relative",
          width: "100%",
          backgroundColor: theme.stageBg,
        }}
      >
        {mode === "2d" ? (
          <Stage2D scene={scene} theme={theme} />
        ) : (
          <Suspense fallback={loadingFallback}>
            <LazyStageWebGL
              scene={scene}
              theme={theme}
              cameraPreset={cameraPreset}
              onCameraPresetChange={setCameraPreset}
            />
          </Suspense>
        )}
      </div>

      {/* Bottom Playback & Timeline Scrubber bar */}
      <div
        className="vt-mockup-scrubber-bar"
        style={{
          ...barStyle,
          borderTop: `1px solid ${theme.chromeBorder}`,
          flexWrap: "nowrap",
          gap: "10px",
        }}
      >
        <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={playing ? "Pause" : "Play"}
            title="Play / Pause (Space)"
            style={{
              ...controlButtonStyle,
              minWidth: "66px",
              textAlign: "center",
              borderColor: playing ? theme.border : theme.accent,
            }}
          >
            {playing ? "❚❚ Pause" : "▶ Play"}
          </button>

          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart scenario"
            title="Restart"
            style={controlButtonStyle}
          >
            ↺
          </button>

          <button
            type="button"
            onClick={handleCycleSpeed}
            aria-label={`Playback speed ${String(speed)}x`}
            title="Cycle playback speed"
            style={{
              ...controlButtonStyle,
              minWidth: "42px",
              textAlign: "center",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {speed}×
          </button>
        </div>

        <input
          type="range"
          aria-label="Timeline scrubber"
          min={0}
          max={durationMs}
          step={50}
          value={clampedTime}
          onChange={(e) => {
            const next = clampTime(Number(e.target.value), durationMs);
            timeMsRef.current = next;
            lastCommittedTimeRef.current = next;
            lastRevRef.current = scenario.evaluate(next).revisionKey;
            setTimeMs(next);
          }}
          style={{
            flex: 1,
            minWidth: "80px",
            accentColor: theme.accent,
            cursor: "pointer",
            margin: 0,
          }}
        />

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "10px",
            flexShrink: 0,
            maxWidth: "45%",
          }}
        >
          <span
            className="vt-mockup-phase"
            title={scene.phaseLabel}
            style={{
              fontSize: "11px",
              color: theme.muted,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {scene.phaseLabel}
          </span>
          <span
            className="vt-mockup-timecode"
            style={{
              fontSize: "11px",
              color: theme.fg,
              fontVariantNumeric: "tabular-nums",
              whiteSpace: "nowrap",
            }}
          >
            {formatTimecode(clampedTime)} / {formatTimecode(durationMs)}
          </span>
        </div>
      </div>
    </div>
  );
}
