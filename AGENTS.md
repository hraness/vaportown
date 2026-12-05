# AGENTS.md — hraness/vaportown

## Architecture Rules (Swarm-Safe Boundaries)
- `packages/contracts/`: Frozen pure TypeScript types, runtime validators, and port interfaces. Zero I/O, zero Cloudflare imports.
- `packages/domain/`: Pure deterministic business logic. Injectable `ClockPort`, `RngPort`, `CryptoPort`. No direct `Date.now()`, `Math.random()`, `fetch()`, or DB calls.
- `packages/db/`: Drizzle ORM schemas (split by domain file), additive D1 SQL migrations, and D1 safety helpers (100 bound-parameter chunker + `batch()`).
- `packages/adapters/`: Thin Cloudflare runtime adapters (D1, Email Service, WebAuthn/Passkeys) implementing `packages/contracts/` ports.
- `specs/tla/` & `specs/lean/`: Formal protocol models (TLA+) and pure algebraic proofs + JSON oracle (Lean 4, zero Mathlib).
- `apps/web/`: React 19 + TanStack Router + Vite + `@cloudflare/vite-plugin` single-Worker app (landing, docs template with HTML + `/docs/*.md` + `/llms.txt` + `/sitemap.xml`, and auth UI).

## Verification Policy (The 5% Rule & No Disconnected Specs)
Keep verification high-signal and fast (<60s parallel CI wall-clock). Never add formal-methods ceremony to CRUD, UI styling, copy, or glue code.

1. **Always (100% of code):** Strict TypeScript (`tsc -b`), pure `packages/domain/` behind `packages/contracts/` ports (injectable `Clock`, `Rng`, `Crypto`, storage, email).
2. **Default for pure logic & boundaries (`tests/pbt/`):** Every pure reducer, parser, serializer, validator, and DB boundary helper (e.g., `chunkRowsForD1`, `renderSitemapXml`, `stepAuthMachine`) gets `fast-check` property-based tests.
3. **Default for async / stateful workflows (`tests/dst/`):** Every multi-step or concurrent flow (auth races, retries, webhooks, Workflows, Durable Objects, future billing) gets a seeded fault-injection scenario in `tests/dst/` with invariant checks on every tick and 1-seed deterministic replay (`DST_SEED=<n>`).
4. **Required for runtime boundaries (`tests/integration/` + `ra`):** Every SQL migration, atomic D1 query, and Worker HTTP endpoint gets a real SQLite/Worker integration test; key user flows get `ra` journeys (happy path + recovery path).
5. **Opt-in only for the critical ~5% (`specs/tla/`, `specs/lean/`):**
   - **Protocol model checking (prefer Quint for new protocols; TLA+ for existing bounded specs):** Use only before implementing new multi-actor / distributed protocols (e.g., future Stripe checkout + webhook + portal + reconciliation Workflow, or sync protocols). Keep models finite and <15s in CI.
   - **Lean 4 (pure, zero Mathlib):** Use only for tiny, stable algebraic/monetary/security kernels (auth kernel, future billing/entitlement kernel). **Ban disconnected specs:** every Lean 4 model *must* expose a CLI oracle tested differentially against the TypeScript implementation in `tests/pbt/`.
   - **Rust refinement/model tools (Flux / Kani):** Only if a Rust/WASM engine crate is ever introduced.
6. **CI wall-clock budget:** Parallel GitHub Actions Linux CI must stay under 60s. Never add Mathlib or unbounded model checks.

## Public Repo Hygiene
- Never commit live Cloudflare D1/R2/Account IDs, API tokens, or session secrets.
- `apps/web/wrangler.jsonc` must remain dev-safe; production IDs are injected at deploy time via `scripts/deploy.mjs` from GitHub Environment variables.
- All GitHub Actions must pin third-party actions to full 40-char SHAs with `persist-credentials: false`.

