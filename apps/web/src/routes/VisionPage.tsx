import { Link } from "@tanstack/react-router";

export function VisionPage() {
  return (
    <section className="panel t-paper">
      <div className="panel-inner sl-article">
        <div className="eyebrow-quiet">Vision · vapor.town</div>
        <h1>We are building the continuity layer for all agent work.</h1>

        <p>
          Building software today spans local laptops, remote dev boxes,
          long-running builds, browser sessions, and coding agents working in
          parallel. Yet the tools around those agents still break at every
          boundary: a 5-hour quota wall stops a refactor mid-flight, a new task
          opens a chaotic scatter of unnamed tabs, and every tool
          re-authenticates its own disposable browser profile.
        </p>

        <p>
          We admire what{" "}
          <a
            href="https://www.superlogical.com/rex"
            target="_blank"
            rel="noreferrer"
            className="sl-link"
          >
            Superlogical
          </a>{" "}
          is building with Rex: a durable multiplexer for all work. Vapor sits
          quietly alongside that layer—making sure the coding agents running
          inside your sessions stay organized, funded by your local
          subscriptions, and uninterrupted for hours at a time.
        </p>

        <h2>What we are building</h2>
        <ol className="sl-plan-list">
          <li>
            <span className="sl-plan-num">01</span>
            <span>Make single-pane subscription rotation invisible.</span>
          </li>
          <li>
            <span className="sl-plan-num">02</span>
            <span>Make parallel task dispatch self-organizing.</span>
          </li>
          <li>
            <span className="sl-plan-num">03</span>
            <span>Make the whole suite local-first, verifiable, and composable.</span>
          </li>
        </ol>

        <div className="cta-row" style={{ marginTop: 24 }}>
          <Link to="/download" className="btn btn-primary">
            Download Vapor
          </Link>
          <Link
            to="/docs/$slug"
            params={{ slug: "verification" }}
            className="btn"
          >
            Verification Guide
          </Link>
        </div>
      </div>
    </section>
  );
}
