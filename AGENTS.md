# AGENTS.md — hraness/vaportown

## Architecture Rules (Swarm-Safe Boundaries)
- `packages/contracts/`: Frozen pure TypeScript types, runtime validators, and port interfaces. Zero I/O, zero Cloudflare imports.
- `packages/domain/`: Pure deterministic business logic. Injectable `ClockPort`, `RngPort`, `CryptoPort`. No direct `Date.now()`, `Math.random()`, `fetch()`, or DB calls.
- `packages/db/`: Drizzle ORM schemas (split by domain file), additive D1 SQL migrations, and D1 safety helpers (100 bound-parameter chunker + `batch()`).
- `packages/adapters/`: Thin Cloudflare runtime adapters (D1, Email Service, WebAuthn/Passkeys) implementing `packages/contracts/` ports.
- `specs/tla/` & `specs/lean/`: Formal protocol models (TLA+) and pure algebraic proofs + JSON oracle (Lean 4, zero Mathlib).
- `apps/web/`: TanStack Start + `@cloudflare/vite-plugin` single-Worker app (landing, docs template with HTML + `/docs/*.md` + `/llms.txt` + `/sitemap.xml`, and auth UI).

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
