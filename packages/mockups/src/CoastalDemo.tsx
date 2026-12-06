import "./styles/coastal-demo.css";
import { useEffect, useRef, useState } from "react";
import { ModalSheet } from "@vaportown/ui";
import { HOME_SCREEN_PAGES } from "@vaportown/phonemock";
import { COASTAL_DURATION, COASTAL_PROMPT, COASTAL_STEPS, coastalStepAt, type CoastalStep } from "./coastal-story.js";
import { COASTAL_SCENARIO_ID, getScenarioById } from "./scenarios.js";
import { DesktopCanvas } from "./stages/DesktopCanvas.js";
import { getThemeById } from "./themes.js";
import { useReducedMotion, useStageVisibility } from "./use-stage-visibility.js";
import { paintCoastalPhone, PHONE_HEIGHT, PHONE_WIDTH } from "./webgl/coastal-phone.js";

const scenario = getScenarioById(COASTAL_SCENARIO_ID);
const theme = getThemeById("tokyo-night");

function Phone({ step, page = 0 }: { step: CoastalStep; page?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) return paintCoastalPhone(canvas.current, step, page);
  }, [step, page]);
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
  const [device, setDevice] = useState<"Mac" | "iPhone" | null>(null);
  const [page, setPage] = useState(0);
  const step = coastalStepAt(time);
  const index = COASTAL_STEPS.indexOf(step);

  // Static beats only need a new scene at their next visual change.
  useEffect(() => {
    if (!playing || !visible) return;
    const end = COASTAL_STEPS[index + 1]?.start ?? COASTAL_DURATION;
    let next = end;
    if (step.id === "dispatch" && time < 5900) next = Math.min(5900, time + 32);
    if (step.id === "teach" || step.id === "verify") {
      const beat = Math.floor((time - step.start) / 900) + 1;
      if (beat <= 3) next = step.start + beat * 900;
    }
    const timer = window.setTimeout(() => setTime(next % COASTAL_DURATION), next - time);
    return () => window.clearTimeout(timer);
  }, [time, index, step, playing, visible]);

  function select(item: CoastalStep) {
    setTime(item.sample);
    setPlay(false);
    setPage(0);
  }

  function inspect(which: "Mac" | "iPhone") {
    select(step);
    setDevice(which);
  }

  const scene = scenario.evaluate(play === null && reducedMotion ? step.sample : time);
  return (
    <figure id="workstation-demo" ref={figure} className="ps-coastal-demo" data-shot="hero" data-step={step.id}>
      <div className="ps-coastal-devices">
        <div className="ps-coastal-desktop">
          <DesktopCanvas scene={scene} theme={theme} />
          <button className="ps-zoom" aria-label="Enlarge Mac screen" onClick={() => inspect("Mac")}><span>Enlarge Mac ↗</span></button>
        </div>
        <div className="ps-coastal-handset">
          <Phone step={step} />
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
            {device === "Mac" ? <DesktopCanvas scene={scene} theme={theme} /> : <Phone step={step} page={page} />}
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
