# Vapor Buildlog — Editorial & Incremental Sync Playbook

This document encodes how `vapor.town/buildlog` is maintained so any future editor (human or coding agent) can extend the chronicle cleanly without re-querying historical git data or diluting the narrative throughline.

## Architecture at a Glance

```text
buildlog/repos.json                   Tracked repositories, GitHub slugs, layers, and lane colors
buildlog/commits.cache.json           Machine-owned incremental commit cache + per-repo watermarks
buildlog/prompts.cache.json           Machine-owned anonymized prompt timing/word-count telemetry cache
buildlog/chapters.json                Editor-owned narrative chapters, curated prompt quotes & habits
scripts/buildlog.mjs                  Zero-dependency incremental sync, compiler, and integrity checker
apps/web/src/data/buildlog.generated.json  Compiled lazy-loaded dataset for /buildlog
apps/web/public/buildlog.json         Static edge JSON feed
apps/web/public/buildlog.md           Static edge Markdown feed for humans & LLMs
```

## Step-by-Step Workflow to Extend the Buildlog

### 1. Sync only new commits & prompt telemetry (never re-query known history)

```sh
npm run buildlog:sync -- --fetch
npm run buildlog:sync-prompts
```

- `buildlog:sync-prompts` scans local `agy` transcripts incrementally by `mtimeMs` watermark, writing **only anonymized timing/word-count events** (`sessionKey`, `timestamp`, `words`, `chars`) to `buildlog/prompts.cache.json`. Raw transcript bodies are never committed; verbatim quotes are explicitly curated and sanitized in `buildlog/chapters.json`.

- For each repository in `buildlog/repos.json`, `scripts/buildlog.mjs` looks up its cached `lastSeenSha` watermark in `buildlog/commits.cache.json`.
- If `origin/<branch>` matches `lastSeenSha`, the repo is skipped immediately (`[cached]`).
- If `lastSeenSha` is an ancestor of `origin/<branch>`, only `git log <lastSeenSha>..origin/<branch> --numstat` is queried (`[incremental]`).
- New commits are idempotently merged into `buildlog/commits.cache.json` without touching existing entries.
- If your local checkouts live outside the sibling parent directory, pass `--src-root <path>` or set `VAPOR_SRC_ROOT=<path>`.
- At the end of `sync` (or anytime via `npm run buildlog:status`), the script prints every **unsummarized commit**—cached commits not yet assigned to a chapter in `buildlog/chapters.json`.

### 2. Chunk unsummarized commits into sizable strategic waves

**Do not write a commit-by-commit changelog.** The value of `/buildlog` is making high-velocity multi-repo agentic work legible at a glance.

- **Target chunk size**: Aim for **10–30 commits** (or one coherent multi-repo arc / session / milestone) per chapter. Small maintenance commits can either join the wave they belong to or wait until a meaningful arc accumulates.
- **Look for fleet patterns**: Watch for synchronized cross-repo sweeps (e.g., CI ratchets, brand rollouts, shared library extractions), product pivots, and shifts in the additions-to-deletions ratio (greenfield expansion vs. hardening/pruning).
- **100% coverage rule**: Every commit in `buildlog/commits.cache.json` should belong to exactly one chapter in `buildlog/chapters.json`. Never drop commits or assign the same `(repo, sha)` to two chapters.

### 3. Write in the editorial voice

Each chapter in `buildlog/chapters.json` has four editorial surfaces:

1. **`title`**: Concrete, evocative, and architectural—name the strategic move, not just the date.
2. **`strategy`** (1 sentence): State the *why* plainly. What bottleneck was the builder removing, or what capability was being unlocked?
3. **`narrative`** (2–3 crisp paragraphs): Paint the narrative throughline across repos. Explain *why* a repo split out, *why* a design was simplified or deleted, and how parallel tracks converged. Avoid hype and filler; treat the reader as a sharp engineer reading systems journalism.
4. **`highlights`** (3–5 inflection points): Anchor the narrative to specific verifiable commits/PRs (`repo`, full 40-char `sha`, optional `prNumber`) with a bold lead-in and one-sentence explanation.

Set `editor` (your name/agent identifier) and `editedAt` (ISO-8601 timestamp), and update top-level `meta.updatedAt` (and `meta.subtitle` if the overall scope grew).

### 4. Compile, verify, and ship

```sh
npm run buildlog:build
npm run buildlog:check
npm run typecheck
npm run test:all
npm run build
npm run budgets
```

- `buildlog:build` deterministically compiles `buildlog.generated.json`, `public/buildlog.json`, and `public/buildlog.md`.
- `buildlog:check` enforces 100% commit coverage, zero duplicate assignments, zero dangling SHAs, and verifies that generated artifacts are fresh.
- Never commit personal absolute filesystem paths or secrets; `npm run verify:public` must stay green.

## Adding a New Repository to the Suite

1. Append the new repository entry to `buildlog/repos.json` with a distinct, high-contrast lane `color`.
2. Run `npm run buildlog:sync -- --fetch` to pull its history once into `buildlog/commits.cache.json`.
3. Assign its commits to existing or new chapters in `buildlog/chapters.json`, then run `npm run buildlog:build && npm run buildlog:check`.
