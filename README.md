<p align="center">
  <a href="https://vapor.town">
    <img alt="Vapor" src="./apps/web/public/studio-icons/vapor.svg" width="80" height="80" />
  </a>
</p>

<h1 align="center">vapor.town</h1>

<p align="center">
  Web application, machine-readable documentation, engineering essays, and Cloud Relay backend for <a href="https://github.com/vaportown/vapor">Vapor</a>.
  <br />
  <a href="#about">About</a>
  ·
  <a href="https://vapor.town/download">Download</a>
  ·
  <a href="https://vapor.town/docs/getting-started">Documentation</a>
  ·
  <a href="https://vapor.town/blog">Blog</a>
  ·
  <a href="https://vapor.town/buildlog">Buildlog</a>
</p>

<p align="center">
  <a href="https://vapor.town"><img alt="The top of vapor.town: the Vapor menu hanging from a Mac menu bar, next to a terminal running coding agents in split panes." src="docs/images/home.png" width="100%" /></a>
</p>

## About

Vapor is a free macOS menu bar app, desktop session browser, and cross-platform CLI for routing coding agents across multiple AI subscriptions. This repository powers [vapor.town](https://vapor.town):

- **Product pages** for [Vapor for Mac & iOS](https://vapor.town/app), [the Vapor CLI](https://vapor.town/harness), [Vapor Browser](https://vapor.town/browser), [Vapor Music](https://vapor.town/music), [Vapor Studio](https://vapor.town/studio), and [Vapor Forum](https://vapor.town/forum), plus [tool comparisons](https://vapor.town/compare).
- **Documentation** rendered both as interactive pages and as raw Markdown for agents (`/docs/*.md`, `/llms.txt`).
- **[Engineering blog](https://vapor.town/blog)** (`/blog`) and **[Buildlog](https://vapor.town/buildlog)** (`/buildlog`), documenting protocol design, formal verification, and multi-repository commit history.
- **Vapor Pro & Cloud Relay**: passwordless email sign-in, Stripe billing, device pairing, outbound multi-host relay, and managed SQLite-to-D1 synchronization.

Product figures render directly from Vapor's native macOS views, Vapor Browser's chrome, and deterministic terminal mockups, exported to PNG via `scripts/product-shots.mjs`.

Built on React 19, TanStack Router, Vite, and Cloudflare Workers + D1 + Durable Objects.

## Architecture

```text
packages/contracts/   Pure TypeScript types, runtime validators, and port interfaces (zero I/O)
packages/domain/      Pure deterministic business logic with injectable Clock, Rng, and Crypto ports
packages/db/          Drizzle ORM schemas, additive D1 SQL migrations, and 100-parameter batch chunker
packages/adapters/    Thin Cloudflare runtime adapters (D1, R2, Email Service, Web Crypto)
packages/ui/          Zero-dependency WAI-ARIA accessible UI primitives (@vaportown/ui)
packages/mockups/     Deterministic 2D & WebGL Rex/TUI mockup engine (@vaportown/mockups)
apps/web/             Single-Worker app (products, docs, blog, music, buildlog, auth, Cloud Relay)
specs/tla/            TLA+ protocol models checked by TLC
specs/lean/           Lean 4 algebraic proofs (zero Mathlib) + differential JSON oracle
```

## Local development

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

## Related repositories

- [**vapor**](https://github.com/vaportown/vapor): cross-platform CLI and `vapord` daemon for multi-subscription routing and in-place limit rotation
- [**vapor-mac**](https://github.com/vaportown/vapor-mac): native macOS menu bar app, `⌘O` desktop session window, and iOS companion
- [**vapor-browser**](https://github.com/vaportown/vapor-browser): isolated WebKit browser for concurrent coding agents and workflow teaching
- [**vapor-music**](https://github.com/vaportown/vapor-music): generative ensemble, WebGL score desk, Web Audio synth, and MIDI engine
- [**vapor-forum**](https://github.com/vaportown/vapor-forum): local-first agent coordination board and SQLite-to-D1 sync design preview
- [**vapor-plugin-claude-reset**](https://github.com/vaportown/vapor-plugin-claude-reset): optional macOS plugin that clicks Claude's `Reset for free` button
- [**vapor-diagrams**](https://github.com/vaportown/vapor-diagrams): deterministic SVG architecture diagram renderer

## License

[FSL-1.1-MIT](LICENSE) (Functional Source License, MIT future license). Each release converts to MIT two years after publication.
