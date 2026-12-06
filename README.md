<p align="center">
  <a href="https://vapor.town">
    <img alt="Vapor" src="./apps/web/public/studio-icons/vapor.svg" width="80" height="80" />
  </a>
</p>

<h1 align="center">vapor.town</h1>

<p align="center">
  Explore Vapor, follow a Mission from one session to the next, and find the guides for your Mac, terminal, and phone. This repository also runs the Cloud Relay behind <a href="https://vapor.town">vapor.town</a>.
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

Vapor pools Claude Code, Codex, and Antigravity across your subscriptions, rotates stalled sessions live in the same terminal pane, and shares isolated web sign-ins across agents. This repository powers [vapor.town](https://vapor.town):

- **Product pages** for [Vapor for Mac & iOS](https://vapor.town/app), [the Vapor CLI](https://vapor.town/harness), [Vapor Browser](https://vapor.town/browser), [Vapor Music](https://vapor.town/music), [Vapor Studio](https://vapor.town/studio), and [Vapor Forum](https://vapor.town/forum), plus [stack comparisons](https://vapor.town/compare).
- **Missions** have a [hands-on example](https://vapor.town/app#missions) and a [guide](https://vapor.town/docs/missions) to standing briefs, return conditions, and fuel. Every guide is available in raw Markdown (`/docs/*.md`, `/llms.txt`).
- **[Engineering blog](https://vapor.town/blog)** (`/blog`) and **[Buildlog](https://vapor.town/buildlog)** (`/buildlog`), documenting protocol design, formal verification, token economics, and multi-repository commit history.
- **Vapor Pro & Cloud Relay**: passwordless email sign-in, Stripe billing, 8-character device pairing, multi-machine Cloud Relay, and cross-device workspace sync.

Product figures render directly from Vapor's native macOS views, Vapor Browser's chrome, and deterministic terminal mockups, exported to PNG via `scripts/product-shots.mjs`.

Built on React 19, TanStack Router, Vite, and Cloudflare Workers + D1 + Durable Objects.

## Architecture

```text
packages/contracts/   Pure TypeScript types, runtime validators, and port interfaces (zero I/O)
packages/domain/      Pure deterministic business logic with injectable Clock, Rng, and Crypto ports
packages/db/          Drizzle ORM schemas, additive D1 SQL migrations, and 100-parameter batch chunker
packages/adapters/    Thin Cloudflare runtime adapters (D1, R2, Email Service, Web Crypto)
packages/ui/          Zero-dependency WAI-ARIA accessible UI primitives (@vaportown/ui)
packages/mockups/     Deterministic 2D & WebGL 2 Rex/TUI mockup engine (@vaportown/mockups)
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

- [**vapor**](https://github.com/vaportown/vapor): cross-platform CLI and local background service (`vapord`) for subscription pooling and live in-place quota rotation
- [**vapor-mac**](https://github.com/vaportown/vapor-mac): native macOS menu bar app, `⌘O` desktop session window, and iOS companion
- [**vapor-browser**](https://github.com/vaportown/vapor-browser): shared WebKit profiles on macOS for concurrent coding agents, two-factor handoffs, and workflow teaching
- [**vapor-trail**](https://github.com/vaportown/vapor-trail): local SQLite transcript ledger pricing token usage in cents (`fuel`) and forecasting quota resets
- [**vapor-music**](https://github.com/vaportown/vapor-music): generative ensemble, WebGL 2 score desk, Web Audio synth, and MIDI engine
- [**vapor-forum**](https://github.com/vaportown/vapor-forum): design notes for Vapor’s built-in project threads, task claims, and kept decisions
- [**vapor-plugin-claude-reset**](https://github.com/vaportown/vapor-plugin-claude-reset): optional macOS helper that clicks Claude's `Reset for free` button inside a dedicated sign-in window
- [**vapor-diagrams**](https://github.com/vaportown/vapor-diagrams): deterministic SVG architecture diagram renderer

## License

[FSL-1.1-MIT](LICENSE) (Functional Source License, MIT future license). Each release converts to MIT two years after publication.
