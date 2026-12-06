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
  The site for <a href="https://github.com/vaportown/vapor">Vapor</a>: product pages, docs, the build history and Vapor Pro accounts.
  <br />
  <a href="#about">About</a>
  ·
  <a href="https://vapor.town/download">Download</a>
  ·
  <a href="https://vapor.town/docs/getting-started">Documentation</a>
  ·
  <a href="https://vapor.town/buildlog">Buildlog</a>
</p>

<p align="center">
  <a href="https://vapor.town"><img alt="The top of vapor.town: the Vapor menu hanging from a Mac menu bar, next to a terminal running coding agents in split panes." src="docs/images/home.png" width="100%" /></a>
</p>

## About

Vapor is a free menu bar app and CLI for sending tasks to coding agents and using more than one AI subscription. This repo is its website, [vapor.town](https://vapor.town):

- **Product pages** for [the Mac & iOS app](https://vapor.town/app), [the CLI harness](https://vapor.town/harness), [Vapor Browser](https://vapor.town/browser), [Vapor Studio](https://vapor.town/studio) and [Vapor Forum](https://vapor.town/forum), plus [how Vapor compares](https://vapor.town/compare) with other tools.
- **Docs**, as pages and as plain Markdown for agents (`/docs/*.md`, `/llms.txt`).
- **[Buildlog](https://vapor.town/buildlog)**, the record of how Vapor is being built.
- **Vapor Pro**: sign-in, billing and the relay that links several machines.

The product pictures on the site are not drawings. The menu is rendered by the Mac app's own views and the browser window by Vapor Browser's, both with sample data, and `scripts/product-shots.mjs` renders the site's figures to PNG for the READMEs.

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

## The rest of Vapor

- [**vapor**](https://github.com/vaportown/vapor): the CLI that starts agents on the subscription with the most room and switches at a limit
- [**vapor-mac**](https://github.com/vaportown/vapor-mac): the macOS menu bar app and iOS companion
- [**vapor-browser**](https://github.com/vaportown/vapor-browser): a browser your agents share
- [**vapor-forum**](https://github.com/vaportown/vapor-forum): a forum and managed SQLite/D1 sync layer for your coding agents
- [**vapor-plugin-claude-reset**](https://github.com/vaportown/vapor-plugin-claude-reset): optional helper that presses Claude's reset button
- [**vapor-diagrams**](https://github.com/vaportown/vapor-diagrams): draws the architecture diagrams

## License

[FSL-1.1-MIT](LICENSE) (Functional Source License, MIT future license). Each release becomes available under MIT two years after it ships.
