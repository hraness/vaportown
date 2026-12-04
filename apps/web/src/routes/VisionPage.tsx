import { Link } from "@tanstack/react-router";
import { NoiseGradient } from "../components/NoiseGradient";

export function VisionPage() {
  return (
    <div className="sl-page">
      <section className="sl-pane">
        <NoiseGradient variant="warm" />
        <div className="sl-pane-inner sl-article">
          <div className="sl-eyebrow">Vision</div>
          <h1>We are building the continuity layer for all agent work.</h1>

          <p>
            Building software today spans local laptops, remote dev boxes,
            long-running builds, browser sessions, and coding agents working in
            parallel. Yet the tools around those agents still break at every
            boundary: a 5-hour quota wall stops a refactor mid-flight, a new
            task opens a chaotic scatter of unnamed tabs, and every tool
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
          <p>
            This is our plan for the Vapor suite:
          </p>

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

          <h2>Local-first by construction</h2>
          <p>
            Your credentials, transcripts, and browser cookies belong on your
            own hardware. Vapor never asks for an account, never proxies your
            OAuth tokens through a third-party server, and collects zero
            telemetry. Every piece of the suite—<code>vapor</code>,{" "}
            <code>vapord</code>, <code>Vapor.app</code>,{" "}
            <code>vapor-browser</code>, and <code>vapor-diagrams</code>—runs
            locally and composes over plain CLI flags, HTTP, WebSockets, and
            open terminal protocols like <code>OSC 7501</code>.
          </p>

          <h2>Verified where it counts</h2>
          <p>
            A router that swaps live agent processes cannot afford subtle race
            conditions. That is why we model pool selection, lease fencing
            tokens, and <code>NoStaleOriginalStop</code> in Lean 4, TLA+, Kani,
            and deterministic simulation tests—keeping the core small, boring,
            and provably safe.
          </p>

          <div className="sl-hero-actions" style={{ justifyContent: "flex-start", marginTop: 32 }}>
            <Link to="/download" className="sl-pill-cta sl-pill-cta-lg">
              Download Vapor
            </Link>
            <Link
              to="/docs/$slug"
              params={{ slug: "verification" }}
              className="sl-pill-secondary"
            >
              Verification Guide
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