## Verification Commands
- `npm run typecheck` — strict TypeScript project references
- `npm run test:unit` — pure domain & helper unit tests
- `npm run test:pbt` — `fast-check` property-based tests & Lean-vs-TS differential oracle
- `npm run test:dst` — seeded deterministic simulation tests (`DST_SEED=<n> npm run test:dst` to replay)
- `npm run test:integration` — Miniflare / `workerd` integration tests
- `npm run spec:lean` — Lean 4 proofs (`lake build`)
- `npm run spec:tla` — TLA+ TLC model checker
- `npm run verify:public` — public-repo hygiene & secret/ID leak check
- `npm run buildlog:sync` / `buildlog:build` / `buildlog:check` — incremental multi-repo buildlog cache, compiler, and integrity check (see `buildlog/EDITORIAL.md` for the editorial process)

## Site design foundation

Every vapor.town HTML entry links `/styles/vapor-foundation.css`. This sheet owns the paper and charcoal palette, ink, rules, accent, radius, gutter and the four self-hosted OpenMono Nerd faces. Map component and theme colors to its tokens. Use semantic colors for data series and instrument voices where they carry meaning. Headings, prose, controls, code and charts inherit the font. End CSS `font` shorthands with `var(--font-mono)`. Set hierarchy with size, weight, spacing and line height.

Canvas and standalone SVG use `VAPOR_FONT_FAMILY` from `@vaportown/ui/typography`. Rebuild the music desk's GPU glyph atlas from the bundled regular and bold faces with `python3 scripts/build-music-type.py` (Pillow with WOFF2 support). `npm run test:unit` checks the foundation, documents and atlas provenance. Against a fresh build with `VAPOR_URL` set, run `npm run test:navigation -- --section=typography` under the browser lane for rendered type coverage.

## Iconography & Surface Contrast Contract

1. **Semantic icon discipline (`NerdGlyph`)**:
   - Reserve `NerdGlyph` strictly for **literal functional affordances** (`copy`, `check`, `search`, `external`, `close`, `chevronDown`, `chevronRight`, `keyboard`, `code`, `eye`, `arrowRight`) and **explicit semantic states** (`info`, `warn`, `error`, `pass`).
   - Never use metaphorical or mismatched glyphs (e.g., stock-chart `graph` on system diagrams) or internal library badges (`vapor-diagrams`) in user-facing UI chrome.
2. **Vapor-native brand accents**:
   - Use `<VaporIconMark />` (canonical Euler Spiral) for brand identity (header, favicon, READMEs).
   - Use `<VaporPlume />` (single central Fresnel Clothoid stroke) sparingly as a quiet editorial fleuron (section eyebrows, diagram headers).
   - Use `<VaporWatermark />` only on widely separated panels — **never on two adjacent panels**.
3. **Optical icon scale**:
   - Single-cell OpenMono Nerd glyphs fill ~68% of the em-square. Keep the global scale at `sm` (`18px`) for compact pills/buttons, `md` (`22px`) default inline, and `lg` (`26px`) for callouts and toasts.
4. **Surface-safe contrast tokens**:
   - Never hardcode light-ink RGBA values (`rgba(242, 242, 240, ...)`) in components that can render inside `.t-paper` or `.t-light` panels. Always inherit from semantic surface tokens (`var(--muted)`, `var(--rule)`, `var(--surface-sub)`).
   - Every section/heading `#id` must clear the sticky header via the global `[id] { scroll-margin-top: var(--anchor-offset); }` convention.

## Visual & User Journey Verification (`ra`)

