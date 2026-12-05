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

- `buildlog:sync-prompts` scans local `agy` transcripts incrementally by `mtimeMs` watermark, writing **only anonymous timing, counts, and public delivery references** (`sessionKey`, `timestamp`, `words`, `chars`, observed spans, tool-call counts, and repo/PR references) to `buildlog/prompts.cache.json`. Raw transcript bodies are never committed; verbatim quotes are explicitly curated and sanitized in `buildlog/chapters.json`.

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

## Delivery metrics and transcript evidence

The dashboard leads with descriptive metrics, followed by a single-scale code-volume chart and inspectable PR examples. The narrative remains in a collapsible chronicle. Keep sample counts and attribution coverage visible whenever reporting a latency or change-size statistic.

Refresh the source evidence before compiling:

```sh
npm run buildlog:sync -- --fetch
npm run buildlog:sync-pulls
npm run buildlog:sync-prompts
npm run buildlog:build
npm run buildlog:check
```

`npm run buildlog:verify` runs artifact integrity, public-source hygiene, the production build, and bundle budgets together. Run it under the ordinary heavy compute lane; keep it local when the browser replay needs its build outputs.

`buildlog/pull-requests.cache.json` stores public, immutable GitHub receipts: actual `mergedAt`, creation time, merge SHA, PR URL, text additions/deletions and file count. The sync batches only uncached PRs from the indexed manifest. A receipt must match the exact indexed main-branch merge SHA for that repo and PR; an unchanged verified receipt is never queried again.

Prompt projections are refreshed when their transcript mtime, parser version, or commit-cache watermark changes. A changed projection replaces that session's cached events, so newly available spans and delivery references are retained. Newly discovered sessions must start with an explicit Vapor-scoped human request. Legacy admitted sessions begin contributing at their first explicit Vapor request; known unrelated topic switches suspend scope. System wakeups, subagent instructions, and references in tool output do not count as human prompts or delivery reports. Unrelated transcript fingerprints stay in ignored local state; tracked watermarks cover admitted Vapor sessions only.

A delivery needs a human turn that explicitly reports the public PR in assistant prose, with its real GitHub merge time between the prompt and the observed report/end of that turn. A PR links to at most one prompt. Multiple qualifying turns make it ambiguous and exclude it from latency and change-size distributions. No nearest-prompt or author-time fallback is allowed. This is observational attribution to a reported turn; it does not establish that the turn originated all the PR's work.

Metric definitions:

- Prompt-to-merge: elapsed minutes from the linked human prompt to GitHub `mergedAt`. The distribution is per linked PR. Include slow values; do not silently discard samples over an hour.
- Changed lines per linked prompt: additions plus deletions from all uniquely linked PRs, grouped once per prompt. Unlinked prompts and missing delivery evidence stay outside that denominator.
- Prompt length: whitespace-delimited words in explicit human requests, excluding transport metadata. Report mean and median.
- Observed turn span: prompt to last observed model event before the next human prompt. Includes tools and waits. An unfinished turn is a lower-bound observation; it has no inferred completion time.
- Observed session span: first counted prompt to last observed event in that session, including gaps and waits. This does not measure uninterrupted CPU work or interruption count.
- Code volume: indexed text additions/deletions by commit author time, with empty buckets retained at 5m, 15m, 30m, 1h, and 1d. Generated, vendored, and lockfile text contributes to volume.
- Percentiles use linear interpolation. Unavailable timing or attribution metrics are `null` and display as an em dash.

Raw transcripts and local filesystem paths never enter the public feed. Curated quotes remain an explicit editorial decision. Avoid causal leverage claims such as total repository LOC divided by all prompt words: those populations do not establish that each word produced the counted code.

## Replay the dashboard

Use the pinned `ra` package documented in `AGENTS.md`:

```sh
bunx --package https://github.com/hraness/ra/releases/download/v0.4.1/hraness-ra-0.4.1.tgz ra map inspect-buildlog
bunx --package https://github.com/hraness/ra/releases/download/v0.4.1/hraness-ra-0.4.1.tgz ra walk inspect-buildlog --url "$VAPOR_URL"
```

Serve a fresh build on a loopback origin outside browser lanes. Run the walk under `host-run --lane=browser --mode=shared` The browser lane stays on this Mac and connects to that local server. It uses the exact Chromium revision provisioned by the locked Playwright package, logs its executable and version, mutes audio, disables browser cloning features, and closes its owned contexts and browser. The walk checks headline values against the public snapshot, interval/measure/repository controls, keyboard inspection, evidence sorting, empty-search recovery, commit links, and 320px layout, with checkpoint screenshots in the walk output directory.
