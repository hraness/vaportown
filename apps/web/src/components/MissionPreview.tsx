import { Link } from "@tanstack/react-router";
import { useState } from "react";
import "./mission-preview.css";

const passes = [
  {
    time: "Monday · 09:00",
    title: "Waiting for the musician",
    detail: "The agent tested the guide’s first exercise with Lantern and Lantern Soft. It asked which preset a beginner should hear first.",
    balance: "−100",
    balanceNote: "400 opening fuel − 500 used",
    next: "A reply to “Which preset opens the guide?”",
    action: "Answer with Lantern",
  },
  {
    time: "Monday · 09:00",
    title: "Answer received. Waiting for fuel.",
    detail: "The musician chose Lantern. The last pass finished 100 fuel over budget. The next pass needs 200, so Vapor keeps the answer and waits.",
    balance: "−100",
    balanceNote: "300 fuel short of the next pass",
    next: "Tuesday at 21:00, when the allowance covers a new pass.",
    action: "Advance 36 hours",
  },
  {
    time: "Tuesday · 21:00",
    title: "Back at work on the guide",
    detail: "The allowance earned 300 fuel in 36 hours. Vapor reserved 200 and opened the next pass with the musician’s answer. The agent can now rewrite the exercise around Lantern.",
    balance: "0",
    balanceNote: "200 available, then 200 reserved",
    next: "At the next checkpoint, the agent records its result and chooses when to return.",
    action: "Replay the example",
  },
] as const;

export function MissionPreview() {
  const [index, setIndex] = useState(0);
  const pass = passes[index]!;
  return (
    <section className="panel t-paper" id="missions" aria-labelledby="mission-intro">
      <div className="panel-inner">
        <div className="eyebrow-quiet">Missions</div>
        <div className="section-head">
          <h2 id="mission-intro" className="section-title">Give a project continuing attention</h2>
          <p className="section-lead">
            Write a brief and give it a fuel allowance. Each time the agent works,
            it leaves a result and a reason to return. You can change the brief,
            pause the work, or end the Mission.
          </p>
        </div>
        <div className="mission-example" role="region" aria-label="Mission example">
          <div className="mission-cover">
            <span className="mission-caption">Example Mission</span>
            <div className="mission-sleeve" aria-hidden="true"><i /></div>
            <h3>Keep the synth guide playable</h3>
            <p>Try the first exercise with each new sound pack. Update the guide when a preset changes.</p>
            <dl className="mission-policy">
              <div><dt>Allowance</dt><dd>200 fuel / day</dd></div>
              <div><dt>Savings cap</dt><dd>400 fuel</dd></div>
              <div><dt>Pass estimate</dt><dd>200 fuel</dd></div>
            </dl>
          </div>
          <div className="mission-log">
            <div aria-live="polite" aria-atomic="true">
              <span className="mission-caption">{pass.time}</span>
              <h4>{pass.title}</h4>
              <p>{pass.detail}</p>
              <div className="mission-reading">
                <div><span className="mission-caption">Available fuel</span><strong>{pass.balance}</strong></div>
                <span>{pass.balanceNote}</span>
              </div>
              <p className="mission-next"><b>What brings it back</b>{pass.next}</p>
            </div>
            <button className="btn" type="button" onClick={() => setIndex((index + 1) % passes.length)}>
              {pass.action} <span aria-hidden="true">→</span>
            </button>
          </div>
        </div>
        <p className="mission-foot">
          One fuel represents one cent of API-equivalent usage. Your subscription keeps its usual price.{" "}
          <Link to="/docs/$slug" params={{ slug: "missions" }} className="sl-link">Read the Missions guide →</Link>
        </p>
      </div>
    </section>
  );
}