- `ra.config.ts` defines the canonical visual states (`home`, `router`, `dispatch`, `docs-getting-started`, `docs-rex-dispatch`, `docs-rotation`, `auth`, `not-found`) across `desktop`, `phone`, `phone.dark`, and `narrow` viewports with a closed-world mock for `/api/*`.
- Replay locally against a fresh build: run `npm run build`, start `node scripts/serve-cloud-journeys.mjs` outside the browser lease, then run `ra check --url http://127.0.0.1:PORT` against its printed loopback address under the browser lease. Stop the server afterwards. `VAPOR_URL` can instead supply that external origin; the config never starts a server inside a browser lease. Against production use `ra check --url https://vapor.town`.
- When changing `@vaportown/ui` primitives, navigation, or layout chrome, run `ra check --url URL` against the external server and inspect any reported contrast, overflow, or focus findings before merging.
- Open overlays are canonical states too: `docs-menu`, `mobile-navigation`, `command-search`, and `keyboard-shortcuts`. Page-load screenshots do not verify hidden controls. Their `expect` checks measure composited computed text contrast, including nearly identical ink/background colors that painted-delta scanners can skip.
- Replay `navigate-vapor-town` for header changes. Build first; start `node scripts/serve-cloud-journeys.mjs` outside the browser lease and use its loopback address as `VAPOR_URL`. Then run `host-run --lane=browser --mode=shared --label=vapor-navigation -- env VAPOR_URL=http://127.0.0.1:PORT npm exec -- ra walk navigate-vapor-town`. Stop the server afterwards. The journey exercises desktop Docs base/hover/keyboard rows, final-guide scrolling (including a 420px-tall browser), Escape/outside dismissal, Search empty-result recovery, native Enter on Close/options, `?`, overlapping overlays, trapped/restored mobile focus, Download, unknown/retired route recovery, and Orbit drag/defaults/wheel scrolling. It checks visible overlay text contrast and geometry at 1440, 901, 390 and 320px, including real touch/coarse-pointer contexts, and writes scoped PNG checkpoints plus failure JSON/pictures. CI runs `npm run test:navigation` against its fresh build inside the existing `Static, unit & build` check, with the lockfile's provisioned Chromium (deterministic software WebGL on Linux) and graceful browser/server cleanup. After a failure, use `node scripts/navigation-journey.mjs --section=search` for a focused rerun (other sections: `docs`, `mobile`, `recovery`, `orbit`) before rerunning the complete journey.
- To prove the original native-button regression remains detectable, run the same browser command with `node scripts/navigation-journey.mjs --contrast-only --legacy-menu-buttons` instead of the walk. It deliberately restores the omitted browser button defaults on real Docs rows and must fail the contrast assertion. Without `--legacy-menu-buttons`, `--contrast-only` checks the real built styles. Neither mode accepts contrast findings.
- For the Linux software-renderer path, replay `node scripts/navigation-journey.mjs --section=orbit --software-webgl` with the same external `VAPOR_URL` and browser lease. Linux enables this backend by default; the flag reproduces it locally through the same pinned-browser policy. The runner closes the navigation context and browser after recovery, then uses separate fresh owned browsers for coarse and fine Orbit cases so queued GPU work cannot carry across them. CSS viewports remain 1440×1000. Navigation and native graphics use DPR 1; software Orbit uses DPR 0.5 to bound framebuffer work on the CPU renderer. The progressive preview stays visible while the stage exposes aria-busy through assembly; readiness clears only after a complete scene frame. Complete-scene readiness, Orbit captures and graphics actions use a bounded 45s software budget (15s for native graphics); navigation UI waits remain 10s. Software capture includes browser stability/readback waits, which can span several slow rendered frames. Canvas visibility, real drag/release, wheel scrolling, viewport defaults and resizing stay required. Receipts include readiness timing, CSS/framebuffer dimensions and browser identity; failures include bounded DOM diagnostics and console warnings.
- For 3D coastal seascape, diurnal astronomy, tide/wind turbulence, avian kinematics, or MacBook keyboard/display lighting changes, run `OUT_DIR=/tmp/seascape-bench npm run bench:seascape` against a fresh build (works standalone from `apps/web/dist/client` or with `VAPOR_URL` under `host-run --lane=browser --mode=shared`) and inspect all 7 diurnal phase PNGs plus `bench-report.json`, then replay `node scripts/navigation-journey.mjs --section=orbit` to verify WCAG AA contrast, sea-state/night transitions, automatic 24h cycle recovery, and Orbit drag/wheel controls.
- The lockfile pins `@hraness/ra` and Playwright. Run `npm exec -- ra map` first. For the product discovery flow (home → CLI → Mac app → browser → compare), build and serve the site on a loopback port, then run `host-run --lane=browser --label=vapor-routing-journey -- env VAPOR_URL=http://127.0.0.1:PORT npm exec -- ra walk discover-vapor-routing`. Keep the server outside the browser lease and stop it after checking. This walk covers the home hero and its app screenshot, keyboard example tabs, copying commands, TOML and plugin code, dispatch docs, unknown-route recovery, the browser handoff screenshot, the comparison page, and 320px phone layouts for every marketing page. Inspect the checkpoint PNGs in the walk output. Provision the pinned browser with `npx --no-install playwright-core install chromium`; the runner uses ra’s browser policy and prints the resolved executable and version.

