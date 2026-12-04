import { Link } from "@tanstack/react-router";
import { Guides } from "../components/Guides";
import { HatchBar } from "../components/HatchBar";
import { TerminalFrame } from "../components/TerminalFrame";

export function HomePage() {
  return (
    <>
      <section className="panel t-dark hero-panel">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule">
            <span>
              <strong>00 // VAPOR.TOWN</strong> — EDGE FOUNDATION
            </span>
            <span>WORKERD + D1 + EMAIL SERVICE</span>
            <span>TLA+ · LEAN 4 · DST · PBT</span>
          </div>

          <div className="hero-grid">
            <div className="hero-claim-col">
              <div className="idx">
                <span className="idx-num">01</span>
                <span>SINGLE-WORKER VERIFIED ARCHITECTURE</span>
              </div>
              <h1 className="hero-claim">
                Formally verified edge software. Zero Node bloat.
              </h1>
              <p className="hero-sub">
                A production Cloudflare Workers monorepo engineered for human
                operators and autonomous agent swarms: pure functional domain
                core, TLA+ &amp; Lean 4 auth proofs, deterministic simulation
                testing, and dual HTML + Markdown documentation.
              </p>
              <div className="cta-row">
                <Link
                  to="/docs/$slug"
                  params={{ slug: "getting-started" }}
                  className="btn btn-primary"
                >
                  Read Docs →
                </Link>
                <Link to="/auth" className="btn">
                  Try Auth Console
                </Link>
                <a href="/llms.txt" className="btn">
                  /llms.txt
                </a>
              </div>
            </div>

            <div className="hero-term-col">
              <TerminalFrame
                title="Quickstart // Local Worker"
                commands={[
                  "git clone https://github.com/hraness/vaportown.git",
                  "cd vaportown && npm ci",
                  "npm run dev",
                  "npm run test:all && npm run verify:public",
                ]}
              />
            </div>
          </div>

          <div className="wordmark-wrap" aria-hidden="true">
            <svg
              className="wordmark-svg"
              viewBox="0 0 1200 185"
              preserveAspectRatio="xMidYMax meet"
              role="img"
            >
              <text
                x="600"
                y="168"
                textAnchor="middle"
                fill="currentColor"
                fontFamily="Archivo, Helvetica Neue, sans-serif"
                fontWeight="900"
                fontSize="196"
                letterSpacing="-8"
              >
                VAPOR.TOWN
              </text>
            </svg>
          </div>
        </div>
      </section>

      <HatchBar theme="t-light" label="01 // SWARM-SAFE BOUNDARIES" />

      <section className="panel t-paper">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule">
            <span>
              <strong>01 // ARCHITECTURE</strong> — FUNCTIONAL CORE / IMPERATIVE SHELL
            </span>
            <span>STRICT PROJECT REFERENCES</span>
          </div>

          <div className="section-head">
            <h2 className="section-title">
              Hard package boundaries built for parallel agents.
            </h2>
            <p className="section-lead">
              Every module declares exact ownership. Contracts freeze types,
              domain stays 100% deterministic, and Cloudflare adapters remain
              thin swappable shells.
            </p>
          </div>

          <div className="cols-4">
            <article className="col-card">
              <span className="idx">
                <span className="idx-num">01.1</span>
                <span>CORE</span>
              </span>
              <h3>Functional Core</h3>
              <p>
                Pure auth state machine with injectable ClockPort, RngPort, and
                CryptoPort. Zero hidden globals, zero network calls.
              </p>
              <div className="col-meta">packages/contracts → packages/domain</div>
            </article>

            <article className="col-card">
              <span className="idx">
                <span className="idx-num">01.2</span>
                <span>EDGE</span>
              </span>
              <h3>Single Worker</h3>
              <p>
                Vite + @cloudflare/vite-plugin bundles static React 19 assets
                and API/Markdown Worker routes into one deployable unit.
              </p>
              <div className="col-meta">apps/web/src/worker.ts + ASSETS</div>
            </article>

            <article className="col-card">
              <span className="idx">
                <span className="idx-num">01.3</span>
                <span>DATA</span>
              </span>
              <h3>D1 + Email Service</h3>
              <p>
                Additive SQL migrations, 100-parameter safe batching, atomic
                token consumption, and native Cloudflare Email Service dispatch.
              </p>
              <div className="col-meta">packages/db + packages/adapters</div>
            </article>

            <article className="col-card">
              <span className="idx">
                <span className="idx-num">01.4</span>
                <span>HYGIENE</span>
              </span>
              <h3>Public By Default</h3>
              <p>
                FSL-1.1-MIT license, zero committed Cloudflare IDs, SHA-pinned
                GitHub Actions, and gated workflow_run production deploys.
              </p>
              <div className="col-meta">npm run verify:public</div>
            </article>
          </div>
        </div>
      </section>

      <section className="panel t-light">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule">
            <span>
              <strong>02 // VERIFICATION</strong> — FIVE-LAYER ASSURANCE PYRAMID
            </span>
            <span>SPECS → ORACLE → SIMULATION → WORKERD</span>
          </div>

          <div className="section-head">
            <h2 className="section-title">
              From TLA+ protocol invariants down to real D1 SQL.
            </h2>
            <p className="section-lead">
              The authentication state machine is mirrored 1:1 across TLA+, Lean
              4 (zero Mathlib), fast-check differential tests, seeded DST, and
              Miniflare integration.
            </p>
          </div>

          <div className="pyramid-grid">
            <div className="pyramid-list">
              <div className="pyramid-row">
                <span className="idx">
                  <span className="idx-num">02.1</span>
                </span>
                <span className="pyramid-name">TLA+ Model</span>
                <span className="pyramid-desc">
                  Exhaustively checks single-use magic links, revoked session
                  isolation, and monotonic passkey counters via TLC.
                </span>
              </div>
              <div className="pyramid-row">
                <span className="idx">
                  <span className="idx-num">02.2</span>
                </span>
                <span className="pyramid-name">Lean 4 Proofs</span>
                <span className="pyramid-desc">
                  Zero-Mathlib algebraic proofs plus an executable JSON oracle
                  compiled directly in CI.
                </span>
              </div>
              <div className="pyramid-row">
                <span className="idx">
                  <span className="idx-num">02.3</span>
                </span>
                <span className="pyramid-name">Property Tests</span>
                <span className="pyramid-desc">
                  fast-check generates random command sequences and diffs the
                  TypeScript domain against the Lean 4 reference oracle.
                </span>
              </div>
              <div className="pyramid-row">
                <span className="idx">
                  <span className="idx-num">02.4</span>
                </span>
                <span className="pyramid-name">Deterministic Sim</span>
                <span className="pyramid-desc">
                  Seeded DST injects clock skew, duplicate deliveries, and
                  retries with exact single-seed replay.
                </span>
              </div>
              <div className="pyramid-row">
                <span className="idx">
                  <span className="idx-num">02.5</span>
                </span>
                <span className="pyramid-name">Workerd Integration</span>
                <span className="pyramid-desc">
                  Tests real Worker routes, D1 SQL atomicity, cookies,
                  /docs/*.md, and /llms.txt in Miniflare.
                </span>
              </div>
            </div>

            <div className="pyramid-aside">
              <TerminalFrame
                title="Verification Pyramid Commands"
                commands={[
                  "npm run spec:tla",
                  "npm run spec:lean",
                  "npm run test:pbt",
                  "DST_SEED=20261204 npm run test:dst",
                  "npm run test:integration",
                ]}
              />
              <div className="cta-row">
                <Link
                  to="/docs/$slug"
                  params={{ slug: "verification" }}
                  className="btn btn-primary"
                >
                  Inspect Verification Docs →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <HatchBar theme="t-dark" label="03 // HUMAN + MACHINE DOCS & AUTH" />

      <section className="panel t-dark">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule">
            <span>
              <strong>03 // RUNTIME SURFACES</strong> — DOCS &amp; PASSWORDLESS AUTH
            </span>
            <span>HTML · MARKDOWN · LLMS.TXT · WEBAUTHN</span>
          </div>

          <div className="hero-grid" style={{ marginBottom: 0 }}>
            <div className="hero-claim-col">
              <h2 className="section-title" style={{ marginBottom: 14 }}>
                Every doc page ships as raw Markdown for agents.
              </h2>
              <p className="hero-sub">
                Browse the editorial docs at <code>/docs/:slug</code>, fetch
                clean Markdown at <code>/docs/:slug.md</code>, or feed{" "}
                <code>/llms.txt</code> directly into your coding agent. Test
                passwordless Magic Links and replay-proof Passkey counters live
                in the interactive Auth console.
              </p>
              <div className="cta-row">
                <Link
                  to="/docs/$slug"
                  params={{ slug: "auth" }}
                  className="btn btn-primary"
                >
                  Auth State Machine
                </Link>
                <Link to="/auth" className="btn">
                  Open /auth Console
                </Link>
                <a href="/docs/getting-started.md" className="btn">
                  View Raw .md
                </a>
              </div>
            </div>

            <div className="hero-term-col">
              <TerminalFrame
                title="Agent-Readable Endpoints"
                commands={[
                  "curl -s https://vapor.town/llms.txt",
                  "curl -s https://vapor.town/docs/verification.md",
                  "curl -s https://vapor.town/sitemap.xml",
                  "curl -s https://vapor.town/api/health",
                ]}
              />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
