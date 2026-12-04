<p align="center">
  <a href="https://vapor.town">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./apps/web/public/brand/vapor-mark-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="./apps/web/public/brand/vapor-mark-light.svg" />
      <img alt="Vapor" src="./apps/web/public/brand/vapor-mark-dark.svg" width="72" height="72" />
    </picture>
  </a>
</p>

<h1 align="center">vaportown (<code>vapor.town</code>)</h1>

Public source repository for [vapor.town](https://vapor.town) (`hraness/vaportown`) — the website, docs, and procedural brand/mockup studio for the **Vapor** ecosystem ([`vapor`](https://github.com/hraness/vapor) CLI & `vapord` Rex task dispatcher / subscription router, [`vapor-mac`](https://github.com/hraness/vapor-mac) menu bar companion, [`vapor-browser`](https://github.com/hraness/vapor-browser), and [`vapor-diagrams`](https://github.com/hraness/vapor-diagrams)). Built on TanStack Start and Cloudflare Workers + D1 with a multi-layer formal verification pyramid.

## Architecture

The repository is structured around strict, swarm-safe dependency boundaries:

```text
packages/contracts/   Pure TypeScript types, runtime validators, and port interfaces (zero I/O, zero Cloudflare imports)
packages/domain/      Pure deterministic business logic with injectable ClockPort, RngPort, and CryptoPort
packages/db/          Drizzle ORM schemas, additive D1 SQL migrations, and D1 100-parameter chunking / batch helpers
packages/adapters/    Thin Cloudflare runtime adapters (D1, Email Service, WebAuthn/Passkeys)
apps/web/             TanStack Start + @cloudflare/vite-plugin single-Worker app (landing, /docs/*.md, /llms.txt, /sitemap.xml, auth UI)
specs/tla/            TLA+ formal protocol specifications checked by TLC
specs/lean/           Lean 4 algebraic proofs (zero Mathlib) and compiled JSON differential oracle (vaportown-oracle)
scripts/              Public-repo verifier, TLA+ runner, and production deploy automation
```

## Formal Verification Pyramid

Every change to `main` is checked across six independent verification layers in CI:

1. **TLA+ Protocol Models (`npm run spec:tla`)** — TLC exhaustively explores concurrency, replay, and session/auth state transitions in `specs/tla/` using a SHA-256-verified `tla2tools.jar`.
2. **Lean 4 Proofs & Differential Oracle (`npm run spec:lean`)** — Machine-checked algebraic invariants in `specs/lean/` (zero Mathlib) plus the native `vaportown-oracle` binary.
3. **Property-Based Testing (`npm run test:pbt`)** — `fast-check` generators verify domain invariants and cross-check TypeScript implementations against the Lean oracle.
4. **Deterministic Simulation Testing (`npm run test:dst`)** — Seeded fault-injection simulations sharded 4 ways in CI (`DST_SHARD=1/4..4/4`, `DST_RUNS=250`). Replay any failure locally with `DST_SEED=<n> npm run test:dst`.
5. **Integration Tests (`npm run test:integration`)** — End-to-end runtime verification in Miniflare / `workerd`.
6. **Static, Unit & Hygiene Checks (`npm run verify:public`, `npm run typecheck`, `npm run test:unit`, `npm run build`)** — Strict TypeScript project references, pure domain unit tests, bundle build, and public-repo secret/ID leak scanning.

## Local Development

Requires Node `>=24.0.0` (see `.node-version`).

```bash
# Install dependencies
npm ci --ignore-scripts

# Copy dev-only overrides (never committed)
cp .env.example apps/web/.dev.vars

# Start local dev server
npm run dev
```

### Verification Commands

| Command | Description |
| --- | --- |
| `npm run verify:public` | Scan tracked files for secret/ID leaks, SHA-pinned Actions, and license |
| `npm run typecheck` | Strict TypeScript project references (`tsc -b`) |
| `npm run test:unit` | Pure domain and helper unit tests |
| `npm run test:pbt` | `fast-check` property-based tests and Lean-vs-TS differential oracle |
| `npm run test:dst` | Seeded deterministic simulation tests (`DST_SEED=<n>` to replay) |
| `npm run test:integration` | Miniflare / `workerd` integration tests |
| `npm run test:all` | Run typecheck + unit + PBT + DST + integration |
| `npm run spec:lean` | Build Lean 4 proofs and `vaportown-oracle` (`lake build`) |
| `npm run spec:tla` | Run TLA+ TLC model checker |
| `npm run build` | Build `@vaportown/web` production Worker bundle |

## Public-Repository Security Guarantees

- **Zero live credentials or IDs in git:** `apps/web/wrangler.jsonc` is dev-safe. Production Cloudflare Account IDs, D1 database IDs, API tokens, and session secrets are never committed and are enforced by `npm run verify:public`.
- **Least-privilege, SHA-pinned CI:** All workflows declare top-level `permissions: contents: read`, use `persist-credentials: false`, and pin every third-party GitHub Action to a full 40-character commit SHA.
- **Gated production deploys with recovery receipts:** `.github/workflows/deploy.yml` runs exclusively after `CI` succeeds on `main` (and only when `vars.VAPORTOWN_DEPLOY_ENABLED == 'true'`), under the `production` GitHub Environment. `scripts/deploy.mjs` runs `--preflight`, writes and uploads a pre-mutation recovery receipt artifact (`--prepare`), overlays production IDs into an ephemeral gitignored `apps/web/wrangler.deploy.jsonc`, applies additive D1 migrations, deploys, and verifies `GET ${APP_ORIGIN}/api/health` returns `200 OK`.

See [SECURITY.md](SECURITY.md) for vulnerability reporting.

## License

Licensed under the **Functional Source License, Version 1.1, MIT Future License (`FSL-1.1-MIT`)**. Each version converts to the MIT License on the second anniversary of the date it is made available. See [LICENSE](LICENSE) for full terms.
