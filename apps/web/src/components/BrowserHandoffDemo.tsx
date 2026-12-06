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

function AuthenticatorSource({ seconds }: { readonly seconds: number }) {
  const r = 6.5;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(30, seconds)) / 30);
  return <div className="fh-auth-source">
    <svg className="fh-auth-emblem" viewBox="0 0 22 22" width="22" height="22" aria-hidden="true">
      <rect x="0.5" y="0.5" width="21" height="21" rx="5.5" fill="#fff" stroke="#c5d4c9" />
      <path d="M11 4.8v6.2l4.4-4.4" stroke="#4285F4" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d="M11 11l5.4 3.1" stroke="#34A853" strokeWidth="2.1" strokeLinecap="round" fill="none" />
      <path d="M11 11v6.2" stroke="#34A853" strokeWidth="2.1" strokeLinecap="round" fill="none" />
      <path d="M11 11l-5.4 3.1" stroke="#FBBC04" strokeWidth="2.1" strokeLinecap="round" fill="none" />
      <path d="M11 11L6.6 6.6" stroke="#EA4335" strokeWidth="2.1" strokeLinecap="round" fill="none" />
      <circle cx="11" cy="11" r="1.6" fill="#4285F4" />
    </svg>
    <div className="fh-auth-meta">
      <span className="fh-auth-origin">Authenticator · iPhone<span className="fh-auth-inline-code"> — 419 728</span></span>
      <small>Copied via Universal Clipboard</small>
    </div>
    <div className="fh-auth-countdown" aria-hidden="true">
      <svg viewBox="0 0 18 18" width="16" height="16">
        <circle cx="9" cy="9" r={r} fill="none" stroke="#cfddd3" strokeWidth="2" />
        <circle
          className="fh-auth-ring"
          cx="9"
          cy="9"
          r={r}
          fill="none"
          stroke={seconds <= 5 ? "#c25730" : "#1f5f4a"}
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={circumference.toFixed(2)}
          strokeDashoffset={dashOffset.toFixed(2)}
          transform="rotate(-90 9 9)"
        />
      </svg>
      <span>{seconds}s</span>
    </div>
  </div>;
}

export default function BrowserHandoffDemo() {
  const [page, setPage] = useState<Page>("signin");
  const [handoff, setHandoff] = useState<Handoff>("open");
  const [totpSec, setTotpSec] = useState(18);
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const open = handoff === "open";
  const closed = handoff === "cancelled" || handoff === "hidden";
  useEffect(() => {
    if (moved.current) title.current?.focus({ preventScroll: true });
  }, [page, handoff]);

  useEffect(() => {
    if (page !== "verify" || !open) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setTotpSec((s) => (s <= 1 ? 30 : s - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [page, open]);

  function goTo(next: Page) {
    moved.current = true;
    if (next === "verify") setTotpSec(18);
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
    {closed ? <div className="fh-closed" key={handoff}>
      <h2 tabIndex={-1} ref={title}>{handoff === "cancelled" ? "Handoff cancelled" : "Window hidden"}</h2>
      <p>{handoff === "cancelled" ? "The window closed and the agent received a cancelled response." : "The agent has control of the work profile."}</p>
      <button className="btn" onClick={restart}>{handoff === "cancelled" ? "Retry handoff" : "Replay example"}</button>
    </div> : <div className="fh-window-stage">
      {page !== "deployments" ? <div className="fh-auth">
        <Landscape />
        <div className="fh-paper"><div className="fh-form" key={page}>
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
            <AuthenticatorSource seconds={totpSec} />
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
    </div>}
  </section>;
}
