import "./styles/coastal-demo.css";
import { useEffect, useRef, useState } from "react";
import { ModalSheet } from "@vaportown/ui";
import { HOME_SCREEN_PAGES } from "@vaportown/phonemock";
import {
  COASTAL_DURATION,
  COASTAL_PROMPT,
  COASTAL_STEPS,
  coastalStepAt,
  nextCoastalWakeDelayMs,
  type CoastalStep,
} from "./coastal-story.js";
import { COASTAL_SCENARIO_ID, getScenarioById } from "./scenarios.js";
import { DesktopCanvas } from "./stages/DesktopCanvas.js";
import { getThemeById } from "./themes.js";
import { useReducedMotion, useStageVisibility } from "./use-stage-visibility.js";
import { paintCoastalPhone, PHONE_HEIGHT, PHONE_WIDTH } from "./webgl/coastal-phone.js";

const scenario = getScenarioById(COASTAL_SCENARIO_ID);
const theme = getThemeById("tokyo-night");

function Phone({ step, page = 0, timeMs = step.sample }: { step: CoastalStep; page?: number; timeMs?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) return paintCoastalPhone(canvas.current, step, page, undefined, timeMs);
  }, [step, page, timeMs]);
  return <canvas ref={canvas} className="ps-coastal-phone" width={PHONE_WIDTH * 2} height={PHONE_HEIGHT * 2}
    role="img" aria-label={page ? `iPhone home screen, page ${page + 1}` : step.phone} />;
}

export function CoastalDemo() {
  const figure = useRef<HTMLElement>(null);
  const visible = useStageVisibility(figure);
  const reducedMotion = useReducedMotion();
  const [play, setPlay] = useState<boolean | null>(null);
  const playing = play ?? !reducedMotion;
  const [time, setTime] = useState(0);
  const timeRef = useRef(0);
  const [device, setDevice] = useState<"Mac" | "iPhone" | null>(null);
  const [page, setPage] = useState(0);
  const step = coastalStepAt(time);
  const index = COASTAL_STEPS.indexOf(step);

  // Window-gated 60–120fps RAF scheduler during active motion; sleeps via setTimeout during static reading holds.
  useEffect(() => {
    if (!playing || !visible) return;
    let cancelled = false;
    let rafId = 0;
    let timerId = 0;
    let lastNow = performance.now();

    const onFrame = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(250, Math.max(1, now - lastNow));
      lastNow = now;
      const next = (timeRef.current + dt) % COASTAL_DURATION;
      timeRef.current = next;
      setTime(next);
      schedule();
    };

    const schedule = () => {
      if (cancelled) return;
      const delay = nextCoastalWakeDelayMs(timeRef.current);
      if (delay === 0) {
        lastNow = performance.now();
        rafId = window.requestAnimationFrame(onFrame);
      } else {
        timerId = window.setTimeout(() => {
          if (cancelled) return;
          const next = (timeRef.current + delay) % COASTAL_DURATION;
          timeRef.current = next;
          setTime(next);
          schedule();
        }, delay);
      }
    };

    schedule();
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  }, [playing, visible]);

  function select(item: CoastalStep) {
    timeRef.current = item.sample;
    setTime(item.sample);
    setPlay(false);
    setPage(0);
  }

  function inspect(which: "Mac" | "iPhone") {
    select(step);
    setDevice(which);
  }

  const displayTime = play === null && reducedMotion ? step.sample : time;
  const scene = scenario.evaluate(displayTime);
  return (
    <figure id="workstation-demo" ref={figure} className="ps-coastal-demo" data-shot="hero" data-step={step.id}>
      <div className="ps-coastal-devices">
        <div className="ps-coastal-desktop">
          <DesktopCanvas scene={scene} theme={theme} />
          <button className="ps-zoom" aria-label="Enlarge Mac screen" onClick={() => inspect("Mac")}><span>Enlarge Mac ↗</span></button>
        </div>
        <div className="ps-coastal-handset">
          <Phone step={step} timeMs={displayTime} />
          <button className="ps-zoom" aria-label="Enlarge iPhone screen" onClick={() => inspect("iPhone")}><span>Enlarge iPhone ↗</span></button>
        </div>
      </div>
      <figcaption className="ps-coastal-caption">
        <div className="ps-coastal-controls" role="group" aria-label="Workstation demo playback">
          {COASTAL_STEPS.map((item) => (
            <button key={item.id} type="button" className="btn" aria-pressed={step === item} onClick={() => select(item)}>
              {item.label}
            </button>
          ))}
          <button type="button" className="btn" onClick={() => setPlay(!playing)}>{playing ? "Pause demo" : "Play demo"}</button>
        </div>
        <p>{step.caption}</p>
        <div className="ps-coastal-links">
          <details className="ps-coastal-transcript">
            <summary>Read the example prompt</summary>
            <blockquote>{COASTAL_PROMPT}</blockquote>
          </details>
          <a href="/browser#teach">Try recording this workflow ↗</a>
        </div>
      </figcaption>
      <ModalSheet isOpen={device !== null} onOpenChange={() => setDevice(null)}
        ariaLabel={`${device ?? "Device"} screen detail`} overlayClassName="ps-inspector-overlay"
        modalClassName="ps-inspector t-dark" dialogClassName="ps-inspector-content">
        {device && <>
          <div className="ps-inspector-toolbar">
            <strong>{device} · {step.label}</strong>
            <button type="button" className="btn" onClick={() => setDevice(null)}>Close</button>
          </div>
          <div className="ps-inspector-stage" data-device={device}>
            {device === "Mac" ? <DesktopCanvas scene={scene} theme={theme} /> : <Phone step={step} page={page} timeMs={displayTime} />}
          </div>
          {device === "iPhone" && step.id === "dispatch" &&
            <div className="ps-inspector-pages" role="group" aria-label="iPhone home screen pages">
              {HOME_SCREEN_PAGES.map((_, i) => <button key={i} aria-label={`Home screen page ${i + 1}`}
                aria-pressed={i === page} onClick={() => setPage(i)}>{i + 1}</button>)}
            </div>}
          <div className="ps-inspector-toolbar">
            <button type="button" className="btn" disabled={index === 0} onClick={() => select(COASTAL_STEPS[index - 1]!)}>Previous step</button>
            <button type="button" className="btn" disabled={index === COASTAL_STEPS.length - 1} onClick={() => select(COASTAL_STEPS[index + 1]!)}>Next step</button>
          </div>
          <p>{step.caption}</p>
        </>}
      </ModalSheet>
    </figure>
  );
}
