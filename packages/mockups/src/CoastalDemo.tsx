import "./styles/coastal-demo.css";
import { useEffect, useRef, useState } from "react";
import { COASTAL_DURATION, COASTAL_PROMPT, COASTAL_STEPS, coastalStepAt } from "./coastal-story.js";
import { COASTAL_SCENARIO_ID, getScenarioById } from "./scenarios.js";
import { DesktopCanvas } from "./stages/DesktopCanvas.js";
import { getThemeById } from "./themes.js";
import { useReducedMotion, useStageVisibility } from "./use-stage-visibility.js";
import { paintCoastalPhone, PHONE_HEIGHT, PHONE_WIDTH } from "./webgl/coastal-phone.js";

const scenario = getScenarioById(COASTAL_SCENARIO_ID);
const theme = getThemeById("tokyo-night");

export function CoastalDemo() {
  const figure = useRef<HTMLElement>(null);
  const phone = useRef<HTMLCanvasElement>(null);
  const visible = useStageVisibility(figure);
  const reducedMotion = useReducedMotion();
  const [play, setPlay] = useState<boolean | null>(null);
  const playing = play ?? !reducedMotion;
  const [time, setTime] = useState<number>(0);
  const step = coastalStepAt(time);
  useEffect(() => {
    if (phone.current) paintCoastalPhone(phone.current, step);
  }, [step]);

  useEffect(() => {
    if (!playing || !visible) return;
    let previous: number | undefined;
    let frame = 0;
    const tick = (now: number) => {
      if (previous !== undefined) {
        const delta = Math.min(100, now - previous);
        setTime((current) => (current + delta) % COASTAL_DURATION);
      }
      previous = now;
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [playing, visible]);

  const displayTime = play === null && reducedMotion ? step.sample : time;
  return (
    <figure id="workstation-demo" ref={figure} className="ps-coastal-demo" data-shot="hero" data-step={step.id}>
      <div className="ps-coastal-devices">
        <div className="ps-coastal-desktop">
          <DesktopCanvas scene={scenario.evaluate(displayTime)} theme={theme} />
        </div>
        <canvas
          ref={phone}
          className="ps-coastal-phone"
          width={PHONE_WIDTH}
          height={PHONE_HEIGHT}
          role="img"
          aria-label={{
            dispatch: "iPhone home screen with the Vapor app",
            handoff: "iPhone notification asking you to sign in on the Mac",
            resume: "Vapor for iPhone showing the staging smoke checks in progress",
            done: "iPhone notification showing the staging smoke checks finished",
          }[step.id]}
        />
      </div>
      <figcaption className="ps-coastal-caption">
        <div className="ps-coastal-controls" role="group" aria-label="Workstation demo playback">
          {COASTAL_STEPS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="btn"
              aria-pressed={step === item}
              onClick={() => { setTime(item.sample); setPlay(false); }}
            >
              {item.label}
            </button>
          ))}
          <button type="button" className="btn" onClick={() => setPlay(!playing)}>
            {playing ? "Pause demo" : "Play demo"}
          </button>
        </div>
        <p>{step.caption}</p>
        <details className="ps-coastal-transcript">
          <summary>Read the example prompt</summary>
          <blockquote>{COASTAL_PROMPT}</blockquote>
        </details>
      </figcaption>
    </figure>
  );
}