Vapor Music has its own WebGL document at `/music`, signed score URLs and the local history importer at `/music/transfer`. The ordinary dev and build commands prepare its versioned assets from the installed `vapor-music` package. On a WebGL 2 headless runner, set `VAPOR_URL` to that server. Install the project’s pinned Playwright browsers with `npx --no-install playwright-core install chromium webkit`; select WebKit with `VAPOR_BROWSER=webkit`. A runner with a preinstalled module may set `VAPOR_PLAYWRIGHT`. Use the pinned `bunx --package https://github.com/hraness/ra/releases/download/v0.5.0/hraness-ra-0.5.0.tgz ra map` and the same command with `ra walk listen-to-vapor-music`. The walk uses a disposable profile, synthesizes real audio with output muted, and covers signed replay, resource release, and model recovery on a phone.

For the buildlog, use the pinned `ra map inspect-buildlog` and replay `ra walk inspect-buildlog` with `VAPOR_URL` set to a fresh loopback build under `host-run --lane=browser --mode=shared`. Inspect the desktop and 320px openings, foundations/ratchets, and hourly code-change checkpoints. The pinned Chromium journey compares the timeline marks with indexed commits, checks wave highlights and lane counts on a common clock, focuses the busiest rolling hour, and follows the selected wave to its instruction and receipts. On `#ratchet`, it steps through all five verification layers by keyboard and button controls, follows verified payoff receipts back to their chronicle waves without leaking historical claims into synthetic fixtures, and reconciles all six recorded CI ceiling and throughput-floor ratchets against their indexed commits and CI job clocks. The delivery-cycle checkpoint checks PR opening, merge, assistant report and the next captured request against their source timestamps. It exercises a PR already open at request time, missing feedback, keyboard case selection and measured CI jobs. For the work record, it selects clock hours by keyboard and touch, reconciles the four quarter-hours and commit receipts against the raw changes, and checks the rendered OpenMono Nerd typeface. It also reconciles parent and worker token traffic and exercises source filters, prompt returns and empty-search recovery. A browser-only fixture covers a change of local date, future Claude activity, unmeasured usage and a failed capture retry. See `buildlog/EDITORIAL.md` for measurement definitions.

## Cloud billing and device journeys

- `@hraness/ra` is pinned to the immutable v0.5.0 GitHub Release artifact (SHA-256 `f771f956c5480deb057341a1192eafc8adbe71078785abf4c6f93be6854fd97c`); Playwright is pinned to 1.65.1. Install its matching browser with `npx playwright-core install chromium` if absent. Installed Chrome is never a fallback.
- Read the goals with `npx --no-install ra map`. Build with `npm run build`, then start `node scripts/serve-cloud-journeys.mjs` outside any browser lane and retain its printed local URL.
- Replay with `VAPOR_JOURNEY_URL=http://127.0.0.1:PORT host-run --lane=browser --mode=shared --label=vaportown-billing-journey -- npx --no-install ra walk billing-signin`; also replay `billing-recovery` and `device-recovery`. The browser lane runs locally so it can reach the fixture server. Stop the server afterwards.
- Replays use the actual built React views with synthetic API responses, save every mapped checkpoint into `RA_WALK_DIR`, verify the resolved pinned Chromium executable/version, and gracefully close their owned contexts/browser. Inspect those images alongside the replay log before delivery.
- The canonical cloud JSON fixture is `tests/fixtures/cloud-contract-v1.json`, asserted against real HTTP handlers, SQLite, and typed Rust host messages by `tests/integration/cloud-contract.test.ts`; the Apple client consumes the same bytes. Update intentionally with `UPDATE_CLOUD_CONTRACT=1 node --import tsx --test tests/integration/cloud-contract.test.ts` and coordinate downstream copies.
- `npm run spec:relay` exhaustively checks the bounded account-DO billing queue and atomic pairing protocol. `DST_SEED=1701 npm run test:dst` replays pairing/revocation/push faults.
