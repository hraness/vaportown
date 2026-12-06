import { useEffect, useRef, useState } from "react";
import { drawFernhillLandscape, fernhillDeployments } from "@vaportown/mockups/fernhill";
import "./browser-handoff.css";

type Page = "signin" | "verify" | "deployments";
type Handoff = "open" | "returned" | "cancelled" | "hidden";

function Landscape() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx) {
      ctx.setTransform(3, 0, 0, 3, 0, 0);
      drawFernhillLandscape(ctx);
    }
  }, []);
  return <div className="fh-landscape">
    <canvas aria-hidden="true" ref={canvas} width={900} height={1071} />
    <div className="fh-brand"><i aria-hidden="true" />Fernhill</div>
  </div>;
}

export default function BrowserHandoffDemo() {
  const [page, setPage] = useState<Page>("signin");
  const [handoff, setHandoff] = useState<Handoff>("open");
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const open = handoff === "open";
  const closed = handoff === "cancelled" || handoff === "hidden";
  useEffect(() => {
    if (moved.current) title.current?.focus({ preventScroll: true });
  }, [page, handoff]);

  function goTo(next: Page) {
    moved.current = true;
    setPage(next);
  }
  function changeHandoff(next: Handoff) {
    moved.current = true;
    setHandoff(next);
  }
  function restart() {
    goTo("signin");
    changeHandoff("open");
  }

  const instructions = {
    signin: "Sign in to Fernhill in your work profile.",
    verify: "Enter the example code from the authenticator.",
    deployments: "You’re signed in. Return the window to the agent.",
  };
  return <section className="fh-demo" aria-label="Browser sign-in example" data-page={page} data-handoff={handoff}>
    <div className="fh-titlebar">
      <span className="ps-dots" aria-hidden="true"><i /><i /><i /></span>
      <span>{closed ? "Vapor Browser" : "Fernhill Console"} · work</span>
    </div>
    {closed ? <div className="fh-closed">
      <h2 tabIndex={-1} ref={title}>{handoff === "cancelled" ? "Handoff cancelled" : "Window hidden"}</h2>
      <p>{handoff === "cancelled" ? "The window closed and the agent received a cancelled response." : "The agent has control of the work profile."}</p>
      <button className="btn" onClick={restart}>{handoff === "cancelled" ? "Retry handoff" : "Replay example"}</button>
    </div> : <>
      {page !== "deployments" ? <div className="fh-auth">
        <Landscape />
        <div className="fh-paper"><div className="fh-form">
          <div className="fh-site-name">Fernhill Console</div>
          {page === "signin" ? <>
            <h2 ref={title} tabIndex={-1}>Sign in to Fernhill</h2>
            <p>Use your work account to open the deployment console.</p>
            <dl className="fh-fields">
              <dt>Work email</dt><dd>dev@atlas-team.example</dd>
              <dt>Password</dt><dd aria-label="Masked sample password">•••••••••••</dd>
            </dl>
            <button className="fh-primary" disabled={!open} onClick={() => goTo("verify")}>Continue</button>
          </> : <>
            <h2 ref={title} tabIndex={-1}>Two-step verification</h2>
            <p>Verify the sample authenticator code for <strong>dev@atlas-team.example</strong>.</p>
            <div className="fh-code" aria-label="Sample authenticator code 419728">
              {Array.from("419728", (digit, i) => <span aria-hidden="true" key={i}>{digit}</span>)}
            </div>
            <button className="fh-primary" disabled={!open} onClick={() => goTo("deployments")}>Verify code</button>
          </>}
        </div></div>
      </div> : <div className="fh-dashboard">
        <div className="fh-brand"><i aria-hidden="true" />Fernhill <span>/ Atlas workspace</span></div>
        <div className="fh-summary">
          <h2 ref={title} tabIndex={-1}>Deployments</h2>
          <p>Recent releases for the Atlas workspace.</p>
          <table>
            <thead><tr><th>Deployment</th><th>Environment</th><th>Updated</th></tr></thead>
            <tbody>{fernhillDeployments.map(row => <tr key={row.id}><td>
              <strong>{row.project} #{row.id}</strong><small>{row.branch} · {row.sha}</small>
            </td><td>{row.target}</td><td>{row.age}</td></tr>)}</tbody>
          </table>
        </div>
      </div>}
      <div className="fh-native-footer">
        <div><div role="status">{open ? instructions[page] : "Control returned. Page stays open."}</div>
          <small>work · console.fernhill.example</small></div>
        <div className="fh-actions">{open ? <>
          <button onClick={() => changeHandoff("cancelled")}>Cancel</button>
          <button className="fh-return" onClick={() => changeHandoff("returned")}>Return to agent</button>
        </> : <>
          <button onClick={() => changeHandoff("hidden")}>Hide</button>
          <button disabled>Returned</button>
        </>}</div>
      </div>
    </>}
  </section>;
}
