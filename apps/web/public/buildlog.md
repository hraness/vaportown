# Building Vapor

> 233 commits across eight repositories in 32 hours and 35 minutes.

The first indexed commit belongs to the terminal router on December 4. Across the next 32 hours, eight repositories took shape—spanning Rust session routing, native macOS and iOS companions, a WebKit agent browser, inline SVG diagrams, generative music, an agent forum, and vapor.town. The operator’s prompts show how the work spread and which decisions became checks that later changes had to pass.

- **Canonical URL**: https://vapor.town/buildlog
- **JSON Feed**: https://vapor.town/buildlog.json
- **Commits**: 233 across 8 repositories (7.2 commits/hr)
- **Chapters**: 13 strategic waves (233/233 commits covered)
- **Diff Volume**: +323,155 / -54,448 across 2,647 file changes
- **Updated**: 2026-12-06T01:07:00Z

## How the work is steered

### Choose the checks

Fault tests exercised session swaps. Formal checks covered a small set of core behaviors.

> where to use each tool... goal is to maintain velocity

### Ask for another pass

The second audit found room to lower the web client’s gzip ceiling. Later changes had to fit inside it.

> do all of them and then audit again

### Spend the wait

While releases ran, the operator asked agents to inspect CI across the repositories. Cache and job-scope changes followed.

> while we wait can we audit ci

### Pick one reference

One choice settled the mark for the website header, favicon and repository guides.

> ok lets use the euler spiral one

### Ask how failure looks

The resulting doctor command reported daemon, pool and plugin state. Native scenarios gave reviewers failures they could replay.

> make sure we have amazing observability

A short follow-up carries earlier context. The useful instruction identifies the next decision and keeps the result available to later work.

## Foundations & Ratchets

Each check matches the failure class it prevents while keeping local tests under seconds and parallel Linux CI under a minute. When an audit or bug fix lands, the check or bound tightens in git so later changes inherit the constraint.

### Five-layer verification stack

#### 01. Types & zero-I/O boundaries (Every file · <1s incremental)

**Principle:** Parse at the edge and keep domain packages free of I/O.

Frozen contracts and pure cores (Rust newtypes LeaseToken, SwapEpoch, and BasisPoints; @vaportown/domain; and Linux-tested VaporMacCore) sit behind injectable Clock, Rng, and Crypto ports. Freezing contracts first lets parallel agents work across adapters and UI simultaneously without merge conflicts or hidden side effects.

