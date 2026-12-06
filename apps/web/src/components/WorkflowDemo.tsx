import { useEffect, useRef, useState } from "react";
import { fernhillDeployments as deployments } from "@vaportown/mockups/fernhill";
import "./workflow-demo.css";
import "./browser-handoff.css";

const environments = ["All", "Staging", "Production"] as const;
type Environment = typeof environments[number];
type Deployment = typeof deployments[number];
type Action = { type: "filter"; target: Environment } | { type: "inspect"; deployment: Deployment } | { type: "back" };
type Mode = "ready" | "recording" | "saved" | "approve" | "perform" | "confirm" | "complete" | "cancelled";
const name = "staging.checks";
const checks = ["Dashboard opens", "Work profile signed in", "API responds", "Export completes"];

function label(action: Action) {
  if (action.type === "filter") return action.target;
  if (action.type === "inspect") return `Deployment #${action.deployment.id}`;
  return "All deployments";
}

export default function WorkflowDemo() {
  const demo = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<Mode>("ready");
  const [steps, setSteps] = useState<Action[]>([]);
  const [cursor, setCursor] = useState(0);
  const [environment, setEnvironment] = useState<Environment>("All");
  const [detail, setDetail] = useState<Deployment>();
  const current = steps[cursor];
  const replay = mode === "approve" || mode === "perform" || mode === "confirm";
  const currentLabel = current ? label(current) : "";
  const hints: Record<Mode, string> = {
    ready: "Use the signed-in work profile to teach a workflow.",
    recording: steps.length === 0 ? "Choose Staging, then open Deployment #184." : "Demonstrate the workflow, then choose Return to agent to save it.",
    saved: `Saved ${name} to the work profile.`,
    approve: `Approve workflow action · You will click “${currentLabel}”.`,
    perform: `Click “${currentLabel}” on the page.`,
    confirm: "Check the result, then choose Return to agent.",
    complete: `Workflow completed · ${steps.length} verified ${steps.length === 1 ? "action" : "actions"}.`,
    cancelled: "Recording discarded. Start a fresh demonstration.",
  };

  useEffect(() => {
    if (mode === "ready") return;
    let next = ".wf-actions .wf-accept:enabled";
    if (mode === "recording") next = detail ? ".wf-checks-title" : "#fern-filter-staging";
    if (mode === "perform") next = 'button[data-target="true"]';
    demo.current?.querySelector<HTMLElement>(next)?.focus();
  }, [mode, detail]);

  function resetPage() {
    setEnvironment("All");
    setDetail(undefined);
    setCursor(0);
  }
  function start() {
    resetPage();
    setSteps([]);
    setMode("recording");
  }
  function available(action: Action) {
    return (mode === "recording" && steps.length < 32) || (mode === "perform" && label(action) === currentLabel);
  }
  function act(action: Action) {
    if (!available(action)) return;
    if (action.type === "filter") setEnvironment(action.target);
    setDetail(action.type === "inspect" ? action.deployment : undefined);
    if (mode === "recording") setSteps([...steps, action]);
    else setMode("confirm");
  }

  function control(action: Action, id: string, active?: boolean) {
    return <button type="button" id={id} onClick={() => act(action)} disabled={!available(action)}
      aria-pressed={active} data-target={mode === "perform" && label(action) === currentLabel || undefined}>{label(action)}</button>;
  }

  return (
    <div ref={demo} className="wf-demo" data-mode={mode} aria-label="Workflow recording example" role="region">
      <div className="wf-window">
        <div className="wf-titlebar">
          <span className="ps-dots" aria-hidden="true"><i /><i /><i /></span>
          <span>Vapor Browser · work</span>
        </div>
        <div className="wf-site">
          <header className="wf-brand">
            <span className="wf-mark" aria-hidden="true" /><b>Fernhill</b><span>Console / atlas</span>
            <span className="wf-account" title="dev@atlas-team.example">dev@atlas-team.example</span>
          </header>
          <div className="wf-content">
            {detail ? <>
              {control({ type: "back" }, "fern-deployments")}
              <h3 className="wf-checks-title" tabIndex={-1}>Deployment #{detail.id}</h3>
              <div className="wf-meta">{detail.project} / {detail.branch} · <code>{detail.sha}</code> · {detail.target}</div>
              <div className="wf-checks"><div><strong>Smoke checks</strong><span>4 of 4 passed</span></div>
                <ul>{checks.map(check => <li key={check}><span aria-hidden="true">✓</span>{check}</li>)}</ul>
              </div>
            </> : <>
              <h3>Deployments</h3>
              <p>Builds and release checks for the Atlas workspace.</p>
              <div className="wf-filters" role="group" aria-label="Environment">
                {environments.map(env => <span key={env}>{control({ type: "filter", target: env }, `fern-filter-${env.toLowerCase()}`, environment === env)}</span>)}
              </div>
              <div className="wf-deployments">
                <div className="wf-row wf-columns" aria-hidden="true"><span>Deployment</span><span>Environment</span><span>Build time</span></div>
                {deployments.filter(d => environment === "All" || environment === d.target).map(d =>
                  <div className="wf-row" key={d.id}>
                    <div>{control({ type: "inspect", deployment: d }, `fern-deploy-${d.id}`)}<small>{d.project} / {d.branch} · {d.sha}</small></div>
                    <div><span className="wf-dot" />{d.target}<small>{d.age}</small></div><span className="wf-duration">{d.duration}</span>
                  </div>)}
              </div>
            </>}
          </div>
        </div>
        <div className="wf-footer">
          <div><b role="status">{hints[mode]}</b><small>work · console.fernhill.example</small></div>
          <div className="wf-actions">
            {mode === "recording" && <>
              <button onClick={() => { resetPage(); setSteps([]); setMode("cancelled"); }}>Cancel</button>
              <button className="wf-accept" disabled={!steps.length} onClick={() => setMode("saved")}>Return to agent</button>
            </>}
            {replay && <button onClick={() => { resetPage(); setMode("saved"); }}>Stop replay</button>}
            {(mode === "ready" || mode === "cancelled") && <button className="wf-accept" onClick={start}>Start teaching</button>}
            {mode === "approve" && <button className="wf-accept" onClick={() => setMode("perform")}>Approve once</button>}
            {(mode === "perform" || mode === "confirm") && <button className="wf-accept" disabled={mode !== "confirm"}
              onClick={() => { if (cursor + 1 === steps.length) setMode("complete"); else { setCursor(cursor + 1); setMode("approve"); } }}>Return to agent</button>}
            {(mode === "saved" || mode === "complete") && <>
              <button onClick={start}>Record again</button>
              <button className="wf-accept" onClick={() => { resetPage(); setMode("approve"); }}>Replay workflow</button>
            </>}
          </div>
        </div>
      </div>
      <aside className="wf-trace" aria-label="Recorded workflow actions">
        <h3>{mode === "recording" ? "Recording" : "Workflow"}<span>{steps.length} / 32</span></h3>
        <code>{name}</code>
        {steps.length ? <ol>{steps.map((action, i) =>
          <li key={i} aria-current={replay && cursor === i ? "step" : undefined}>
            <b>{label(action)}</b>
            <small>{mode === "complete" || (replay && i < cursor) ? "Verified" : replay && cursor === i ? "In review" : "Click"}</small>
          </li>)}</ol> : <p>The controls you click while teaching will appear here in order.</p>}
      </aside>
    </div>
  );
}
