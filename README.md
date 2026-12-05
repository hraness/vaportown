<p align="center">
  <a href="https://vapor.town">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="./apps/web/public/brand/vapor-mark-dark.svg" />
      <source media="(prefers-color-scheme: light)" srcset="./apps/web/public/brand/vapor-mark-light.svg" />
      <img alt="Vapor" src="./apps/web/public/brand/vapor-mark-dark.svg" width="80" height="80" />
    </picture>
  </a>
</p>

<h1 align="center">vapor.town</h1>

<p align="center">
  Website, documentation, and build history for the Vapor suite.
  <br />
  <a href="#about">About</a>
  ·
  <a href="https://vapor.town/download">Download</a>
  ·
  <a href="https://vapor.town/docs/getting-started">Documentation</a>
  ·
  <a href="https://vapor.town/buildlog">Buildlog</a>
</p>

## About

`vaportown` is the public source repository for [vapor.town](https://vapor.town), serving the Vapor product pages, documentation (both HTML and machine-readable `/docs/*.md` + `/llms.txt`), Buildlog, downloads, pricing, and account/device management. The landing page uses the shared deterministic 2D/3D mockup engine.

It is built on React 19, TanStack Router, Vite, and Cloudflare Workers + D1, with strict workspace boundaries and a fast, multi-layer verification pyramid.

## Architecture

```text
packages/contracts/   Pure TypeScript types, runtime validators, and port interfaces (zero I/O)
packages/domain/      Pure deterministic business logic with injectable Clock, Rng, and Crypto ports
packages/db/          Drizzle ORM schemas, additive D1 SQL migrations, and 100-parameter batch chunker
packages/adapters/    Thin Cloudflare runtime adapters (D1, Email Service, WebAuthn/Passkeys)
packages/ui/          Shared React Aria accessible UI primitives (@vaportown/ui)
packages/mockups/     Deterministic 2D & WebGL Rex/TUI mockup engine (@vaportown/mockups)
apps/web/             Single-Worker app (products, docs, buildlog, downloads, pricing, account/device)
specs/tla/            TLA+ protocol models checked by TLC
specs/lean/           Lean 4 algebraic proofs (zero Mathlib) + differential JSON oracle
```

## Local Development

Requires Node `>=24.0.0` (see `.node-version`).

```sh
npm ci --ignore-scripts
cp .env.example apps/web/.dev.vars
npm run dev
```

## Verification

| Command | Description |
| --- | --- |
| `npm run typecheck` | Strict TypeScript project references (`tsc -b`) |
| `npm run test:unit` | Pure domain and UI helper unit tests |
| `npm run test:pbt` | `fast-check` property-based tests and Lean-vs-TS differential oracle |
| `npm run test:dst` | Seeded deterministic simulation tests (`DST_SEED=<n>` to replay) |
| `npm run test:integration` | Worker HTTP & SQLite/D1 integration tests |
| `npm run budgets` | Code-enforced bundle-size and latency budgets (`budgets.json`) |
| `npm run verify:public` | Public-repo hygiene and secret/ID leak check |

## Vapor Suite

- [**vapor**](https://github.com/hraness/vapor) — Self-organizing Rex task dispatcher, in-place PTY router, and `vapord` pool daemon
- [**vapor-mac**](https://github.com/hraness/vapor-mac) — Native macOS 14+ menu bar companion (`Vapor.app`)
- [**vapor-browser**](https://github.com/hraness/vapor-browser) — Standalone macOS `WKWebView` browser daemon and MCP server
- [**vapor-plugin-claude-reset**](https://github.com/hraness/vapor-plugin-claude-reset) — Isolated WebKit plugin for redeeming earned Claude resets
- [**vapor-diagrams**](https://github.com/hraness/vapor-diagrams) — Zero-dependency inline SVG diagram engine

## License

[FSL-1.1-MIT](LICENSE) (Functional Source License, MIT future license). Each release becomes available under MIT two years after it ships.