- **Tools**: tsc -b · clippy -D warnings · -warnings-as-errors · verify-repo · cargo-deny
- **Boundary**: 100% of code; pure packages forbid fetch, filesystem, database, and UI imports
- **Payoff — Strict tsc caught a dead edges field** ([vapor-diagrams #9](https://github.com/vaportown/vapor-diagrams/pull/9), Wave 06): Enabling strict TypeScript compiler gates in CI flagged a nonexistent edges property in vapor-diagrams that runtime JS tests had missed.
- **Payoff — Fleet-wide zero-I/O & SHA-pinned CI gates** ([vapor #10](https://github.com/vaportown/vapor/pull/10), Wave 05): Blocked impure imports inside core crates and packages, pinned 40-char Action SHAs, and denied yanked crates across the suite.

#### 02. Property tests & differential oracles (Pure parsers, reducers & boundaries)

**Principle:** Generate adversarial inputs instead of hand-picking examples.

proptest (Rust) and fast-check (TypeScript) feed arbitrary byte chunking, control characters, SQL parameter counts, and command traces into pure parsers and reducers. Where a Lean 4 kernel exists, PBT compares the production TypeScript state machine directly against the compiled Lean CLI oracle so proof and runtime cannot drift.

- **Tools**: proptest · fast-check · Lean 4 stdin/stdout differential oracle
- **Boundary**: Every parser, serializer, SQL chunker, HTML/SVG escaper, and pure state reducer
- **Payoff — proptest caught OSC 8 terminal escape injection** ([vapor 45ae6cc](https://github.com/vaportown/vapor/commit/45ae6cc8607d0825bb4bf8fbfcf3c0be127d4f17), Wave 01): Generated C0/C1 control characters inside hyperlink URLs and labels broke out of OSC 8 sequences in vapor-tui, prompting control-byte sanitization.
- **Payoff — Replaced backtracking regexes with bounded scans** ([vaportown #62](https://github.com/vaportown/vaportown/pull/62), Wave 09): Swapped polynomial regex matching in the buildlog transcript reader for linear marker scans backed by adversarial and fast-check regressions.
- **Payoff — Locked SVG label escaping against XSS** ([vapor-diagrams #8](https://github.com/vaportown/vapor-diagrams/pull/8), Wave 06): Added untrusted-input escaping invariants across inline diagram rendering while ratcheting vapor-diagrams checks.

#### 03. Seeded deterministic simulation (Concurrent swaps, relays & faults)

**Principle:** Collapse async races and dropped frames into one integer seed.

Multi-step stateful flows (in-place PTY account swaps, WebKit quota-reset claims, passkey races, and Durable Object Cloud Relay queues) run on virtual clocks under aggressive fault injection. Invariants execute on every tick; any failure replays from DST_SEED=<n>, and 100 seeds × 200 ticks finish in under 2 seconds in release.

- **Tools**: vapor-sim FaultConfig · tests/dst · validate_trace.py (TLA+ trace check)
- **Boundary**: Concurrent state machines, retries, webhooks, and PTY lifecycles; zero wall-clock sleeps
- **Payoff — Simulated lost connections & mid-swap typing before live use** ([vapor 55df16d](https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131), Wave 01): vapor-sim paired deterministic chaos faults with TLA+ trace checking to exercise live terminal account rotation safely.
- **Payoff — 100-seed reset-claim DST & warm-test timing separation** ([vapor #26](https://github.com/vaportown/vapor/pull/26), Wave 05): Pre-compiled Rust tests before timing workspace_test_ms and separated debug from release bounds on 100-seed simulation runs.

#### 04. Real runtimes & ra journeys (SQLite, sockets & rendered screens)

**Principle:** Replay the rendered screen and recovery path, not just HTTP 200.

Integration suites hit real workerd/SQLite migrations, loopback sockets, and a byte-identical cloud-contract-v1.json shared across TypeScript, Rust, and Swift. On top of passing APIs, ra check and ra walk drive real web views (1440px down to 320px touch phones) and offscreen macOS views to check computed WCAG contrast, overflow, focus, and recovery.

- **Tools**: workerd + D1 SQLite · cloud-contract-v1.json · ra check & ra walk · vapor doctor
- **Boundary**: Runtime boundaries, open menus/modals, 320px layouts, and deterministic scenario harnesses
- **Payoff — ra check caught mobile glyph overlap & comment contrast** ([vaportown #52](https://github.com/vaportown/vaportown/pull/52), Wave 08): Visual checks flagged narrow-screen icon overlap and low-contrast code comments on vapor.town after unit and type checks had passed.
- **Payoff — Paired vapor doctor --json with native scenario replay** ([vapor-mac #13](https://github.com/vaportown/vapor-mac/pull/13), Wave 06): Added a single JSON health check across daemon, pool, and plugins alongside a mock-daemon UI dogfood harness for Vapor.app.

#### 05. Bounded formal models & proofs (Critical ~5% protocol & byte core)

**Principle:** Prove the small state core and keep formal ceremony off UI glue.

Heavy tools are reserved for tiny, load-bearing protocols and untrusted byte parsers, and explicitly banned from UI chrome and CRUD. TLA+ (TLC) and finite state explorers check rotation, lease fencing, browser handoffs, and relay convergence; zero-Mathlib Lean 4 proves auth and lease conservation laws; Kani checks bounded panic freedom in vapor-vt.

- **Tools**: TLA+ (TLC) · finite state explorer · Lean 4 (zero Mathlib) · Kani
- **Boundary**: Opt-in ~5% protocol/security kernels (<15s in CI); path-gated so unrelated PRs skip toolchains in 4–5s
- **Payoff — Proved live terminal work survives rotation & lease fencing** ([vapor 65a4184](https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31), Wave 01): TLA+ (NoStaleOriginalStop, KeepTypedReplacement, NoDoubleLease), Lean 4 proofs, and Kani VT harnesses anchored Wave 1.
- **Payoff — Path-gated Kani, Lean 4, TLA+, and macOS CI jobs** ([vapor #22](https://github.com/vaportown/vapor/pull/22), Wave 05): Skipped heavyweight proof and macOS runners when PRs only touched unrelated paths while adding hot-path runtime budgets.

### The ratchet loop

1. **Expose slack or failure** — An audit pass, adversarial seed, or journey walk turns up bundle weight, latency, or a broken screen.
2. **Land the structural fix** — Cut the dependency, isolate pure state from I/O, or add the failing seed and contrast assertion first.
3. **Lock the tighter gate** — Commit the stricter compiler rule, journey check, or budgets.json bound (>20% headroom prints a ratchet hint).
4. **Calibrate to real runners** — Set limits from measured CI clocks (including upward calibration when shared Linux runners jitter) so parallel CI stays under 60s.

### Recorded CI budget ratchets

| Check | Earlier bound | Ratcheted bound | Measured result | How it moved | Receipts |
| :--- | ---: | ---: | ---: | :--- | :--- |
| Web client · gzip | 350 kB | **130 kB** | 112.74 kB | Lazy-split routes & Shiki grammars, then replaced react-aria-components with zero-dep WAI-ARIA (−82% modules) | [#40](https://github.com/vaportown/vaportown/pull/40), [#43](https://github.com/vaportown/vaportown/pull/43), [#45](https://github.com/vaportown/vaportown/pull/45) |
| Browser · warm tests | 15 s | **6 s** | 3.34 s | Separated SwiftPM package planning from warm XCTest execution and path-gated unchanged PRs | [#20](https://github.com/vaportown/vapor-browser/pull/20) |
| Mac app · reducer p99 | 250 µs | **50 µs** | ≈10 µs | Kept PoolReducer pure in Linux-compatible VaporMacCore and deduplicated CI test runs | [#12](https://github.com/vaportown/vapor-mac/pull/12) |
| Router · dispatch p99 | 50 µs | **6 µs** | 2.6–3.6 µs | Four ceiling steps (50 → 25 → 10 → 6 µs) across 100 active Rex sessions with proptest invariants | [#22](https://github.com/vaportown/vapor/pull/22), [#24](https://github.com/vaportown/vapor/pull/24), [#27](https://github.com/vaportown/vapor/pull/27), [#34](https://github.com/vaportown/vapor/pull/34) |
| Router · stripped CLI | 5.0 MB | **3.5 MB** | 2.64 MB | Enabled thin LTO, symbol stripping, dependency pruning, and cargo-deny gates | [#31](https://github.com/vaportown/vapor/pull/31), [#33](https://github.com/vaportown/vapor/pull/33), [#34](https://github.com/vaportown/vapor/pull/34) |
| Terminal · VT parse floor | 50 MB/s | **130 MB/s** | ≈170 MB/s | Raised minimum ANSI byte-stream throughput (50 → 80 → 110 → 130 MB/s) alongside Kani proofs | [#22](https://github.com/vaportown/vapor/pull/22), [#24](https://github.com/vaportown/vapor/pull/24), [#27](https://github.com/vaportown/vapor/pull/27), [#34](https://github.com/vaportown/vapor/pull/34) |

Ceilings step down as bundle weight, warm-test duration, or p99 latency drops; throughput floors step up as zero-I/O parsers speed up. When headroom exceeds 20%, CI prints a ratchet hint; shared Linux runner jitter is calibrated upward when evidence requires it.

## 01. Start with a session that survives a swap

**Strategy:** The router had to switch subscriptions while the terminal session stayed open.

_Window: 2026-12-04T12:28:40-04:00 → 2026-12-04T14:07:59-04:00 · 12 commits across vapor, vaportown, vapor-plugin-claude-reset_

The first commits fixed the contract between the terminal and its providers. Simulations could then test a lost connection or an account swap while other work proceeded on the website and the provider plugin.

### Operator Prompts

> "ok yeah let's build vapor. i like the idea of relying on rex for multi-machine pooling... 1. in-place swap is what i want. 2. new public repo at hraness/vapor" — _12:11 (77w prompt excerpt · Define the task)_

> "assess what our general principles should be for this kind of thing like where to use each tool... goal is to maintain velocity" — _13:30 (104w prompt excerpt · Choose the checks)_

### Key Inflection Points

- **Frozen contracts & Kani/TLA+/Lean 4 core** ([vapor@65a4184](https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31)): Establishes vapor-core, vapor-vt, multi-provider adapters, and bounded formal models in one foundational wave.
- **Deterministic simulation & in-place PTY swap** ([vapor@55df16d](https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131)): Pairs vapor-sim (DST + TLA+ trace checking) with vapord and live account rotation inside running terminal sessions.
- **Fullstack Cloudflare Worker web surface** ([vaportown@d8bc9f3](https://github.com/vaportown/vaportown/commit/d8bc9f3c8dfc584490e357cc5c1ffcabd8233eae)): Brings up vapor.town with Swiss-grid docs, auth state machine, and Lean-vs-TS differential testing.
- **Native usage probers & plugin seam** ([vapor#1](https://github.com/vaportown/vapor/pull/1)): Adds native Claude/Codex probers, Codex auto-reset claiming, and the external lifecycle hook boundary.

### Commits

- `2026-12-04T12:28:40-04:00` **vapor** [`849ebed`](https://github.com/vaportown/vapor/commit/849ebed10b8ba67ddbf7aad361658f989d840691) — Wave 0: scaffold vapor workspace, frozen contracts, and tiered CI
- `2026-12-04T12:41:54-04:00` **vapor** [`65a4184`](https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31) — Wave 1: vapor-core, vapor-vt (+Kani), vapor-providers (Claude/Codex/Agy), TLA+ specs, Lean 4 proofs
- `2026-12-04T12:50:49-04:00` **vapor** [`55df16d`](https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131) — Wave 2: vapor-sim (DST + TLA+ trace check), vapord (HTTP/WS/UDS), vapor CLI (in-place PTY swap)
- `2026-12-04T12:57:08-04:00` **vaportown** [`7db0f52`](https://github.com/vaportown/vaportown/commit/7db0f52f809c49c282bc397604b220bc281d5c80) — chore: scaffold Wave 0 workspace, frozen contracts, and FSL-1.1-MIT license
- `2026-12-04T13:08:41-04:00` **vaportown** [`d8bc9f3`](https://github.com/vaportown/vaportown/commit/d8bc9f3c8dfc584490e357cc5c1ffcabd8233eae) — feat: implement Wave 1 fullstack Cloudflare Worker, Swiss-grid docs, auth, TLA+/Lean 4/DST/PBT verification, and CI
- `2026-12-04T13:21:18-04:00` **vapor** [`296cadc`](https://github.com/vaportown/vapor/commit/296cadc23d1f30592dcad78edf08570113536785) — Wave 3: SOTA hybrid Ratatui + tiny-skia Kitty Graphics TUI, full profile importer, usage prober, release CI
- `2026-12-04T13:22:31-04:00` **vaportown** [`1be6430`](https://github.com/vaportown/vaportown/commit/1be64304abfffba310951fcf8f9cf3f66f875581) — fix(ci): pin exact SHA-256 for tla2tools.jar v1.8.0 (#1) ([PR #1](https://github.com/vaportown/vaportown/pull/1))
- `2026-12-04T13:26:12-04:00` **vapor** [`657ef12`](https://github.com/vaportown/vapor/commit/657ef1245e75571fc3467087f475000567b40e4c) — Remove legacy diocles references; make vapor pool import discover standard Claude/Codex/Antigravity sign-ins
- `2026-12-04T13:40:08-04:00` **vapor** [`45ae6cc`](https://github.com/vaportown/vapor/commit/45ae6cc8607d0825bb4bf8fbfcf3c0be127d4f17) — Add AGENTS.md verification policy, vapor-tui PBT suite, DST TUI chaos tests, and OSC 8 sanitization fix
- `2026-12-04T13:57:55-04:00` **vapor-plugin-claude-reset** [`ace46f0`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/ace46f0e60bd9cd6f4978c52ad9157556dad7011) — Initial implementation of vapor-plugin-claude-reset
- `2026-12-04T14:00:25-04:00` **vaportown** [`f8f9a56`](https://github.com/vaportown/vaportown/commit/f8f9a563fc817aa19c2b9c0046e6840c833b8099) — chore: encode 5% verification policy in AGENTS.md and add boundary PBT + Worker HTTP integration tests (#2) ([PR #2](https://github.com/vaportown/vaportown/pull/2))
- `2026-12-04T14:07:59-04:00` **vapor** [`1495d76`](https://github.com/vaportown/vapor/commit/1495d768469c04f8b70c10454158737bd79db1c5) — Add native Claude/Codex probers, Codex auto-reset claiming, and lifecycle plugin seam (#1) ([PR #1](https://github.com/vaportown/vapor/pull/1))

## 02. Give the browser its own home

**Strategy:** Any agent could use the browser through the same interface.

_Window: 2026-12-04T14:12:44-04:00 → 2026-12-04T15:56:44-04:00 · 22 commits across vapor-plugin-claude-reset, vapor-browser, vaportown, vapor, vapor-diagrams_

The WebKit browser became a standalone tool. Two more extractions followed. Diagrams moved to a small SVG library, and recurring website elements moved into shared components.

### Operator Prompts

> "yes... i like vapor-browser, as it's a standalone product that works with any agent (just happens to also work with vapor as a plugin)" — _14:16 (113w prompt excerpt · Keep it standalone)_

> "lets revisit our diagram style, which relates to our general use of icons, which is kind of all over the place (like tons of icons everywhere)" — _15:30 (119w prompt excerpt · Simplify the visuals)_

### Key Inflection Points

- **Standalone WKWebView browser daemon** ([vapor-browser@65d2d1c](https://github.com/vaportown/vapor-browser/commit/65d2d1c5d15086014e2b37d7154e72ea79b4173e)): Launches vapor-browser with an MCP server, 9-agent config, TLA+ protocol model, and deterministic simulation.
- **Zero-dependency inline SVG engine** ([vapor-diagrams@3c76ca8](https://github.com/vaportown/vapor-diagrams/commit/3c76ca8ee66dd570f6f9972a5364ed510542b763)): Extracts vapor-diagrams with OpenMono Nerd dual-mode icons and replaces Mermaid across the suite.
- **Shared @vaportown/ui design system** ([vaportown#6](https://github.com/vaportown/vaportown/pull/6)): Ships React Aria primitives, sticky navigation, Cmd+K command palette, keyboard chords, and /lab.
- **Fleet-wide Tufte/Alexander clarity pass** ([vaportown#8](https://github.com/vaportown/vaportown/pull/8)): Drops decorative grid/box chartjunk, standardizes sparse semantic icons, and simplifies homepage copy.

### Commits

- `2026-12-04T14:12:44-04:00` **vapor-plugin-claude-reset** [`ed1c325`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/ed1c325ddf300e45d33520a0e8705191775fed55) — Remove personal path/URL references ahead of public visibility
- `2026-12-04T14:27:38-04:00` **vapor-browser** [`65d2d1c`](https://github.com/vaportown/vapor-browser/commit/65d2d1c5d15086014e2b37d7154e72ea79b4173e) — Initial implementation of vapor-browser: macOS WKWebView daemon, MCP server, 9-agent config, TLA+ specs, and DST
- `2026-12-04T14:29:25-04:00` **vapor-plugin-claude-reset** [`2125cd6`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/2125cd6e0035d991ec04fe74f2c2537c99b1ffb8) — Add TLA+ formal spec, trace validator, 100-seed DST suite, MIT license, and GitHub Actions CI (#1) ([PR #1](https://github.com/vaportown/vapor-plugin-claude-reset/pull/1))
- `2026-12-04T14:33:28-04:00` **vaportown** [`a201467`](https://github.com/vaportown/vaportown/commit/a2014676ed1a5ef0f6edde466eabd7a3d22f0b0c) — feat(web): OpenMono Nerd monospace design, Shiki + Pele Mermaid renderer, and hraness/vapor docs (#3) ([PR #3](https://github.com/vaportown/vaportown/pull/3))
- `2026-12-04T14:42:14-04:00` **vaportown** [`0c31a15`](https://github.com/vaportown/vaportown/commit/0c31a154ea6d676e72c4342efa4762ddc1cfdf4f) — feat(analytics): production-only, cookieless PostHog integration (#4) ([PR #4](https://github.com/vaportown/vaportown/pull/4))
- `2026-12-04T14:44:30-04:00` **vapor** [`03f8c16`](https://github.com/vaportown/vapor/commit/03f8c1656e2c06c437fb349801ffcf66e4d4a1e7) — Editorial README overhaul and code-generated Vapor Town architecture SVGs (#2) ([PR #2](https://github.com/vaportown/vapor/pull/2))
- `2026-12-04T14:44:39-04:00` **vapor-browser** [`cc92a0d`](https://github.com/vaportown/vapor-browser/commit/cc92a0de439715cc346485054eab5af1ea72227e) — Editorial README overhaul and code-generated Vapor Town architecture SVGs (#1) ([PR #1](https://github.com/vaportown/vapor-browser/pull/1))
- `2026-12-04T14:44:50-04:00` **vapor-plugin-claude-reset** [`1ffdfa9`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/1ffdfa91442ab3b48b97d957b107364f1427607e) — Editorial README overhaul and code-generated Vapor Town architecture SVGs (#2) ([PR #2](https://github.com/vaportown/vapor-plugin-claude-reset/pull/2))
- `2026-12-04T15:13:06-04:00` **vapor-diagrams** [`3c76ca8`](https://github.com/vaportown/vapor-diagrams/commit/3c76ca8ee66dd570f6f9972a5364ed510542b763) — Initial implementation of vapor-diagrams: zero-dep TypeScript SVG engine, OpenMono Nerd dual-mode icons, catalog, CLI, and tests
- `2026-12-04T15:15:14-04:00` **vaportown** [`24cfcd4`](https://github.com/vaportown/vaportown/commit/24cfcd4f4b0ce335b29f6ee82d3a7e504f714534) — feat(ui): shared @vaportown/ui React Aria design system, sticky nav, Cmd+K palette, shortcuts, and /lab (#6) ([PR #6](https://github.com/vaportown/vaportown/pull/6))
- `2026-12-04T15:16:00-04:00` **vapor** [`fe4eb43`](https://github.com/vaportown/vapor/commit/fe4eb43dd026f9f9e1af9365c8ddcb7bd2d08dd6) — Generate architecture SVGs from shared vapor-diagrams (#3) ([PR #3](https://github.com/vaportown/vapor/pull/3))
- `2026-12-04T15:16:04-04:00` **vapor-browser** [`84c1787`](https://github.com/vaportown/vapor-browser/commit/84c1787224aa18323d5f7bdca031af1533101ad2) — Generate architecture SVGs from shared vapor-diagrams (#2) ([PR #2](https://github.com/vaportown/vapor-browser/pull/2))
- `2026-12-04T15:16:10-04:00` **vapor-plugin-claude-reset** [`84a0fe2`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/84a0fe2d32b137e31148809730e5f1d59e54e1f6) — Generate architecture SVGs from shared vapor-diagrams (#3) ([PR #3](https://github.com/vaportown/vapor-plugin-claude-reset/pull/3))
- `2026-12-04T15:20:12-04:00` **vaportown** [`8df095a`](https://github.com/vaportown/vaportown/commit/8df095a2e956f7041a3c672c2d63666f9e6e3649) — fix(ui): export ./src/index.ts directly so production deploy vite build needs no prebuilt dist (#7) ([PR #7](https://github.com/vaportown/vaportown/pull/7))
- `2026-12-04T15:20:23-04:00` **vaportown** [`a442a53`](https://github.com/vaportown/vaportown/commit/a442a537fa8b0c0013f6652039a5f1d3c2848420) — Replace pele/Mermaid with vapor-diagrams (OpenMono Nerd inline SVGs) (#5) ([PR #5](https://github.com/vaportown/vaportown/pull/5))
- `2026-12-04T15:43:47-04:00` **vapor-diagrams** [`091a797`](https://github.com/vaportown/vapor-diagrams/commit/091a797640aa91ef6223617707e74576039a5474) — feat: Tufte/Alexander diagram clarity pass — drop grid/box chartjunk, 20px sparse card icons (#1) ([PR #1](https://github.com/vaportown/vapor-diagrams/pull/1))
- `2026-12-04T15:44:09-04:00` **vapor-browser** [`9a6d409`](https://github.com/vaportown/vapor-browser/commit/9a6d409d104d0cc28832b25e98a52e9592529140) — v1.1: CLI-first skill, scoped snapshots, error diagnostics, hybrid vision, auto-start daemon, and paper-cut fixes (#3) ([PR #3](https://github.com/vaportown/vapor-browser/pull/3))
- `2026-12-04T15:44:14-04:00` **vapor** [`dc555ca`](https://github.com/vaportown/vapor/commit/dc555cabec1c20bb20f6a0320d246d948c7e55bb) — docs(diagrams): regenerate architecture SVGs with Tufte/Alexander clarity pass (#4) ([PR #4](https://github.com/vaportown/vapor/pull/4))
- `2026-12-04T15:46:13-04:00` **vapor-plugin-claude-reset** [`fe3ad65`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/fe3ad65989ff34f8e7f0cdf38b527d32487f6ab2) — docs(diagrams): regenerate architecture SVGs with Tufte/Alexander clarity pass (#4) ([PR #4](https://github.com/vaportown/vapor-plugin-claude-reset/pull/4))
- `2026-12-04T15:46:53-04:00` **vapor-browser** [`17ad4da`](https://github.com/vaportown/vapor-browser/commit/17ad4da276177618eea9023196f59b58f0cc14cd) — docs(diagrams): regenerate architecture SVGs with Tufte/Alexander clarity pass (#4) ([PR #4](https://github.com/vaportown/vapor-browser/pull/4))
- `2026-12-04T15:47:10-04:00` **vaportown** [`8bb4c34`](https://github.com/vaportown/vaportown/commit/8bb4c34e009e28f77f01889192244ba44f0658b7) — feat(design): Alexander/Tufte clarity pass, optical NerdGlyph scale, sparse semantic icons, and cleaner vapor-diagrams (#8) ([PR #8](https://github.com/vaportown/vaportown/pull/8))
- `2026-12-04T15:56:44-04:00` **vaportown** [`22eb6db`](https://github.com/vaportown/vaportown/commit/22eb6dbedce08bebafcc395a84ab7955b827b662) — feat(web): product-first primary diagram, plain-English language pass, and homepage cleanup (#9) ([PR #9](https://github.com/vaportown/vaportown/pull/9))

## 03. Make the native tools installable

**Strategy:** Signing, notarization and updates gave the Mac tools a path onto someone else’s machine.

_Window: 2026-12-04T16:08:03-04:00 → 2026-12-04T17:14:33-04:00 · 29 commits across vapor-browser, vaportown, vapor-plugin-claude-reset, vapor, vapor-mac, vapor-diagrams_

The Mac companion first appears in this wave. While release work ran, the operator asked for a CI audit and chose the Euler spiral that later appeared in the site header, favicon and repository guides.

### Operator Prompts

> "while we wait can we audit ci and make sure it's as efficient as possible really need to keep an eye on ci speed across all vapor repos" — _16:28 (41w prompt excerpt · Audit while waiting)_

> "ok lets use the euler spiral one, use this in the header and favicon and also incorporate into the readmes of the various respos" — _16:58 (69w prompt excerpt · Choose the mark)_

### Key Inflection Points

- **Signed, notarized macOS releases & Sparkle 2** ([vapor-browser#10](https://github.com/vaportown/vapor-browser/pull/10)): Migrates native Swift apps to zero-Xcode curl installers, Apple notarization, and shared Sparkle 2 auto-updates.
- **Birth of Vapor.app (vapor-mac)** ([vapor-mac#1](https://github.com/vaportown/vapor-mac/pull/1)): Ships the initial macOS 14+ menu bar companion, .app bundler, installer, and Linux-first Swift CI.
- **Canonical Euler Spiral brand adoption** ([vaportown#18](https://github.com/vaportown/vaportown/pull/18)): Locks in the Fresnel Clothoid Euler Spiral mark and propagates it to headers, favicons, and all repo READMEs.
- **Deterministic 2D & WebGL mockup engine** ([vaportown#11](https://github.com/vaportown/vaportown/pull/11)): Introduces @vaportown/mockups with CAD MacBook geometry, glass caustics, and exact TUI parity.

### Commits

- `2026-12-04T16:08:03-04:00` **vapor-browser** [`8f29d7d`](https://github.com/vaportown/vapor-browser/commit/8f29d7d8cb5c01252b76f2c5dda1bbc1cb6a0328) — v1.2: idle tab reaper, LRU cap, memory pressure monitor, persisted profiles, --ephemeral, LaunchAgent service, and .app bundle packaging (#5) ([PR #5](https://github.com/vaportown/vapor-browser/pull/5))
- `2026-12-04T16:09:24-04:00` **vaportown** [`a01a260`](https://github.com/vaportown/vaportown/commit/a01a26093d3016b7c63b9c7d01ee9950cd18403b) — feat(web): add procedural Chinese calligraphy cloud icon studio to /lab (#10) ([PR #10](https://github.com/vaportown/vaportown/pull/10))
- `2026-12-04T16:10:18-04:00` **vaportown** [`db51ab1`](https://github.com/vaportown/vaportown/commit/db51ab1a9070c791dad1e7295046d24e01439f71) — feat(mockups): deterministic 2D + WebGL 3D Rex & Claude/Codex/Agy/Vapor TUI mockup engine (#11) ([PR #11](https://github.com/vaportown/vaportown/pull/11))
- `2026-12-04T16:15:51-04:00` **vapor-browser** [`a159cb3`](https://github.com/vaportown/vapor-browser/commit/a159cb3ba8428cfd395ab6a45b6ece024a08c03a) — Add version-driven signed/notarized GitHub Releases and zero-Xcode curl installer (#6) ([PR #6](https://github.com/vaportown/vapor-browser/pull/6))
- `2026-12-04T16:15:56-04:00` **vapor-plugin-claude-reset** [`6535e2d`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/6535e2d0ba7f6daff2010c606f7420ae87cd8111) — Add VaporClaudeReset.app bundle, version-driven signed/notarized GitHub Releases, and zero-Xcode curl installer (#5) ([PR #5](https://github.com/vaportown/vapor-plugin-claude-reset/pull/5))
- `2026-12-04T16:23:25-04:00` **vapor-browser** [`22a2315`](https://github.com/vaportown/vapor-browser/commit/22a23156d5cd5d0114ab69a88d3888614a19307e) — Fix release.yml: check signing/notary secrets in run env instead of step if (#7) ([PR #7](https://github.com/vaportown/vapor-browser/pull/7))
- `2026-12-04T16:27:32-04:00` **vapor-browser** [`411b985`](https://github.com/vaportown/vapor-browser/commit/411b985f0d015b768a5631fa97826c215a3d1504) — Support Individual Apple notary API keys (optional issuer ID) (#8) ([PR #8](https://github.com/vaportown/vapor-browser/pull/8))
- `2026-12-04T16:27:48-04:00` **vapor-plugin-claude-reset** [`e3c625d`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/e3c625d1835d6fcf7f5f9911f4e8df970f2b7077) — Support Individual Apple notary API keys (optional issuer ID) (#6) ([PR #6](https://github.com/vaportown/vapor-plugin-claude-reset/pull/6))
- `2026-12-04T16:28:03-04:00` **vaportown** [`a08cd03`](https://github.com/vaportown/vaportown/commit/a08cd033fc59c3aba2d5f90dc87f88cc4509a1cc) — feat(mockups): macOS Liquid Glass Rex window, exact vapor-tui parity, daytime MacBook Pro 14" 3D, and glasslight dispersive caustics (#12) ([PR #12](https://github.com/vaportown/vaportown/pull/12))
- `2026-12-04T16:29:15-04:00` **vaportown** [`d2ea38d`](https://github.com/vaportown/vaportown/commit/d2ea38d369d2d01f3da448ba1b55b09b1da96cb9) — feat(web): monochrome 3-wisp rising incense icon studio, simplified /lab, and site-wide anchor scroll (#13) ([PR #13](https://github.com/vaportown/vaportown/pull/13))
- `2026-12-04T16:35:13-04:00` **vapor** [`061cca1`](https://github.com/vaportown/vapor/commit/061cca165332cc000533cb79625dd27f2ffdb215) — chore(ci): cache Kani/Lean/TLA+, cancel stale PR runs, ignore docs/**, and speed up local dev links (#5) ([PR #5](https://github.com/vaportown/vapor/pull/5))
- `2026-12-04T16:35:30-04:00` **vapor-browser** [`7fb28e3`](https://github.com/vaportown/vapor-browser/commit/7fb28e34e3e2bf83eccae948642b0998cbcf771c) — chore(ci): cache SwiftPM .build & tla2tools.jar, cancel stale PR runs, ignore docs/** (#9) ([PR #9](https://github.com/vaportown/vapor-browser/pull/9))
- `2026-12-04T16:35:38-04:00` **vaportown** [`57307a6`](https://github.com/vaportown/vaportown/commit/57307a6008b69733fa16f5f6b2c42da7db02f8cf) — chore(ci): path-gate Lean/TLA+ on PRs and cache elan + tla2tools.jar (#14) ([PR #14](https://github.com/vaportown/vaportown/pull/14))
- `2026-12-04T16:35:48-04:00` **vapor-plugin-claude-reset** [`5a25475`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/5a2547591d6658a2278426c2b2c7147dcf947707) — chore(ci): cache SwiftPM .build & tla2tools.jar, cancel stale PR runs, ignore docs/** (#7) ([PR #7](https://github.com/vaportown/vapor-plugin-claude-reset/pull/7))
- `2026-12-04T16:39:02-04:00` **vaportown** [`9c95534`](https://github.com/vaportown/vaportown/commit/9c9553441d93c31a0ba36897139471911190a047) — feat(web): refine calligraphy icon to unified C-infinity smooth 3-wisp cradle (#15) ([PR #15](https://github.com/vaportown/vaportown/pull/15))
- `2026-12-04T16:47:48-04:00` **vaportown** [`8b4da0f`](https://github.com/vaportown/vaportown/commit/8b4da0fd7bfafbc3ffc7c3917d8e2603e2e4747d) — feat(web): mathematically balanced unison calligraphy marks (C2 Vesica, Fresnel Clothoid, Golden Plume, Helix) (#16) ([PR #16](https://github.com/vaportown/vaportown/pull/16))
- `2026-12-04T16:48:10-04:00` **vapor-mac** [`f1df721`](https://github.com/vaportown/vapor-mac/commit/f1df721f2fb8cc4927b68bf3256de2d4556664a8) — Initial commit
- `2026-12-04T16:48:23-04:00` **vaportown** [`dd9a16f`](https://github.com/vaportown/vaportown/commit/dd9a16f07ac517da1e415f23ebe900dbf0aecdaf) — fix(mockups): 1:1 macOS Rex fidelity, OrbitControls drag, glare-free screen, visible water + afternoon side caustics (#17) ([PR #17](https://github.com/vaportown/vaportown/pull/17))
- `2026-12-04T16:52:34-04:00` **vapor-diagrams** [`b9d0558`](https://github.com/vaportown/vapor-diagrams/commit/b9d05586ae6bfc72c1baf77b76e14a850c9631ed) — feat: add vapor-mac architecture diagram spec and SVGs (#2) ([PR #2](https://github.com/vaportown/vapor-diagrams/pull/2))
- `2026-12-04T16:57:51-04:00` **vapor-plugin-claude-reset** [`8526571`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/8526571d2ff6b181a7a0d535b9c504d3ea3f6a13) — chore(release): migrate to shared macos-swiftpm-release workflow (v0.1.1) (#8) ([PR #8](https://github.com/vaportown/vapor-plugin-claude-reset/pull/8))
- `2026-12-04T17:01:28-04:00` **vapor** [`dfb8901`](https://github.com/vaportown/vapor/commit/dfb89018e74006e47f6b73e6c4d7edf184a59021) — feat: add race-free account APIs, vapor daemon LaunchAgent CLI, and v1 golden fixtures (#6) ([PR #6](https://github.com/vaportown/vapor/pull/6))
- `2026-12-04T17:02:41-04:00` **vaportown** [`1062fe0`](https://github.com/vaportown/vaportown/commit/1062fe03e4fbcfdd417f36669102090ecfe44ba2) — feat(brand): adopt Euler Spiral icon in header, favicon, /brand SVGs, and README (#18) ([PR #18](https://github.com/vaportown/vaportown/pull/18))
- `2026-12-04T17:03:22-04:00` **vapor** [`f4fa0a2`](https://github.com/vaportown/vapor/commit/f4fa0a2860de7c19f8ea3436b42f62e887ace387) — docs(readme): add canonical Vapor Euler Spiral icon header (#7) ([PR #7](https://github.com/vaportown/vapor/pull/7))
- `2026-12-04T17:03:33-04:00` **vapor-browser** [`6d0a064`](https://github.com/vaportown/vapor-browser/commit/6d0a064c3f3081a4ff7183e873186cf2bc790f9d) — docs(readme): add canonical Vapor Euler Spiral icon header (#11) ([PR #11](https://github.com/vaportown/vapor-browser/pull/11))
- `2026-12-04T17:03:43-04:00` **vapor-plugin-claude-reset** [`0929e48`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/0929e48b4ba4d1ae3e4dc55f125e8aa2b5974d03) — docs(readme): add canonical Vapor Euler Spiral icon header (#9) ([PR #9](https://github.com/vaportown/vapor-plugin-claude-reset/pull/9))
- `2026-12-04T17:03:56-04:00` **vapor-diagrams** [`60ab54b`](https://github.com/vaportown/vapor-diagrams/commit/60ab54bcdfb254348049438da4b3da31865c62d1) — docs(readme): add canonical Vapor Euler Spiral icon header (#3) ([PR #3](https://github.com/vaportown/vapor-diagrams/pull/3))
- `2026-12-04T17:10:50-04:00` **vaportown** [`3404a25`](https://github.com/vaportown/vaportown/commit/3404a2598051c06520b36b780ed23a4c35b70075) — feat(mockups): ultrarealistic glasslight physics, CAD MacBook Pro 14", cozy desk & dappled tree-window light (#19) ([PR #19](https://github.com/vaportown/vaportown/pull/19))
- `2026-12-04T17:12:28-04:00` **vapor-mac** [`eb57a43`](https://github.com/vaportown/vapor-mac/commit/eb57a437e4147086f5a395d3c7942d263c5f9b4a) — feat: initial Vapor for macOS v0.1.0 app, bundler, installer, and Linux-first CI (#1) ([PR #1](https://github.com/vaportown/vapor-mac/pull/1))
- `2026-12-04T17:14:33-04:00` **vapor-browser** [`c7f2500`](https://github.com/vaportown/vapor-browser/commit/c7f250008f9bb4d3630583e9682eb26d126ec427) — feat: add Sparkle 2 auto-updates and migrate to shared macOS release workflow (#10) ([PR #10](https://github.com/vaportown/vapor-browser/pull/10))

## 04. Put task dispatch on the Mac

**Strategy:** The Mac app gained a way to choose where a task runs.

_Window: 2026-12-04T17:22:34-04:00 → 2026-12-04T18:04:45-04:00 · 13 commits across vapor-mac, vaportown, vapor, vapor-diagrams_

A person could now dispatch a task from the menu bar. The CLI, diagrams and site adopted the same distinction: dispatch selects the machine, while routing keeps an interactive session alive as its subscription changes.

### Operator Prompts

> "ok so the thing i would like to plan out and figure out how to do in vapor-mac app is like a design where i can use the mac app to dispatch tasks" — _17:24 (220w prompt excerpt · Design the task flow)_

> "hmm we should never have the vapors appear right next to each other like this... also i wonder whether we can use like a single plume decoratively" — _17:37 (45w prompt excerpt · Use fewer marks)_

### Key Inflection Points

- **v0.2 self-organizing Rex task dispatch** ([vapor#8](https://github.com/vaportown/vapor/pull/8)): Routes prompts into Rex sessions, windows, and calm 2-pane splits while emitting live working/waiting/done state.
- **Vapor.app v0.2.0 quick dispatch & TaskReducer** ([vapor-mac#4](https://github.com/vaportown/vapor-mac/pull/4)): Adds native Cmd+Shift+V task dispatch UI and a pure TaskReducer to the macOS menu bar app.
- **Public surface restraint** ([vaportown#27](https://github.com/vaportown/vaportown/pull/27)): Removes internal formal-method and verification prose from vapor.town so the site stays strictly product-first.
- **Codified iconography & contrast contract** ([vaportown#23](https://github.com/vaportown/vaportown/pull/23)): Audits optical glyph scale, fixes light-mode badge contrast, and locks semantic icon rules into AGENTS.md.

### Commits

- `2026-12-04T17:22:34-04:00` **vapor-mac** [`0d3327e`](https://github.com/vaportown/vapor-mac/commit/0d3327e1c83776d4d3e4ada968763879fddec169) — feat(brand): add Euler Spiral AppIcon.icns, menu-bar template icon, and README mark (#3) ([PR #3](https://github.com/vaportown/vapor-mac/pull/3))
- `2026-12-04T17:30:39-04:00` **vaportown** [`c9e9505`](https://github.com/vaportown/vaportown/commit/c9e950546673f389a40457334b760eef0d99a334) — feat(web): borderless 30px header mark and muted procedural Euler Spiral panel watermarks (#20) ([PR #20](https://github.com/vaportown/vaportown/pull/20))
- `2026-12-04T17:33:02-04:00` **vaportown** [`fd9f904`](https://github.com/vaportown/vaportown/commit/fd9f904e4cd3cedb66839c4134e25372cd6dadc5) — feat(mockups): lab-only mockups, 1:1 character-cell TUIs, ultra-thin MacBook Air, and California MCM cabin room (#21) ([PR #21](https://github.com/vaportown/vaportown/pull/21))
- `2026-12-04T17:40:40-04:00` **vaportown** [`af96cf7`](https://github.com/vaportown/vaportown/commit/af96cf76bcd42028cf1b160e276d2848cf143280) — feat(web): remove adjacent FAQ watermark and add restrained single-plume fleuron ornament (#22) ([PR #22](https://github.com/vaportown/vaportown/pull/22))
- `2026-12-04T17:46:35-04:00` **vaportown** [`a189abc`](https://github.com/vaportown/vaportown/commit/a189abc33bbddd4ed413ed77c120f5047b746e29) — fix(ui): audit iconography, upgrade optical glyph scale, fix light-mode badge contrast, and codify icon rules (#23) ([PR #23](https://github.com/vaportown/vaportown/pull/23))
- `2026-12-04T17:50:03-04:00` **vaportown** [`0f26984`](https://github.com/vaportown/vaportown/commit/0f2698493125dd9d179a48cde1f9fc93e769cf03) — feat(mockups): real 3D wind-tree shadow dapples, plaster/stone/Persian rug, ocean deck Easter egg & volumetric vapor (#24) ([PR #24](https://github.com/vaportown/vaportown/pull/24))
- `2026-12-04T17:51:59-04:00` **vaportown** [`c376afe`](https://github.com/vaportown/vaportown/commit/c376afeb95032cf7d994f1cd66e58838fb5d0029) — feat(web): align vapor.town & docs with v0.2 Rex task dispatch, standalone router mode, and macOS download (#25) ([PR #25](https://github.com/vaportown/vaportown/pull/25))
- `2026-12-04T17:52:02-04:00` **vapor** [`489c637`](https://github.com/vaportown/vapor/commit/489c63786e34d653b2086dc14625c863ab0b1c6f) — docs(readme): describe v0.2 Rex task dispatch, standalone router mode, and vapor-mac companion (#9) ([PR #9](https://github.com/vaportown/vapor/pull/9))
- `2026-12-04T17:52:46-04:00` **vapor-diagrams** [`fd7dd74`](https://github.com/vaportown/vapor-diagrams/commit/fd7dd74422e62f7e0d7fd2cfe72666264af371d5) — feat(catalog): update vapor and vapor-mac diagrams for v0.2 dispatch & Rex pairing (#4) ([PR #4](https://github.com/vaportown/vapor-diagrams/pull/4))
- `2026-12-04T18:01:10-04:00` **vapor** [`6551726`](https://github.com/vaportown/vapor/commit/65517266af9f85e6493d320ac76b2774dfea1cdd) — feat: v0.2 self-organizing Rex task dispatch (#8) ([PR #8](https://github.com/vaportown/vapor/pull/8))
- `2026-12-04T18:01:36-04:00` **vaportown** [`2950d35`](https://github.com/vaportown/vaportown/commit/2950d3590debf5d08c4128048206b0d52e139359) — chore(web): remove internal verification docs and formal-method copy from website surfaces (#27) ([PR #27](https://github.com/vaportown/vaportown/pull/27))
- `2026-12-04T18:03:56-04:00` **vapor-mac** [`38b8ddb`](https://github.com/vaportown/vapor-mac/commit/38b8ddbce717b94b57baca822ccd70bfe8154220) — feat: v0.2.0 self-organizing task dispatch UI, Cmd+Shift+V hotkey, and TaskReducer (#4) ([PR #4](https://github.com/vaportown/vapor-mac/pull/4))
- `2026-12-04T18:04:45-04:00` **vaportown** [`db9cba7`](https://github.com/vaportown/vaportown/commit/db9cba749059a046d594c647a8e46e9b0c3943ec) — feat(mockups): open coastal sunset pavilion, clear solar disk, detailed islands, 7-tree grove, left sunset glass & prominent vapor (#28) ([PR #28](https://github.com/vaportown/vaportown/pull/28))

## 05. Lower the ceilings

**Strategy:** Once an audit found spare capacity, the next pass wrote smaller limits into CI.

_Window: 2026-12-04T18:10:45-04:00 → 2026-12-04T18:44:56-04:00 · 21 commits across vaportown, vapor, vapor-mac, vapor-browser, vapor-plugin-claude-reset, vapor-diagrams_

The website split its routes and syntax grammars. Native projects measured test time and reducer latency. With an upper limit in the repository, the next contributor would see a failing check if a change crossed it.

### Operator Prompts

> "yes lets do it, let's also consider security concerns and dependabot and stuff like this and whether we can really reduce any unnecessary dependencies" — _18:07 (29w prompt excerpt · Audit dependencies)_

> "let's do all 5 of these, do all of them and then audit again and propose mroe — yes do all of wave 2" — _18:25 (curated conversation excerpt · Approve the next wave)_

### Key Inflection Points

- **Six-repo budgets & supply-chain sweep** ([vapor#10](https://github.com/vaportown/vapor/pull/10)): Installs budgets.json, SHA-pinned Actions, zero-I/O boundary gates, and Dependabot cooldowns fleet-wide.
- **43% main web bundle reduction** ([vaportown#40](https://github.com/vaportown/vaportown/pull/40)): Lazy-splits routes, Shiki grammars, doc-nav metadata, and modals on vapor.town and ratchets budgets.json.
- **Scope-gated formal & macOS CI** ([vapor#22](https://github.com/vaportown/vapor/pull/22)): Deduplicates cargo test, path-gates Kani/TLA+/Lean/macOS jobs, and adds hot-path runtime budgets.
- **Vapor.app v0.3.0 & PoolReducer latency gate** ([vapor-mac#10](https://github.com/vaportown/vapor-mac/pull/10)): Adds 1-click Vapor Browser companion UX, editorial Activity log, and CI-enforced reducer microsecond budgets.

### Commits

- `2026-12-04T18:10:45-04:00` **vaportown** [`caf5840`](https://github.com/vaportown/vaportown/commit/caf58402057dc926a570003b72587fe6f2862697) — chore(ci): add ratcheting budgets.json, dependency-boundary checks, and Dependabot cooldown (#29) ([PR #29](https://github.com/vaportown/vaportown/pull/29))
- `2026-12-04T18:13:25-04:00` **vapor** [`1f734b1`](https://github.com/vaportown/vapor/commit/1f734b17880010cb84b2e0562cd03eb54c219495) — chore(ci): SHA-pin actions, enforce zero-I/O crate boundaries, add budgets.json & Dependabot cooldown (#10) ([PR #10](https://github.com/vaportown/vapor/pull/10))
- `2026-12-04T18:15:51-04:00` **vapor-mac** [`7afc2c6`](https://github.com/vaportown/vapor-mac/commit/7afc2c64825ead9b1724e65aa1946c2570bdd2e5) — chore(ci): SHA-pin actions, enforce strict compiler gates, add budgets & Dependabot cooldown (#6) ([PR #6](https://github.com/vaportown/vapor-mac/pull/6))
- `2026-12-04T18:16:03-04:00` **vapor-browser** [`b54f59c`](https://github.com/vaportown/vapor-browser/commit/b54f59cb8cc344e5262d85262d6a457036bbde11) — chore(ci): SHA-pin actions, enforce strict compiler gates, add budgets & Dependabot cooldown (#12) ([PR #12](https://github.com/vaportown/vapor-browser/pull/12))
- `2026-12-04T18:16:14-04:00` **vapor-plugin-claude-reset** [`5dcef58`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/5dcef580053e3501f1affae31e4d62b931690fe5) — chore(ci): SHA-pin actions, enforce strict compiler gates, add budgets & Dependabot cooldown (#10) ([PR #10](https://github.com/vaportown/vapor-plugin-claude-reset/pull/10))
- `2026-12-04T18:17:10-04:00` **vapor-diagrams** [`944d22e`](https://github.com/vaportown/vapor-diagrams/commit/944d22e5fad931e8e340cebbc4370169e25ff1c0) — chore(ci): SHA-pin actions, enforce strict compiler gates, add budgets & Dependabot cooldown (#5) ([PR #5](https://github.com/vaportown/vapor-diagrams/pull/5))
- `2026-12-04T18:18:57-04:00` **vapor-mac** [`45bce1f`](https://github.com/vaportown/vapor-mac/commit/45bce1f5649b287ec480ccff820abf32d034380a) — fix: load MenuBarIcon safely without fatal Bundle.module in signed .app (v0.2.1) (#5) ([PR #5](https://github.com/vaportown/vapor-mac/pull/5))
- `2026-12-04T18:24:33-04:00` **vaportown** [`00e55d4`](https://github.com/vaportown/vaportown/commit/00e55d47d533a33b004926c83135d79dd284d063) — feat(mockups): true-scale 360° California coastal island, platform/stairs/dock, 3 tree species, rocks/moss/pebbles & adaptive LOD (#39) ([PR #39](https://github.com/vaportown/vaportown/pull/39))
- `2026-12-04T18:24:50-04:00` **vapor** [`91a57d7`](https://github.com/vaportown/vapor/commit/91a57d7cde810e44bfa65d5fbe90a204e66526e3) — fix(daemon): set EnvironmentVariables PATH in LaunchAgent plist (#21) ([PR #21](https://github.com/vaportown/vapor/pull/21))
- `2026-12-04T18:27:54-04:00` **vaportown** [`ec8b678`](https://github.com/vaportown/vaportown/commit/ec8b678c1ea615d21384b45296ba789f13f24b8d) — perf(web): lazy-split routes and Shiki grammars (-43% main bundle gzip) & ratchet budgets (#40) ([PR #40](https://github.com/vaportown/vaportown/pull/40))
- `2026-12-04T18:31:32-04:00` **vapor** [`b0be31a`](https://github.com/vaportown/vapor/commit/b0be31a5b94c6c5af4f860c9d2db4f1956910b96) — perf(ci): scope-gate Kani/TLA+/Lean/macOS jobs, deduplicate cargo test, and add hot-path budgets (#22) ([PR #22](https://github.com/vaportown/vapor/pull/22))
- `2026-12-04T18:32:16-04:00` **vapor-browser** [`9d6102d`](https://github.com/vaportown/vapor-browser/commit/9d6102d10d76a86b92fabe536c50ca3152281c80) — perf(ci): path-gate macOS Swift and TLA+ jobs on PRs (#15) ([PR #15](https://github.com/vaportown/vapor-browser/pull/15))
- `2026-12-04T18:32:20-04:00` **vapor-plugin-claude-reset** [`4da2f7e`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/4da2f7ea7d9058b44d3ad18d18edf64b93df9452) — perf(ci): path-gate macOS Swift and TLA+ jobs on PRs (#13) ([PR #13](https://github.com/vaportown/vapor-plugin-claude-reset/pull/13))
- `2026-12-04T18:33:01-04:00` **vapor** [`f3ae198`](https://github.com/vaportown/vapor/commit/f3ae198b1943dec1bd413c47642ec8689ef97636) — fix: unwrap agy usage command.data envelope and accept mcp plugin manifests (#23) ([PR #23](https://github.com/vaportown/vapor/pull/23))
- `2026-12-04T18:34:35-04:00` **vapor-mac** [`be88d34`](https://github.com/vaportown/vapor-mac/commit/be88d342f9c318f50ed8a7d640b9d103b9e74363) — feat: v0.3.0 Vapor Browser companion UX, 1-click install, and editorial Activity log (#10) ([PR #10](https://github.com/vaportown/vapor-mac/pull/10))
- `2026-12-04T18:37:02-04:00` **vaportown** [`80db285`](https://github.com/vaportown/vaportown/commit/80db28588dfb44e7a2389be4ec4eeeda56c8d059) — perf(web): split doc-nav metadata from full docs prose and lazy-mount modals (#41) ([PR #41](https://github.com/vaportown/vaportown/pull/41))
- `2026-12-04T18:39:19-04:00` **vapor** [`1187132`](https://github.com/vaportown/vapor/commit/1187132ed7527dde16f624f5fdbe34f67a066119) — feat(core): add route_dispatch proptest, cargo-deny policy, and ratchet budgets (#24) ([PR #24](https://github.com/vaportown/vapor/pull/24))
- `2026-12-04T18:40:15-04:00` **vapor** [`51877de`](https://github.com/vaportown/vapor/commit/51877dec592ca9f2704fada08abe7e8480f3be47) — fix(antigravity): parse nested buckets inside agy usage groups (#25) ([PR #25](https://github.com/vaportown/vapor/pull/25))
- `2026-12-04T18:41:19-04:00` **vapor-mac** [`05be6e0`](https://github.com/vaportown/vapor-mac/commit/05be6e0da86aa8ae3c29ed17004a14377cd93d5b) — perf(core): enforce PoolReducer hot-path latency budget in CI (#11) ([PR #11](https://github.com/vaportown/vapor-mac/pull/11))
- `2026-12-04T18:44:24-04:00` **vaportown** [`a031c23`](https://github.com/vaportown/vaportown/commit/a031c231ddc186eba51a68b4f3106bf747c58302) — feat(mockups): strip clutter, triplanar rocks, fine foliage, organic grass, half-res volumetric vapor & GPU frame budgeting (#42) ([PR #42](https://github.com/vaportown/vaportown/pull/42))
- `2026-12-04T18:44:56-04:00` **vapor** [`966e292`](https://github.com/vaportown/vapor/commit/966e2924c9dfae3e4cd11b05315c5eca3661d2b2) — fix(ci): pre-compile before timing workspace_test_ms and deflake debug dst_100_seeds_fast (#26) ([PR #26](https://github.com/vaportown/vapor/pull/26))

## 06. Make failures reproducible

**Strategy:** A doctor command exposed daemon, pool and plugin state in one place.

_Window: 2026-12-04T18:55:09-04:00 → 2026-12-04T19:18:56-04:00 · 14 commits across vapor-mac, vapor, vapor-browser, vaportown, vapor-diagrams_

The operator wanted a quick route from a symptom on screen to a reproducible case. Native scenario drivers and a test harness captured the states reviewers needed to replay.

### Operator Prompts

> "are you sure we have dogfooded sufficiently, also make sure we have amazing observability so that improving the running app while i use it is extremely fast" — _18:52 (88w prompt excerpt · Make failures visible)_

> "propose more ... yes let's do it all of it" — _19:12 (curated conversation excerpt · Ask what remains)_

### Key Inflection Points

- **Full-stack vapor doctor [--json]** ([vapor#28](https://github.com/vaportown/vapor/pull/28)): Gives both humans and coding agents a single machine-readable health check across daemon, pool, and plugins.
- **Vapor.app v0.3.1 dogfood harness** ([vapor-mac#13](https://github.com/vaportown/vapor-mac/pull/13)): Adds live observability, a scenario driver, and an agent-desktop dogfood harness alongside a 50us reducer budget.
- **SVG XSS safety invariants** ([vapor-diagrams#8](https://github.com/vaportown/vapor-diagrams/pull/8)): Proves vapor-diagrams escapes untrusted labels and enforces strict TypeScript hygiene in CI.
- **Thin LTO & fleet verify-repo gates** ([vapor#31](https://github.com/vaportown/vapor/pull/31)): Enables LTO + symbol stripping, denies yanked crates, and adds workflow-pinning/purity gates to native repos.

### Commits

- `2026-12-04T18:55:09-04:00` **vapor-mac** [`1b10790`](https://github.com/vaportown/vapor-mac/commit/1b10790ceb0bdf63e191780f8d6431e2d6561bfe) — perf(ci): deduplicate Linux swift test and ratchet reducer_event_us_p99 to 50us (#12) ([PR #12](https://github.com/vaportown/vapor-mac/pull/12))
- `2026-12-04T18:58:04-04:00` **vapor** [`51b1bde`](https://github.com/vaportown/vapor/commit/51b1bde89e9bc5fed318b52dddbe1d8a18b9f3e4) — perf(ci): prune unused deps, enforce cargo-deny, and ratchet budgets (#27) ([PR #27](https://github.com/vaportown/vapor/pull/27))
- `2026-12-04T18:58:56-04:00` **vapor-browser** [`490b3f4`](https://github.com/vaportown/vapor-browser/commit/490b3f4c597f1a31dd7970c798385766294d60cf) — feat(ci): add code-enforced Swift test-time budget gate (#16) ([PR #16](https://github.com/vaportown/vapor-browser/pull/16))
- `2026-12-04T18:59:56-04:00` **vapor** [`c075f5c`](https://github.com/vaportown/vapor/commit/c075f5c0b75ccca877a7d966cda2763d105842eb) — feat(cli): add vapor doctor [--json] full-stack observability command (#28) ([PR #28](https://github.com/vaportown/vapor/pull/28))
- `2026-12-04T19:01:13-04:00` **vapor-mac** [`c540614`](https://github.com/vaportown/vapor-mac/commit/c540614f5ed7d567da78522bf82fb76533d0dd94) — feat: v0.3.1 live observability, scenario driver, and agent-desktop dogfood harness (#13) ([PR #13](https://github.com/vaportown/vapor-mac/pull/13))
- `2026-12-04T19:03:22-04:00` **vaportown** [`c1c8838`](https://github.com/vaportown/vaportown/commit/c1c883885deb914bc315e786b4b10ea861dd8d0c) — perf(web): split VaporMark & UI subpath lazy chunks and ratchet budgets (#43) ([PR #43](https://github.com/vaportown/vaportown/pull/43))
- `2026-12-04T19:03:54-04:00` **vapor-diagrams** [`a55537c`](https://github.com/vaportown/vapor-diagrams/commit/a55537ce21492fe2a5f834de18377f311bedb004) — feat(test): add SVG XSS safety invariants and ratchet budgets (#8) ([PR #8](https://github.com/vaportown/vapor-diagrams/pull/8))
- `2026-12-04T19:06:44-04:00` **vapor** [`b09d170`](https://github.com/vaportown/vapor/commit/b09d170e35fd812bfcdf491b32b5c92285eea3f6) — fix(deny): allow local workspace path dependencies in cargo-deny bans (#29) ([PR #29](https://github.com/vaportown/vapor/pull/29))
- `2026-12-04T19:06:48-04:00` **vapor-diagrams** [`31705f3`](https://github.com/vaportown/vapor-diagrams/commit/31705f3c40b5afdc0879e1111d16865f5ab628b7) — fix(ci): resolve @types/node for strict tsc and remove nonexistent edges field (#9) ([PR #9](https://github.com/vaportown/vapor-diagrams/pull/9))
- `2026-12-04T19:09:49-04:00` **vapor** [`024b88a`](https://github.com/vaportown/vapor/commit/024b88ad5498369e38ecaa8c827b8247e93ed212) — fix(cargo): specify explicit version on workspace path dependencies for cargo-deny (#30) ([PR #30](https://github.com/vaportown/vapor/pull/30))
- `2026-12-04T19:15:29-04:00` **vaportown** [`35e21b4`](https://github.com/vaportown/vaportown/commit/35e21b4b184ea55c02f010a370baf6263f86fca0) — fix(mockups): depth-safe fog, full-width curated vista, organic pine islands, zero-jank incremental load & locked zoom (#44) ([PR #44](https://github.com/vaportown/vaportown/pull/44))
- `2026-12-04T19:18:46-04:00` **vapor** [`e45226a`](https://github.com/vaportown/vapor/commit/e45226ae20364ff973b7ae1b2c7166e8306273fc) — perf(release): enable thin LTO + symbol stripping and deny yanked crates (#31) ([PR #31](https://github.com/vaportown/vapor/pull/31))
- `2026-12-04T19:18:51-04:00` **vapor-mac** [`2fc8467`](https://github.com/vaportown/vapor-mac/commit/2fc846769d7a69f321737716b8e20523f93ccafa) — feat(ci): add verify-repo hygiene/purity gate, pin release checkout, and ratchet budgets (#14) ([PR #14](https://github.com/vaportown/vapor-mac/pull/14))
- `2026-12-04T19:18:56-04:00` **vapor-browser** [`153a582`](https://github.com/vaportown/vapor-browser/commit/153a5824bdd4b3bdf715361243f6ef78999f8c73) — feat(ci): add verify-repo workflow pinning/hygiene gate and pin release checkout (#17) ([PR #17](https://github.com/vaportown/vapor-browser/pull/17))

## 07. Keep the palette, cut the dependency

**Strategy:** The operator asked for the old visual style back and named what to preserve.

_Window: 2026-12-04T19:29:31-04:00 → 2026-12-04T19:53:54-04:00 · 15 commits across vaportown, vapor, vapor-mac, vapor-browser, vapor-diagrams, vapor-plugin-claude-reset_

The site kept its shared surfaces, replaced a large UI dependency with smaller accessible controls and gained replayable visual checks. The first buildlog linked those decisions to commits.

### Operator Prompts

> "i want to create a /buildlog on vapor.town/buildlog which documents chronologically the work and links to the commits across different related repos... use your own editorial voice to paint a narrative throughline" — _19:22 (160w prompt excerpt · Document the work)_

> "also i kinda miss the old style let's return to that in a lot of ways while preserving some of the learnings here" — _19:37 (23w prompt excerpt · Preserve what worked)_

### Key Inflection Points

- **Zero-dep WAI-ARIA (-33% JS, -82% modules)** ([vaportown#45](https://github.com/vaportown/vaportown/pull/45)): Replaces react-aria-components with bespoke accessible primitives, dropping main client gzip to 125 kB.
- **Vapor.app v0.4.0 → v0.5.0 Rex-native UI** ([vapor-mac#17](https://github.com/vaportown/vapor-mac/pull/17)): Ships obsidian FloatingPanel, headless Retina snapshot harness, matte charcoal UI, and bundled OpenMono Nerd.
- **Recursive /buildlog launch** ([vaportown#47](https://github.com/vaportown/vaportown/pull/47)): Ships the watermark-cached multi-repo buildlog, SVG swimlane, and editorial playbook to vapor.town/buildlog.
- **Swiss-grid synthesis & ra visual QA** ([vaportown#49](https://github.com/vaportown/vaportown/pull/49)): Restores Vapor's industrial palette while keeping new editorial surfaces and adds ra visual journey config.

### Commits

- `2026-12-04T19:29:31-04:00` **vaportown** [`c9fc4ed`](https://github.com/vaportown/vaportown/commit/c9fc4ed62b56f273d8802ef552d5349540345bf8) — feat(web): adopt Superlogical editorial design language, 2D landing mockups, and blog/vision/changelog/download surfaces (#46) ([PR #46](https://github.com/vaportown/vaportown/pull/46))
- `2026-12-04T19:29:50-04:00` **vaportown** [`9e02c83`](https://github.com/vaportown/vaportown/commit/9e02c8386fc65c572bc89906fae38d82db955fff) — perf(ui): replace react-aria-components with zero-dep WAI-ARIA primitives (-33% JS bundle, -82% modules) (#45) ([PR #45](https://github.com/vaportown/vaportown/pull/45))
- `2026-12-04T19:29:57-04:00` **vapor** [`b29915d`](https://github.com/vaportown/vapor/commit/b29915d22a55d00809e20e1b8e876e245cf4b880) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#32) ([PR #32](https://github.com/vaportown/vapor/pull/32))
- `2026-12-04T19:30:03-04:00` **vapor-mac** [`a4dad25`](https://github.com/vaportown/vapor-mac/commit/a4dad2537846adcba1f88b745771980686065ae2) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#16) ([PR #16](https://github.com/vaportown/vapor-mac/pull/16))
- `2026-12-04T19:30:08-04:00` **vapor-browser** [`ac3fad6`](https://github.com/vaportown/vapor-browser/commit/ac3fad6c7043d6640ecd41e87669f8047cba11d4) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#18) ([PR #18](https://github.com/vaportown/vapor-browser/pull/18))
- `2026-12-04T19:30:13-04:00` **vapor-diagrams** [`01d5eca`](https://github.com/vaportown/vapor-diagrams/commit/01d5eca0f702cfca876a1e7f773130b79afc281c) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#10) ([PR #10](https://github.com/vaportown/vapor-diagrams/pull/10))
- `2026-12-04T19:30:18-04:00` **vapor-plugin-claude-reset** [`0ac709a`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/0ac709a29f4f79035151d112c6e838ad9edb960a) — docs(readme): adopt Superlogical/Ghostty README presentation and Vapor suite links (#14) ([PR #14](https://github.com/vaportown/vapor-plugin-claude-reset/pull/14))
- `2026-12-04T19:34:17-04:00` **vapor-mac** [`d1944c9`](https://github.com/vaportown/vapor-mac/commit/d1944c9a48a4a249caad6cc89ecb916c0ebefe7b) — feat: v0.4.0 custom obsidian FloatingPanel macOS UI and headless Retina snapshot harness (#15) ([PR #15](https://github.com/vaportown/vapor-mac/pull/15))
- `2026-12-04T19:35:54-04:00` **vaportown** [`ba6aa48`](https://github.com/vaportown/vaportown/commit/ba6aa48589dd8dfd89acaab46cb5f6b93d4549f9) — feat(buildlog): add /buildlog multi-repo chronicle, incremental cache pipeline, and editorial playbook (#47) ([PR #47](https://github.com/vaportown/vaportown/pull/47))
- `2026-12-04T19:40:02-04:00` **vaportown** [`db13948`](https://github.com/vaportown/vaportown/commit/db139488c08e2bc248bff03d8aacec532b4bc69b) — feat(mockups): tight head-on centered framing, 5-tier needle-textured pines, dual-flank islands & merino felt mat (#48) ([PR #48](https://github.com/vaportown/vaportown/pull/48))
- `2026-12-04T19:43:24-04:00` **vaportown** [`06cc2de`](https://github.com/vaportown/vaportown/commit/06cc2debb3bbc7d5a831d3143226aa4c57382b35) — fix(web): restore Vapor Swiss-grid palette/header, fix 2D mockup CSS loading, and visually verify landing (#49) ([PR #49](https://github.com/vaportown/vaportown/pull/49))
- `2026-12-04T19:44:40-04:00` **vapor-plugin-claude-reset** [`6dfb138`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/6dfb1382550f2b987e755cd5e4f4e38e0c6883ba) — feat(ci): add verify-repo hygiene gate, Swift test budget gate, and pin release checkout (#15) ([PR #15](https://github.com/vaportown/vapor-plugin-claude-reset/pull/15))
- `2026-12-04T19:48:23-04:00` **vapor** [`a39078f`](https://github.com/vaportown/vapor/commit/a39078fe20cc4ab09e6d249728acdf5267d14d07) — perf(ci): enforce stripped release binary size budgets for vapor and vapord (#33) ([PR #33](https://github.com/vaportown/vapor/pull/33))
- `2026-12-04T19:48:33-04:00` **vaportown** [`5e77767`](https://github.com/vaportown/vaportown/commit/5e7776798521144bb1423eca17410eadec632f84) — feat(qa): add ra visual/journey config for vapor.town surfaces (#50) ([PR #50](https://github.com/vaportown/vaportown/pull/50))
- `2026-12-04T19:53:54-04:00` **vapor-mac** [`9f8bc3b`](https://github.com/vaportown/vapor-mac/commit/9f8bc3b61b259fb2ec5e6e5d8a087607d818b18e) — feat: v0.5.0 Rex-native matte charcoal UI and bundled OpenMono Nerd font (#17) ([PR #17](https://github.com/vaportown/vapor-mac/pull/17))

## 08. Give each product a front door

**Strategy:** Browser, Router and Dispatch each got a page explaining what a visitor could do.

_Window: 2026-12-04T19:59:05-04:00 → 2026-12-04T20:59:59-04:00 · 13 commits across vapor-browser, vaportown, vapor, vapor-plugin-claude-reset, vapor-music_

Music added a playable surface. As the suite spread across product pages, the operator asked a new question about the build itself: how long did a request take to show up as a merged change?

### Operator Prompts

> "time from  prompt-to-merged-pr probably indicates like agent velocity and dev velocity" — _20:31 (109w prompt excerpt · Measure the pace)_

### Key Inflection Points

- **Explain the Router and Dispatch** ([vaportown#54](https://github.com/vaportown/vaportown/pull/54)): Dedicated product pages connect the subscription router and self-organizing task dispatcher to the homepage.
- **Bring active projects forward** ([vapor#35](https://github.com/vaportown/vapor/pull/35)): vapord orders projects by active Rex session, then recent modification time.
- **Close visual QA findings** ([vaportown#52](https://github.com/vaportown/vaportown/pull/52)): Fixes narrow-screen glyph overlap and code-comment contrast.
- **Launch Vapor Music** ([vaportown#57](https://github.com/vaportown/vaportown/pull/57)): Adds the full-screen score instrument and a local history importer.

### Commits

- `2026-12-04T19:59:05-04:00` **vapor-browser** [`d6baa09`](https://github.com/vaportown/vapor-browser/commit/d6baa0926ea3826addde1dd0eacfdff6553234ac) — feat: add macOS app icon and high-legibility human handoff footer (v0.3.0) (#19) ([PR #19](https://github.com/vaportown/vapor-browser/pull/19))
- `2026-12-04T19:59:18-04:00` **vaportown** [`2e9f8d5`](https://github.com/vaportown/vaportown/commit/2e9f8d59be0a34c2eeec4725454f19becc0c1514) — feat(web): add /browser landing page, highlight Vapor.app & modes of use, and strip non-production surface links (#51) ([PR #51](https://github.com/vaportown/vaportown/pull/51))
- `2026-12-04T19:59:26-04:00` **vapor** [`b6d2dab`](https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57) — perf(budgets): ratchet binary size, dispatch p99, and VT throughput ceilings (#34) ([PR #34](https://github.com/vaportown/vapor/pull/34))
- `2026-12-04T19:59:54-04:00` **vapor-browser** [`8283ba1`](https://github.com/vaportown/vapor-browser/commit/8283ba141cfe80db5538fa92c42b488200029de8) — perf(budgets): ratchet swift_test_ms ceiling from 15s to 6s (#20) ([PR #20](https://github.com/vaportown/vapor-browser/pull/20))
- `2026-12-04T19:59:58-04:00` **vapor-plugin-claude-reset** [`a8bb7d5`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/a8bb7d53771a169f5181f9e22096d89b97e26222) — perf(budgets): ratchet swift_test_ms ceiling from 15s to 6s (#16) ([PR #16](https://github.com/vaportown/vapor-plugin-claude-reset/pull/16))
- `2026-12-04T20:02:03-04:00` **vaportown** [`dbeecdd`](https://github.com/vaportown/vaportown/commit/dbeecddf8869b6dff5c255c53eada06a60041cad) — fix(ui): resolve ra check glyph overlap on mobile and code comment WCAG contrast (#52) ([PR #52](https://github.com/vaportown/vaportown/pull/52))
- `2026-12-04T20:03:04-04:00` **vaportown** [`159472c`](https://github.com/vaportown/vaportown/commit/159472c0c8e2c017acf02d4a9f96fa124e8f9fd0) — feat(buildlog): add multi-granularity code velocity charts, agy prompt telemetry, and operator habits (#53) ([PR #53](https://github.com/vaportown/vaportown/pull/53))
- `2026-12-04T20:25:28-04:00` **vapor-music** [`5af8194`](https://github.com/vaportown/vapor-music/commit/5af81941fa528d95dcc0143c5a26fc26a093c350) — Initialize the Vapor Music repository
- `2026-12-04T20:26:15-04:00` **vapor** [`14aa083`](https://github.com/vaportown/vapor/commit/14aa08395fa4f3e5e2c1131a1ce8957f2ee326c5) — feat(vapord): sort GET /v1/projects by active Rex session then recent mtime (#35) ([PR #35](https://github.com/vaportown/vapor/pull/35))
- `2026-12-04T20:26:49-04:00` **vaportown** [`3527d2a`](https://github.com/vaportown/vaportown/commit/3527d2a1a7bacf4022ac397e5b5658a96df9885d) — feat(web): add /router and /dispatch landing pages and unifying homepage narrative (#54) ([PR #54](https://github.com/vaportown/vaportown/pull/54))
- `2026-12-04T20:27:09-04:00` **vaportown** [`d44d22f`](https://github.com/vaportown/vaportown/commit/d44d22f0f3881f5b4542ba8ee0cd97265b50cab3) — feat(web): mount full-width 3D hero above Meet Vapor with mobile-safe top-right orbit toggle (#55) ([PR #55](https://github.com/vaportown/vaportown/pull/55))
- `2026-12-04T20:53:53-04:00` **vapor-music** [`c92586e`](https://github.com/vaportown/vapor-music/commit/c92586e57e771b04c6fbbe0c88ad899d124d9e88) — Publish portable Vapor Music score and sound engines (#1) ([PR #1](https://github.com/vaportown/vapor-music/pull/1))
- `2026-12-04T20:59:59-04:00` **vaportown** [`bf31406`](https://github.com/vaportown/vaportown/commit/bf314061deef4ed95fafd799ee93d1d427d04c5d) — Launch Vapor Music at /music (#57) ([PR #57](https://github.com/vaportown/vaportown/pull/57))

## 09. Check the measuring tools

**Strategy:** The buildlog began pairing requests with merge receipts. Its own reader then needed a repair.

_Window: 2026-12-04T21:11:17-04:00 → 2026-12-04T21:56:53-04:00 · 10 commits across vaportown, vapor-mac, vapor, vapor-music_

Security analysis caught a slow extraction pattern in the transcript reader. A bounded scan replaced it. The same pass brought native quota and usage information into view.

### Key Inflection Points

- **Inspectable delivery metrics** ([vaportown#60](https://github.com/vaportown/vaportown/pull/60)): Pairs observed human turns with exact public merge receipts and retains the attribution denominator.
- **A bounded transcript reader** ([vaportown#62](https://github.com/vaportown/vaportown/pull/62)): Replaces a backtracking-prone extraction pattern with linear marker scans and an adversarial regression.
- **Initialize native Codex usage** ([vapor#37](https://github.com/vaportown/vapor/pull/37)): Repairs provider usage connection setup at the native boundary.
- **Keep quotas in sight** ([vapor-mac#19](https://github.com/vaportown/vapor-mac/pull/19)): Retains visible account capacity during active work.

### Commits

- `2026-12-04T21:11:17-04:00` **vaportown** [`9eab394`](https://github.com/vaportown/vaportown/commit/9eab3944d9bcf6ee564cbb83a2fe228fcbc3d9fb) — Keep listening-history imports local on the production CDN (#59) ([PR #59](https://github.com/vaportown/vaportown/pull/59))
- `2026-12-04T21:20:52-04:00` **vapor-mac** [`cc10601`](https://github.com/vaportown/vapor-mac/commit/cc106015f933d6611ae0373c55342776589aa10a) — feat: unify Home with task dispatch and live account usage (#18) ([PR #18](https://github.com/vaportown/vapor-mac/pull/18))
- `2026-12-04T21:22:52-04:00` **vapor** [`906027a`](https://github.com/vaportown/vapor/commit/906027ad511c2240efb62b1425f9c8e9cc920c8c) — feat: add declarative routing and bounded capability hooks (#36) ([PR #36](https://github.com/vaportown/vapor/pull/36))
- `2026-12-04T21:24:17-04:00` **vaportown** [`7dbb1f9`](https://github.com/vaportown/vaportown/commit/7dbb1f99cfb8614b356e7f249f4554fe2f576f7e) — Make buildlog delivery and prompting metrics inspectable (#60) ([PR #60](https://github.com/vaportown/vaportown/pull/60))
- `2026-12-04T21:31:52-04:00` **vaportown** [`197b6b2`](https://github.com/vaportown/vaportown/commit/197b6b2be8d9be14b1de9d3d2e5e751540a96f42) — fix(buildlog): scan request markers without regex backtracking (#62) ([PR #62](https://github.com/vaportown/vaportown/pull/62))
- `2026-12-04T21:37:55-04:00` **vapor** [`ea0be6c`](https://github.com/vaportown/vapor/commit/ea0be6cf8b4424e2973df9aa52358c7b48c044c0) — fix(providers): initialize native Codex usage connections (#37) ([PR #37](https://github.com/vaportown/vapor/pull/37))
- `2026-12-04T21:42:48-04:00` **vapor-mac** [`1d9051c`](https://github.com/vaportown/vapor-mac/commit/1d9051ca894428a8f6b23048ab03bec9b4514d25) — fix: keep account quotas visible during active work (v0.6.1) (#19) ([PR #19](https://github.com/vaportown/vapor-mac/pull/19))
- `2026-12-04T21:43:35-04:00` **vapor-music** [`d55812e`](https://github.com/vaportown/vapor-music/commit/d55812edcc4a5479363ec42b99781ce41c94dd58) — Open the musical palette with six forms, strummed guitars and live grain delay (#2) ([PR #2](https://github.com/vaportown/vapor-music/pull/2))
- `2026-12-04T21:46:08-04:00` **vapor** [`3cf1e45`](https://github.com/vaportown/vapor/commit/3cf1e459b91eff255030f49ad18ca90d6faddb75) — fix(release): qualify native archives and publish v0.1.1 (#38) ([PR #38](https://github.com/vaportown/vapor/pull/38))
- `2026-12-04T21:56:53-04:00` **vaportown** [`69d8b97`](https://github.com/vaportown/vaportown/commit/69d8b97ad31d618afa6ae4d75e335a67ea218203) — Play the expanded Vapor Music edition and show its texture changes (#63) ([PR #63](https://github.com/vaportown/vaportown/pull/63))

## 10. Pair hosts through Cloud Relay and strip stock Aqua chrome

**Strategy:** Remote hosts needed authenticated pairing, and the native apps needed custom GPU-composited controls instead of stock macOS menus.

_Window: 2026-12-04T22:05:57-04:00 → 2026-12-05T01:08:26-04:00 · 28 commits across vapor, vaportown, vapor-mac, vapor-browser, vapor-music_

Vapor Pro billing, passkey device pairing, and Durable Object Cloud Relay linked remote machines to the pool daemon. In the same late-night pass, Vapor.app bundled the browser and quota-reset helpers, replaced stock AppKit popovers with custom CALayer controls and obsidian meters, and turned /buildlog into a multi-provider visual essay.

### Key Inflection Points

- **Vapor Pro billing & Cloud Relay** ([vaportown#56](https://github.com/vaportown/vaportown/pull/56)): Adds passkey sign-in, device pairing, Durable Object relay queues, and push alerts on vapor.town.
- **Authenticated multi-host daemon linking** ([vapor#41](https://github.com/vaportown/vapor/pull/41)): Connects vapord across machines over Cloud Relay with host-scoped lease and usage sync.
- **Obsidian design system & bundled helpers** ([vapor-mac#25](https://github.com/vaportown/vapor-mac/pull/25)): Bundles VaporBrowser and VaporClaudeReset inside Vapor.app alongside custom CALayer menus, OpenMono glyphs, and precision meters.
- **Multi-provider visual essay & token reconciliation** ([vaportown#70](https://github.com/vaportown/vaportown/pull/70)): Rebuilds /buildlog around shared provider scales, hourly code volume, and verified parent/worker token ledgers.

### Commits

- `2026-12-04T22:05:57-04:00` **vapor** [`2ea04f5`](https://github.com/vaportown/vapor/commit/2ea04f55e355c66a3e95f7b487c17a1619f38f0f) — fix(install): atomically replace running CLI executables (#40) ([PR #40](https://github.com/vaportown/vapor/pull/40))
- `2026-12-04T22:08:17-04:00` **vaportown** [`14d4bca`](https://github.com/vaportown/vaportown/commit/14d4bca99d146a70a572892968d5e4a96dd63011) — Fix routing examples, mobile readability, and replay coverage (#61) ([PR #61](https://github.com/vaportown/vaportown/pull/61))
- `2026-12-04T22:20:11-04:00` **vapor** [`bc0bab1`](https://github.com/vaportown/vapor/commit/bc0bab130af535fd037d84311cc0548baa2f434d) — fix(routing): clean up timed-out hooks for v0.1.2 (#39) ([PR #39](https://github.com/vaportown/vapor/pull/39))
- `2026-12-04T22:26:13-04:00` **vaportown** [`448a300`](https://github.com/vaportown/vaportown/commit/448a300e30667e42547ffbaf384f12eb6609cf79) — Add Vapor Pro billing, device pairing, Cloud Relay and push alerts (#56) ([PR #56](https://github.com/vaportown/vaportown/pull/56))
- `2026-12-04T22:27:37-04:00` **vaportown** [`4c5a4e9`](https://github.com/vaportown/vaportown/commit/4c5a4e90bbc4920099bf728a618579680214f1f0) — docs: correct pool inspection command (#64) ([PR #64](https://github.com/vaportown/vaportown/pull/64))
- `2026-12-04T22:28:26-04:00` **vapor-mac** [`11868fa`](https://github.com/vaportown/vapor-mac/commit/11868fa96482c07282c84aae7134db0b2754550a) — feat(ui): custom Rex-native menus and GPU-composited smooth scrolling (#21) ([PR #21](https://github.com/vaportown/vapor-mac/pull/21))
- `2026-12-04T22:28:35-04:00` **vapor-browser** [`ae1636a`](https://github.com/vaportown/vapor-browser/commit/ae1636a03ea8c8df0bd4bad403ec31b750dec669) — feat(ui): GPU-composited CALayer handoff controls and native UI standard (#21) ([PR #21](https://github.com/vaportown/vapor-browser/pull/21))
- `2026-12-04T22:29:33-04:00` **vaportown** [`44e34bc`](https://github.com/vaportown/vaportown/commit/44e34bc15763fc1f27d01b94bb1e789a2ae38d53) — Improve terminal mockup status text contrast (#65) ([PR #65](https://github.com/vaportown/vaportown/pull/65))
- `2026-12-04T22:43:38-04:00` **vapor-mac** [`d3c1ea5`](https://github.com/vaportown/vapor-mac/commit/d3c1ea51f602cb0f3aadb6b354e8af608890096c) — chore(release): bump VaporMacVersion to v0.6.2 (build 10) (#22) ([PR #22](https://github.com/vaportown/vapor-mac/pull/22))
- `2026-12-04T22:49:55-04:00` **vaportown** [`ec95d6c`](https://github.com/vaportown/vaportown/commit/ec95d6c70d82561785922b64f3ff17305345559d) — fix(deploy): bind production email and verify deployed revision (#66) ([PR #66](https://github.com/vaportown/vaportown/pull/66))
- `2026-12-04T22:50:04-04:00` **vaportown** [`e20d597`](https://github.com/vaportown/vaportown/commit/e20d5977fb2b2d939b30fafae94af7d39953ee17) — Turn the buildlog into a multi-provider visual essay (#67) ([PR #67](https://github.com/vaportown/vaportown/pull/67))
- `2026-12-04T22:58:26-04:00` **vapor-mac** [`f12a823`](https://github.com/vaportown/vapor-mac/commit/f12a823627bcda2c48075e3f943570f50f7939d2) — feat(builtins): bundle VaporBrowser & VaporClaudeReset and auto-configure claim-reset (v0.6.3) (#23) ([PR #23](https://github.com/vaportown/vapor-mac/pull/23))
- `2026-12-04T23:19:18-04:00` **vapor** [`d43b8ec`](https://github.com/vaportown/vapor/commit/d43b8ece1396592f29d71415d6e868e36665accf) — Add authenticated multi-host Cloud Relay and native host linking (#41) ([PR #41](https://github.com/vaportown/vapor/pull/41))
- `2026-12-04T23:27:26-04:00` **vapor-browser** [`e805859`](https://github.com/vaportown/vapor-browser/commit/e805859aad235d757dcd59ee26e47652316ca612) — Fix handoff footer covering the browser page (#22) ([PR #22](https://github.com/vaportown/vapor-browser/pull/22))
- `2026-12-04T23:30:12-04:00` **vapor** [`7c45293`](https://github.com/vaportown/vapor/commit/7c45293fe012e660540c1dcbf56e693ea3e98196) — release: bump workspace to 0.2.0 (#42) ([PR #42](https://github.com/vaportown/vapor/pull/42))
- `2026-12-04T23:33:15-04:00` **vaportown** [`92afda9`](https://github.com/vaportown/vaportown/commit/92afda911bcd5025783e2cd5fa918e685f47e646) — Lead the buildlog with strategy, prompting, and compounding checks (#69) ([PR #69](https://github.com/vaportown/vaportown/pull/69))
- `2026-12-04T23:36:53-04:00` **vapor-browser** [`06b8b99`](https://github.com/vaportown/vapor-browser/commit/06b8b9988cca12c917dce3b2c0ded7cb4544a238) — fix(server): exit non-zero on NWListener bind failure instead of hanging (#23) ([PR #23](https://github.com/vaportown/vapor-browser/pull/23))
- `2026-12-04T23:37:52-04:00` **vapor-mac** [`7e477c2`](https://github.com/vaportown/vapor-mac/commit/7e477c2762a5c14b223b6fb5ffd78d625957723e) — feat(ux): actionable recovery banners, self-healing plugins, and expanded agent journeys (v0.6.4) (#24) ([PR #24](https://github.com/vaportown/vapor-mac/pull/24))
- `2026-12-04T23:55:50-04:00` **vaportown** [`3c57ef1`](https://github.com/vaportown/vaportown/commit/3c57ef1dbaf3e17285024b19ea456a0e15b86f0c) — Simplify navigation and verify open states and desktop Orbit (#68) ([PR #68](https://github.com/vaportown/vaportown/pull/68))
- `2026-12-05T00:05:23-04:00` **vapor-mac** [`7de34b1`](https://github.com/vaportown/vapor-mac/commit/7de34b1852d811d70fa1521fbb01f846953cfb7a) — feat(design): v0.7.0 vapor.town obsidian design system, OpenMono glyphs, precision meters & keycaps (#25) ([PR #25](https://github.com/vaportown/vapor-mac/pull/25))
- `2026-12-05T00:15:24-04:00` **vapor-music** [`e31dd23`](https://github.com/vaportown/vapor-music/commit/e31dd2334254c89eefd3b58ea813d838ed80230b) — Vapor Music 1.2.0: develop motifs, shape the mix and expose field sounds (#3) ([PR #3](https://github.com/vaportown/vapor-music/pull/3))
- `2026-12-05T00:18:34-04:00` **vaportown** [`a9833d9`](https://github.com/vaportown/vaportown/commit/a9833d975327e959c17174ec7580692c0d2c5854) — Show the build in time and reconcile its agent usage (#70) ([PR #70](https://github.com/vaportown/vaportown/pull/70))
- `2026-12-05T00:24:19-04:00` **vaportown** [`14b6560`](https://github.com/vaportown/vaportown/commit/14b65608c592b11fa7c993df04d3172bf6ba2847) — Show environmental audio and Dawn instrument icons in Vapor Music (#71) ([PR #71](https://github.com/vaportown/vaportown/pull/71))
- `2026-12-05T00:29:41-04:00` **vapor-browser** [`8de4c91`](https://github.com/vaportown/vapor-browser/commit/8de4c911da2432b1e6fee50c06068e78e3406bc8) — Use the canonical Vapor mark in the Browser app icon (#24) ([PR #24](https://github.com/vaportown/vapor-browser/pull/24))
- `2026-12-05T00:31:32-04:00` **vapor-mac** [`4316f15`](https://github.com/vaportown/vapor-mac/commit/4316f157e8b2ce1af794534c0d481bac1172badc) — feat(ux): non-activating hotkey toggle, inline auto-detecting Add Account, and clear menu UX (v0.7.1) (#26) ([PR #26](https://github.com/vaportown/vapor-mac/pull/26))
- `2026-12-05T00:50:29-04:00` **vaportown** [`f790a9b`](https://github.com/vaportown/vaportown/commit/f790a9b93816d31c4981ed89ad52deb043720a75) — Make hourly code activity readable and enforce Vapor Town design tokens (#72) ([PR #72](https://github.com/vaportown/vaportown/pull/72))
- `2026-12-05T01:08:00-04:00` **vapor** [`6c7f513`](https://github.com/vaportown/vapor/commit/6c7f513d9abc18d3d1fda260cf588030618ba386) — perf(vapord): parallelize per-account usage probing and track task model tier (#43) ([PR #43](https://github.com/vaportown/vapor/pull/43))
- `2026-12-05T01:08:26-04:00` **vapor-mac** [`7a40c0d`](https://github.com/vaportown/vapor-mac/commit/7a40c0d706a7ac61d8db175ad13d6f99c5a3ab19) — feat(ux): vector provider icons, 6-slot semantic palette, auto-sync freshness & model tier schematic (v0.7.2) (#27) ([PR #27](https://github.com/vaportown/vapor-mac/pull/27))

## 11. Relicense under FSL-1.1-MIT and harden the local browser boundary

**Strategy:** Aligning the core suite under Functional Source License 1.1 clarified commercial terms while closing cross-origin risks on the loopback browser daemon.

_Window: 2026-12-05T09:40:35-04:00 → 2026-12-05T11:20:19-04:00 · 14 commits across vaportown, vapor, vapor-browser, vapor-mac, vapor-music_

The router, browser, and Mac companion moved to FSL-1.1-MIT. Alongside the license sweep, the homepage gained a 24-hour diurnal seascape with coupled tides and seabirds, Vapor Music added city-pop and sequenced synth arrangements, and vapor-browser began rejecting web-page or DNS-rebound requests while requiring a token off-host.

### Key Inflection Points

- **Suite-wide FSL-1.1-MIT relicensing** ([vapor#44](https://github.com/vaportown/vapor/pull/44)): Moves vapor, vapor-browser, and vapor-mac onto Functional Source License 1.1 with two-year MIT conversion.
- **24-hour diurnal seascape & coupled tides** ([vaportown#78](https://github.com/vaportown/vaportown/pull/78)): Adds astronomical sun and moon tracks, seabird kinematics, coupled wind/tide shaders, and an underlit MacBook keyboard.
- **Five-layer verification & CI ratchet table** ([vaportown#74](https://github.com/vaportown/vaportown/pull/74)): Documents the types, property-test, simulation, journey, and formal-proof stack with commit-verified payoff receipts.
- **Origin, DNS-rebinding & off-Mac token guard** ([vapor-browser#27](https://github.com/vaportown/vapor-browser/pull/27)): Blocks browser-origin and rebound-host requests to vapor-browser and enforces bearer authentication beyond loopback.

### Commits

- `2026-12-05T09:40:35-04:00` **vaportown** [`1db97e2`](https://github.com/vaportown/vaportown/commit/1db97e2e079faf5fe2b3b49e9327625e155bcab9) — Show hero Lock control only after dragging and hide Orbit until dragged (#73) ([PR #73](https://github.com/vaportown/vaportown/pull/73))
- `2026-12-05T09:41:55-04:00` **vaportown** [`56dd7d3`](https://github.com/vaportown/vaportown/commit/56dd7d335d6692ca803588a418af5073f9c2e236) — Explain the five-layer verification stack and CI ratchets on /buildlog (#74) ([PR #74](https://github.com/vaportown/vaportown/pull/74))
- `2026-12-05T09:43:54-04:00` **vapor** [`231b2d1`](https://github.com/vaportown/vapor/commit/231b2d1cbaeb17720d535b6c87e836bc362c2122) — chore: relicense Vapor under FSL-1.1-MIT and bump to 0.3.0 (#44) ([PR #44](https://github.com/vaportown/vapor/pull/44))
- `2026-12-05T09:44:13-04:00` **vapor-browser** [`ec3544e`](https://github.com/vaportown/vapor-browser/commit/ec3544e723ad0f92aa92c5b38a25c6f2c0118ce9) — chore: relicense under FSL-1.1-MIT and bump to 0.4.0 (#26) ([PR #26](https://github.com/vaportown/vapor-browser/pull/26))
- `2026-12-05T09:46:11-04:00` **vaportown** [`0b54013`](https://github.com/vaportown/vaportown/commit/0b54013b03ec3aa64e1270e7378816d7e3a4ba7d) — Center icons and status banners vertically and enforce ra off-center checks (#75) ([PR #75](https://github.com/vaportown/vaportown/pull/75))
- `2026-12-05T09:49:09-04:00` **vaportown** [`33d5254`](https://github.com/vaportown/vaportown/commit/33d5254f74237a10c417f4b3121b04b2c34f548e) — docs: label Vapor as FSL-1.1-MIT across vapor.town (#76) ([PR #76](https://github.com/vaportown/vaportown/pull/76))
- `2026-12-05T09:56:42-04:00` **vaportown** [`493bc25`](https://github.com/vaportown/vaportown/commit/493bc25a11f85430741a6e61823bd3176907f1bf) — Avoid SwiftShader rAF/WebGL stall during route vertical alignment checks (#77) ([PR #77](https://github.com/vaportown/vaportown/pull/77))
- `2026-12-05T10:00:22-04:00` **vaportown** [`8c414b2`](https://github.com/vaportown/vaportown/commit/8c414b2eb9bfa35ebb0386b1e6db97355c2615b4) — feat(mockups): add 24h diurnal seascape, seabirds, underlit keyboard, and coupled tides/wind (#78) ([PR #78](https://github.com/vaportown/vaportown/pull/78))
- `2026-12-05T10:04:12-04:00` **vapor-mac** [`e431165`](https://github.com/vaportown/vapor-mac/commit/e431165a6509661da37044d323daf183fd487309) — chore: relicense under FSL-1.1-MIT and bump to 0.8.0 (#28) ([PR #28](https://github.com/vaportown/vapor-mac/pull/28))
- `2026-12-05T10:13:42-04:00` **vapor-music** [`ca972e8`](https://github.com/vaportown/vapor-music/commit/ca972e8f82e27db56145e64330a6a2bbc3420ed6) — Vapor Music 1.3.0: jazz-pop writing, sequenced synths and an electronic kit (#4) ([PR #4](https://github.com/vaportown/vapor-music/pull/4))
- `2026-12-05T10:25:15-04:00` **vaportown** [`48e025a`](https://github.com/vaportown/vaportown/commit/48e025a08a733ceab312b2540c69810e9958386d) — Play edition 18: city-pop and sequenced synth arrangements in Vapor Music (#79) ([PR #79](https://github.com/vaportown/vaportown/pull/79))
- `2026-12-05T10:42:45-04:00` **vapor-browser** [`7ddd835`](https://github.com/vaportown/vapor-browser/commit/7ddd8356538987e8006cb3c0cbc394633bf7e20d) — Keep handoff pages open when returning to agent (#25) ([PR #25](https://github.com/vaportown/vapor-browser/pull/25))
- `2026-12-05T11:03:49-04:00` **vapor-browser** [`9eeb00a`](https://github.com/vaportown/vapor-browser/commit/9eeb00af06096d51c8b9903c76559a3bb8193258) — fix(daemon): list profiles on a fresh daemon without crashing (#28) ([PR #28](https://github.com/vaportown/vapor-browser/pull/28))
- `2026-12-05T11:20:19-04:00` **vapor-browser** [`c1b8bbd`](https://github.com/vaportown/vapor-browser/commit/c1b8bbd9f705b4da4fd875ffdcac83bc77fcad62) — Refuse web-page and rebound-host requests to the daemon; require a token beyond this Mac (#27) ([PR #27](https://github.com/vaportown/vapor-browser/pull/27))

## 12. Ship the iOS companion, raw wrapped sessions, and real product views

**Strategy:** Operators away from their desk needed host-scoped phone control and reliable attention signals when a terminal session blocked on human input.

_Window: 2026-12-05T11:28:58-04:00 → 2026-12-05T13:30:55-04:00 · 15 commits across vapor-mac, vapor, vaportown, vapor-diagrams, vapor-browser, vapor-plugin-claude-reset_

Vapor gained an iOS companion and host-aware task dispatch, while the CLI wrapped raw PTY sessions with launch auto-approval, auto-continue, and needs-you detection. Pine Island grew into a real-time astronomical and marine habitat, diagram tests began failing on any clipped label, and every repository README replaced abstract descriptions with real product screenshots.

### Key Inflection Points

- **Host-scoped cloud control & iOS companion** ([vapor-mac#20](https://github.com/vaportown/vapor-mac/pull/20)): Pairs an iOS client with remote hosts through Cloud Relay for mobile pool monitoring and task dispatch.
- **Raw PTY wrapping, auto-continue & needs-you** ([vapor#45](https://github.com/vaportown/vapor/pull/45)): Ships Vapor 0.4.0 with raw terminal passthrough, launch auto-approval, quota auto-continue, and needs-you state detection.
- **Compact Home, Needs you badge & attachment composer** ([vapor-mac#29](https://github.com/vaportown/vapor-mac/pull/29)): Adds Vapor.app 0.9.0 compact Home layout, attention badges, growing prompt input with file attachments, and searchable project picker.
- **Living Pine Island habitat & real product showcase** ([vaportown#81](https://github.com/vaportown/vaportown/pull/81)): Expands the coastal scene with real star catalogs, cloth-sail boats, sea life, and real native app screenshots across vapor.town and READMEs.

### Commits

- `2026-12-05T11:28:58-04:00` **vapor-mac** [`d66f109`](https://github.com/vaportown/vapor-mac/commit/d66f109bbb51d9675458d56a196ad71ace5d4330) — Add host-scoped cloud control and the iOS companion (#20) ([PR #20](https://github.com/vaportown/vapor-mac/pull/20))
- `2026-12-05T11:41:59-04:00` **vapor** [`3dd531f`](https://github.com/vaportown/vapor/commit/3dd531fdafe293595d3e50f31654244ec88689eb) — Reliable wrapped sessions: raw terminal, launch auto-approval, auto-continue, needs-you (0.4.0) (#45) ([PR #45](https://github.com/vaportown/vapor/pull/45))
- `2026-12-05T11:51:19-04:00` **vapor-mac** [`05a2c22`](https://github.com/vaportown/vapor-mac/commit/05a2c22f5c7c11c61de4721fd8f351129125f28d) — fix(release): authenticate browser admission API reads when a token is set (#31) ([PR #31](https://github.com/vaportown/vapor-mac/pull/31))
- `2026-12-05T12:02:48-04:00` **vapor-mac** [`4e957e5`](https://github.com/vaportown/vapor-mac/commit/4e957e5ff66e46b941f9f54bab1d66245fb3e024) — Compact Home, Needs you badge, growing prompt with attachments, searchable project picker (0.9.0) (#29) ([PR #29](https://github.com/vaportown/vapor-mac/pull/29))
- `2026-12-05T12:26:43-04:00` **vaportown** [`d667be5`](https://github.com/vaportown/vaportown/commit/d667be5fa1eb00fda0c403fa3ca99839c34325ff) — Make the seascape a living habitat: real-time clock, real stars, weather, sailboat, islander, sea life (#81) ([PR #81](https://github.com/vaportown/vaportown/pull/81))
- `2026-12-05T12:27:54-04:00` **vapor-diagrams** [`c02c2f7`](https://github.com/vaportown/vapor-diagrams/commit/c02c2f7e5b1c98a4f0a7aff3ad8c52f36d9e013d) — Fit every diagram label and fail the tests when one is cut off (#11) ([PR #11](https://github.com/vaportown/vapor-diagrams/pull/11))
- `2026-12-05T12:29:06-04:00` **vapor-mac** [`a2bee3d`](https://github.com/vaportown/vapor-mac/commit/a2bee3d11169a89ce08e0787beb5e5c0e1de7e01) — Bundle Vapor Browser 0.4.3 (0.9.1) (#32) ([PR #32](https://github.com/vaportown/vapor-mac/pull/32))
- `2026-12-05T12:34:01-04:00` **vapor** [`dd0be61`](https://github.com/vaportown/vapor/commit/dd0be618abb441991882ec226a281a19fb63fc70) — Describe the product in the README and show it (#46) ([PR #46](https://github.com/vaportown/vapor/pull/46))
- `2026-12-05T12:46:51-04:00` **vapor-browser** [`6d3c20b`](https://github.com/vaportown/vapor-browser/commit/6d3c20b3de849043ec9077db13c5285e4359691a) — Lead the README with the handoff screenshots and the Chrome comparison (#29) ([PR #29](https://github.com/vaportown/vapor-browser/pull/29))
- `2026-12-05T12:46:58-04:00` **vapor-plugin-claude-reset** [`e9797fe`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/e9797fec993f031d48ab520e9bdfed4a3be7d791) — Say what the helper does in plain words (#17) ([PR #17](https://github.com/vaportown/vapor-plugin-claude-reset/pull/17))
- `2026-12-05T12:48:40-04:00` **vapor-mac** [`945117d`](https://github.com/vaportown/vapor-mac/commit/945117d4bfd81fe8b861b93a7cf9c37fee6cbff7) — Show the app in the README with screenshots from its own views (#30) ([PR #30](https://github.com/vaportown/vapor-mac/pull/30))
- `2026-12-05T12:53:29-04:00` **vaportown** [`6530591`](https://github.com/vaportown/vaportown/commit/65305916b2a47fcd2d8b46fb9368a55b9348f32a) — Describe Vapor as a menu bar app and CLI, and show the real product (#80) ([PR #80](https://github.com/vaportown/vaportown/pull/80))
- `2026-12-05T12:54:26-04:00` **vapor-mac** [`2f33a0b`](https://github.com/vaportown/vapor-mac/commit/2f33a0b4d1b7fb09075d7112619aa50bb26c9b21) — fix: the menu bar panel stays open after the click that opens it (#33) ([PR #33](https://github.com/vaportown/vapor-mac/pull/33))
- `2026-12-05T13:05:00-04:00` **vapor-plugin-claude-reset** [`29210a1`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/29210a1ba74bc30fb92d675bee2ca6dec3d198e6) — Pass the release version input through env (#18) ([PR #18](https://github.com/vaportown/vapor-plugin-claude-reset/pull/18))
- `2026-12-05T13:30:55-04:00` **vapor-mac** [`a5637c7`](https://github.com/vaportown/vapor-mac/commit/a5637c7e3e8ef0f276b19aee8dfaf5a6b5141999) — 0.9.3: host-aware tasks, safer cloud sign-in, review fixes (#34) ([PR #34](https://github.com/vaportown/vapor-mac/pull/34))

## 13. Open a main session window, text scores, and the vaportown home

**Strategy:** Moving from menu-bar glances to full session management, plain-text URL scores, and a dedicated GitHub organization consolidated the eight-repository suite.

_Window: 2026-12-05T18:55:28-04:00 → 2026-12-05T21:03:55-04:00 · 27 commits across vapor-mac, vaportown, vapor-forum, vapor-music, vapor, vapor-browser, vapor-diagrams, vapor-plugin-claude-reset_

Vapor 0.5.0 grouped Rex sessions in fours with names that track the work, paired with a full macOS session window in Vapor.app 0.10.0 for reading, finding, renaming, and opening sessions. Vapor Music 2.0 put whole editable scores into plain URL paths, Pine Island gained a deterministic simulated village and visitor-local weather, Vapor Forum opened its architecture preview, and all eight repositories moved under github.com/vaportown.

### Key Inflection Points

- **Rex groups of four & work-tracking session names** ([vapor#47](https://github.com/vaportown/vapor/pull/47)): Ships Vapor 0.5.0 with four-session Rex groups, automatic work-following session titles, and forkable lifecycle plugins.
- **Main macOS session window in Vapor.app 0.10.0** ([vapor-mac#35](https://github.com/vaportown/vapor-mac/pull/35)): Adds a dedicated macOS window to browse, search, rename, and jump directly into active Rex sessions.
- **Vapor Music 2.0 plain-text URL scores** ([vapor-music#5](https://github.com/vaportown/vapor-music/pull/5)): Encodes complete readable, editable musical scores directly in the URL path with on-roll effect lanes and an agent skill.
- **Simulated Pine Island village, local weather & /forum** ([vaportown#82](https://github.com/vaportown/vaportown/pull/82)): Builds a discrete-event island village with visitor-local MET Norway weather alongside /harness, /studio, /forum, and the vaportown org migration.

### Commits

- `2026-12-05T18:55:28-04:00` **vapor-mac** [`5e6f5ba`](https://github.com/vaportown/vapor-mac/commit/5e6f5baeceaa2969e23d02e632000aadfdc083c8) — docs: point vapor.town Mac app links to /app (#36) ([PR #36](https://github.com/vaportown/vapor-mac/pull/36))
- `2026-12-05T18:57:52-04:00` **vaportown** [`7823ad7`](https://github.com/vaportown/vaportown/commit/7823ad74d2181b526074a8eff3fb010185d22444) — Rename /dispatch to /app and redirect legacy URLs (#84) ([PR #84](https://github.com/vaportown/vaportown/pull/84))
- `2026-12-05T19:25:41-04:00` **vaportown** [`cd091aa`](https://github.com/vaportown/vaportown/commit/cd091aa252dc0e962e6bb59a935102b534e03989) — Vapor Town: a simulated village on Pine Island (#82) ([PR #82](https://github.com/vaportown/vaportown/pull/82))
- `2026-12-05T19:27:57-04:00` **vapor-forum** [`73965bf`](https://github.com/vaportown/vapor-forum/commit/73965bf9362ec4136a63a9d05d4368560b3c6b17) — Initialize repository with FSL-1.1-MIT license
- `2026-12-05T19:30:16-04:00` **vapor-forum** [`8274df0`](https://github.com/vaportown/vapor-forum/commit/8274df03bbc0f4c1f881adcef6ba8fd5c02ca1f5) — Add Vapor Forum README, architecture wiki, and verification CI (#1) ([PR #1](https://github.com/vaportown/vapor-forum/pull/1))
- `2026-12-05T19:30:43-04:00` **vapor-music** [`8770c27`](https://github.com/vaportown/vapor-music/commit/8770c27ffe839cf7727c249ad90b8c9d0572a4ec) — Vapor Music 2.0.0: scores as plain text in a URL (#5) ([PR #5](https://github.com/vaportown/vapor-music/pull/5))
- `2026-12-05T19:35:29-04:00` **vapor** [`d9a5a1d`](https://github.com/vaportown/vapor/commit/d9a5a1df743dff5326ef6fb313628d499555ce1e) — Rex groups of four, session names that follow the work, forkable plugins (0.5.0) (#47) ([PR #47](https://github.com/vaportown/vapor/pull/47))
- `2026-12-05T19:43:38-04:00` **vapor-browser** [`5fe58c8`](https://github.com/vaportown/vapor-browser/commit/5fe58c893764ebe10b01c908344809672d602208) — Harden the daemon: page navigation, quit, updates, reaping, tab cleanup, screenshots, HTTP, release (0.4.4) (#30) ([PR #30](https://github.com/vaportown/vapor-browser/pull/30))
- `2026-12-05T19:44:55-04:00` **vaportown** [`98dd964`](https://github.com/vaportown/vaportown/commit/98dd964660f407d554f61bb387ad57fe9539f051) — Give the island the visitor's own sky and weather (#83) ([PR #83](https://github.com/vaportown/vaportown/pull/83))
- `2026-12-05T19:46:24-04:00` **vaportown** [`a25b5d3`](https://github.com/vaportown/vaportown/commit/a25b5d328bff2f440f9eb7ef7fd06a1553f8f035) — Vapor Music 2.0: open text scores, on-roll effects, docs and agent skill (#85) ([PR #85](https://github.com/vaportown/vaportown/pull/85))
- `2026-12-05T19:51:23-04:00` **vaportown** [`fba947e`](https://github.com/vaportown/vaportown/commit/fba947e2da0beb0822e89c07eb08f07d7ce74b02) — Add /harness, /studio, /forum and Mac + iOS app showcase (#86) ([PR #86](https://github.com/vaportown/vaportown/pull/86))
- `2026-12-05T19:54:27-04:00` **vapor** [`c5f2c86`](https://github.com/vaportown/vapor/commit/c5f2c8626751d18f491f67325a84f429d602bad8) — chore: update GitHub org references from hraness to vaportown (#48) ([PR #48](https://github.com/vaportown/vapor/pull/48))
- `2026-12-05T19:55:00-04:00` **vapor-forum** [`25914a3`](https://github.com/vaportown/vapor-forum/commit/25914a3d47b5b353a8e1d57ece2c287a6b2e0fde) — chore: update GitHub org references from hraness to vaportown (#2) ([PR #2](https://github.com/vaportown/vapor-forum/pull/2))
- `2026-12-05T19:55:11-04:00` **vapor-diagrams** [`1415729`](https://github.com/vaportown/vapor-diagrams/commit/141572999f91c5e7465719e44bdfacc6d6c91a79) — chore: update GitHub org references from hraness to vaportown (#12) ([PR #12](https://github.com/vaportown/vapor-diagrams/pull/12))
- `2026-12-05T19:55:24-04:00` **vapor-plugin-claude-reset** [`79c4b39`](https://github.com/vaportown/vapor-plugin-claude-reset/commit/79c4b399f1b1b0166d267d50e6ad2901a9b7b144) — chore: update GitHub org references from hraness to vaportown (#19) ([PR #19](https://github.com/vaportown/vapor-plugin-claude-reset/pull/19))
- `2026-12-05T20:04:51-04:00` **vaportown** [`2bc92cb`](https://github.com/vaportown/vaportown/commit/2bc92cbc86138683c8f66062a6237d6896524c01) — Use redirect: manual in /api/weather for Cloudflare workerd compatibility (#88) ([PR #88](https://github.com/vaportown/vaportown/pull/88))
- `2026-12-05T20:05:25-04:00` **vapor-music** [`d38d563`](https://github.com/vaportown/vapor-music/commit/d38d563ef829d9f3813e15ce4dc2285af513eaaf) — chore: update GitHub org references from hraness to vaportown (#6) ([PR #6](https://github.com/vaportown/vapor-music/pull/6))
- `2026-12-05T20:05:39-04:00` **vaportown** [`8b8a864`](https://github.com/vaportown/vaportown/commit/8b8a8640fc789d2b9755912d0c628d6625447d91) — fix(music): resolve CodeQL alerts in docs.mjs and point to vaportown/vapor-music (#89) ([PR #89](https://github.com/vaportown/vaportown/pull/89))
- `2026-12-05T20:07:13-04:00` **vapor-mac** [`f9a0828`](https://github.com/vaportown/vapor-mac/commit/f9a08281ea24d5b878cd000d3e59460453522d21) — A main window for sessions: read, find, rename and open in Rex (0.10.0) (#35) ([PR #35](https://github.com/vaportown/vapor-mac/pull/35))
- `2026-12-05T20:16:19-04:00` **vaportown** [`1e29e57`](https://github.com/vaportown/vaportown/commit/1e29e573537c0a1bb6ccf55ffbf6e2efdfd53981) — Rename /lab to /studio with brand icon library and portfolio icons (#90) ([PR #90](https://github.com/vaportown/vaportown/pull/90))
- `2026-12-05T20:17:49-04:00` **vapor-browser** [`a31ed70`](https://github.com/vaportown/vapor-browser/commit/a31ed7068565126313607b74f75adc547fcfb44f) — chore: update GitHub org references from hraness to vaportown (#31) ([PR #31](https://github.com/vaportown/vapor-browser/pull/31))
- `2026-12-05T20:20:24-04:00` **vapor-music** [`a032d1a`](https://github.com/vaportown/vapor-music/commit/a032d1ad3657dde39ec086281ce9eb30eb965f79) — ci: add npm Trusted Publishing release workflow and update org URLs (#7) ([PR #7](https://github.com/vaportown/vapor-music/pull/7))
- `2026-12-05T20:23:56-04:00` **vaportown** [`1c89bfb`](https://github.com/vaportown/vaportown/commit/1c89bfbe2612f547223ab3b32edebfe8f23299d9) — Update Vapor for Mac product screenshots for 0.10.0 (#91) ([PR #91](https://github.com/vaportown/vaportown/pull/91))
- `2026-12-05T20:24:23-04:00` **vaportown** [`7248206`](https://github.com/vaportown/vaportown/commit/7248206f7a25554696ead73479e64e6159b967b4) — chore: update GitHub org references from hraness to vaportown (#87) ([PR #87](https://github.com/vaportown/vaportown/pull/87))
- `2026-12-05T20:39:13-04:00` **vapor-mac** [`0d60e70`](https://github.com/vaportown/vapor-mac/commit/0d60e7015d4c533821229ef256548da566e8aa9e) — chore: update GitHub org references from hraness to vaportown (#37) ([PR #37](https://github.com/vaportown/vapor-mac/pull/37))
- `2026-12-05T21:01:10-04:00` **vaportown** [`147794b`](https://github.com/vaportown/vaportown/commit/147794b047bc62daec912b0a83dab49a13098b28) — feat(seascape): always-on orbit, extended viewport, mobile zoom-out, world zoom & Vapor menubar loop (#92) ([PR #92](https://github.com/vaportown/vaportown/pull/92))
- `2026-12-05T21:03:55-04:00` **vapor-browser** [`6e2d541`](https://github.com/vaportown/vapor-browser/commit/6e2d54188f3c24a1220d1e0737eb7ed6db4764af) — feat: surface WebAuthn WKWebView notice + Open in Browser fallback and add setup-agents (0.4.5) (#33) ([PR #33](https://github.com/vaportown/vapor-browser/pull/33))

## Repositories

- [**vaportown/vapor**](https://github.com/vaportown/vapor) — Self-organizing Rex task dispatcher, in-place PTY subscription router, and vapord pool daemon (Rust) (44 commits, +69831/-3464)
- [**vaportown/vaportown**](https://github.com/vaportown/vaportown) — vapor.town website, documentation, accessible UI primitives, and 2D/WebGL mockup studio (83 commits, +161817/-40368)
- [**vaportown/vapor-plugin-claude-reset**](https://github.com/vaportown/vapor-plugin-claude-reset) — Isolated macOS WebKit lifecycle plugin for redeeming earned Claude quota resets (Swift) (19 commits, +4592/-802)
- [**vaportown/vapor-browser**](https://github.com/vaportown/vapor-browser) — Standalone macOS WKWebView browser daemon, CLI, and MCP server for coding agents (Swift) (31 commits, +18196/-2277)
- [**vaportown/vapor-diagrams**](https://github.com/vaportown/vapor-diagrams) — Zero-dependency TypeScript inline SVG diagram engine with OpenMono Nerd glyphs (11 commits, +3605/-430)
- [**vaportown/vapor-mac**](https://github.com/vaportown/vapor-mac) — Native macOS 14+ menu bar and session window companion (Vapor.app) with live pool/task reducers and Sparkle 2 updates (Swift) (34 commits, +38432/-6640)
- [**vaportown/vapor-music**](https://github.com/vaportown/vapor-music) — Zero-dependency ESM generative score, URL-text notation, and Web Audio synthesis engine (8 commits, +25944/-460)
- [**vaportown/vapor-forum**](https://github.com/vaportown/vapor-forum) — Local SQLite and Cloudflare D1 coordination forum for coding agents and humans (3 commits, +738/-7)

## Delivery & Prompt Metrics

- **Prompt to merged PR, median**: 10.38 min (middle 50% 5.66 min–16.73 min; p90 33.43 min)
- **Attribution coverage**: 152/218 verified merged PRs linked to one human turn; 7 ambiguous; 59 unlinked
- **Lines changed per linked prompt, median**: 1,480 across 87 linked prompts; additions plus deletions, summed once per prompt
- **Prompt length**: 71.5 words on average; 41.5 median; 214 human prompts across 35 scoped parent sessions
- **Observed session span, average**: 241.85 min; includes idle gaps and CI waits
- **Observed turn span, median**: 8.35 min across 213 observed turns

Delivery times use GitHub mergedAt and an exact indexed merge commit, with a delivery report in the same observed human turn. Ambiguous or historical mentions are excluded. Session and turn spans are elapsed observations, including waits. Diff volume includes generated and vendored text. Percentiles use linear interpolation.

### The delivery clock

| Recorded interval | Sample | Median | 90th percentile |
| :--- | ---: | ---: | ---: |
| Request → PR opened | 141 PRs | 8.12 min | 26.37 min |
| PR opened → merged | 141 PRs | 0.73 min | 6.42 min |
| Merge → first assistant report | 141 PRs | 1.55 min | 9.65 min |
| Request → first assistant report | 141 PRs | 13.3 min | 37.36 min |
| Last linked report → next captured request | 71 turns | 5.5 min | 18.38 min |
| Request → next captured request after feedback | 71 turns | 19.18 min | 55.02 min |

Across 141 PRs opened during their linked turns, the longest interval was before opening for 115, open to merge for 9, and merge to report for 17. The remaining counts are 0 tied, 11 already open and 0 incomplete.

Of 87 linked turns, 71 had a subsequent captured request in the same conversation after all linked PRs were reported. 16 had no later captured request, 0 had overlapping feedback, and 0 lacked a complete trace. This measures the observed feedback cadence. Reasoning, active editing, review and waiting can share an interval.

### Captured Sources

| Source | Human prompts | Sessions | Capture state |
| :--- | ---: | ---: | :--- |
| Antigravity | 162 | 21 | Captured |
| Codex | 43 | 8 | Captured |
| Claude | 9 | 6 | Captured |

Empty sources have no estimated delivery or change-size measurements. Source populations differ in task mix and capture coverage. Native user-event mirrors, forked histories, system input, and tool results are excluded from human prompt counts.

### Reported Agent Token Usage

| Source | Input (including cache) | Cached input subset | Reported output | Measured prompts | Parent sessions |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Antigravity | 955,431,652 | 918,887,544 | 3,289,185 | 162 | 21 |
| Codex | 605,451,036 | 598,771,840 | 1,809,523 | 39 | 7 |
| Claude | 541,140,348 | 533,144,339 | 2,922,752 | 9 | 6 |

Parent counts follow measured human turns. Identified Codex responses can arrive after the parent’s last visible action. Input includes repeated cache reads. Codex output includes reasoning.

#### Linked task workers

| Source | Input (including cache) | Cached input subset | Reported output | Measured / discovered workers |
| :--- | ---: | ---: | ---: | ---: |
| Antigravity | 243,170,497 | 223,609,844 | 4,109,805 | 167 / 167 |
| Codex | 643,206,571 | 630,706,560 | 1,828,190 | 32 / 32 |
| Claude | 383,687,876 | 370,318,915 | 2,799,621 | 47 / 47 |

Worker usage follows Antigravity launch receipts, Codex response IDs, and Claude sidechain transcripts rooted in a measured parent turn. A worker can finish after its parent replies. The cutoff is the last observation in the capture. Independent projects, approval reviewers and system compaction fall outside the measurement.

### Fuel for captured work

Trail matched 214 of 214 reviewed turns. The matched receipts contain 10945 model usage records and 9642 have a reference price. One fuel equals one cent of standard API token usage. Price basis: `models.dev/2026-12-06/standard-text-v1`.

| Work | Matched turns | Priced / observed records | Reference fuel | Timed tool calls |
| :--- | ---: | ---: | ---: | ---: |
| All captured work | 214 | 9642 / 10945 | 87,752.9 | 5065 / 11722 |
| Wave 01 · Start with a session that survives a swap | 2 | 36 / 36 | 218.21 | 0 / 55 |
| Wave 02 · Give the browser its own home | 9 | 204 / 204 | 1,444.45 | 0 / 353 |
| Wave 03 · Make the native tools installable | 13 | 261 / 261 | 1,899 | 0 / 368 |
| Wave 04 · Put task dispatch on the Mac | 9 | 181 / 181 | 936.13 | 0 / 235 |
| Wave 05 · Lower the ceilings | 6 | 176 / 176 | 1,210.24 | 0 / 270 |
| Wave 06 · Make failures reproducible | 4 | 123 / 123 | 762.86 | 0 / 241 |
| Wave 07 · Keep the palette, cut the dependency | 6 | 160 / 160 | 1,048.46 | 0 / 241 |
| Wave 08 · Give each product a front door | 5 | 97 / 97 | 1,229.56 | 0 / 142 |
| Wave 09 · Check the measuring tools | 1 | 176 / 227 | 531.46 | 84 / 84 |
| Wave 10 · Pair hosts through Cloud Relay and strip stock Aqua chrome | 12 | 1361 / 1449 | 10,869.58 | 559 / 1130 |
| Wave 11 · Relicense under FSL-1.1-MIT and harden the local browser boundary | 5 | 394 / 394 | 3,512.08 | 0 / 586 |
| Wave 12 · Ship the iOS companion, raw wrapped sessions, and real product views | 4 | 1460 / 1460 | 19,942.47 | 1589 / 1589 |
| Wave 13 · Open a main session window, text scores, and the vaportown home | 10 | 811 / 811 | 7,993.34 | 0 / 1347 |
| Other captured work | 128 | 4202 / 5366 | 36,155.06 | 2833 / 5081 |

Each turn enters one wave when its verified deliveries belong to that wave. Other measured turns appear in Other captured work. Tool time sums paired parent tool calls and can overlap. Unpriced usage remains outside the fuel sum.

### Reading the Capture

The median linked return reaches a merged PR in 10.38 min. The middle half spans 5.66 min to 16.73 min, and the 90th percentile reaches 33.43 min. The distribution preserves those differences alongside its sample size.

The visual edition keeps the whole capture in view while a smaller time window is explored. Its provider plots share their axes. A selected prompt connects its changed lines and word count to a scrubbable clock containing the recorded request, merge, report, and last observation. Generated text remains part of the diff and can account for much of an individual return.

A prompt may begin a project, redirect an existing conversation, or authorize the next step. The measured turn can include work begun earlier. Open the linked PRs to understand that context. Raw conversations stay local; only timing, counts, and public delivery evidence enter the static capture.

### CI timing on selected budget changes

Each row follows the final-head pull request workflow on a change to a recorded CI ceiling. Jobs can overlap. The elapsed column spans workflow creation to the last executed job’s finish.

| Pull request | Executed / skipped jobs | Elapsed | Last finisher relative to merge |
| :--- | ---: | ---: | :--- |
| [vaportown #40](https://github.com/vaportown/vaportown/pull/40) | 10 / 0 | [28 s](https://github.com/vaportown/vaportown/actions/runs/47438293082/attempts/1) | 4 s before merge |
| [vaportown #43](https://github.com/vaportown/vaportown/pull/43) | 10 / 0 | [31 s](https://github.com/vaportown/vaportown/actions/runs/47443443692/attempts/1) | 4 s before merge |
| [vaportown #45](https://github.com/vaportown/vaportown/pull/45) | 10 / 0 | [40 s](https://github.com/vaportown/vaportown/actions/runs/47447096335/attempts/1) | 4 s before merge |
| [vapor-browser #20](https://github.com/vaportown/vapor-browser/pull/20) | 1 / 2 | [7 s](https://github.com/vaportown/vapor-browser/actions/runs/47450894611/attempts/1) | 75 s before merge |
| [vapor-mac #12](https://github.com/vaportown/vapor-mac/pull/12) | 3 / 0 | [57 s](https://github.com/vaportown/vapor-mac/actions/runs/47442328109/attempts/1) | 41 s after merge |
