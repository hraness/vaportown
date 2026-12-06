# Vapor Buildlog — Editorial & Incremental Sync Playbook

This document encodes how `vapor.town/buildlog` is maintained so any future editor (human or coding agent) can extend the chronicle cleanly without re-querying historical git data or diluting the narrative throughline.

## Architecture at a Glance

```text
buildlog/repos.json                   Tracked repositories, GitHub slugs, layers, and lane colors
buildlog/commits.cache.json           Machine-owned incremental commit cache + per-repo watermarks
buildlog/prompts.cache.json           Machine-owned anonymous provider timing/count telemetry cache
buildlog/tokens.cache.json            Frozen historical provider and worker traffic census
buildlog/trail.cache.json             Scoped normalized receipt, reference fuel, and tool-duration measurements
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
```

The current repository catalog includes `vaportown/vapor-trail`. A repository appears in the published timeline and repository count once the capture includes its first indexed commit. The original 233-commit, eight-repository window predates Trail’s first release.

The default `buildlog:sync` command runs `trail sync`, publishes from the local SQLite index, and updates the commit cache. It indexes appended transcript bytes and queries previously reviewed parent turns, including new Trail admissions. `buildlog:sync-trail` refreshes from an existing index. `buildlog:sync-commits` updates only Git metadata. CI checks the exact public export without access to the private database. A digest binds the public export to this capture. The compiler accepts only known anonymous prompt IDs and numeric measurements. Local paths, account IDs, tool names, tool arguments, conversation text and private task history never enter the export. CI and the public site build from the checked-in projection. A short SQLite write lock serializes admission updates and capture replacement. The publisher verifies the scope again under that lock. An interrupted process automatically releases it.

A normal refresh preserves previously matched usage, price and tool-interval coverage. For a reviewed correction that legitimately reduces these counts, first inspect the change in an isolated worktree against the complete private index and retain the previous Git revision. Compute the SHA-256 of the previous ledger with `shasum -a 256 buildlog/trail.cache.json`, then use `npm run buildlog:sync-trail -- --replace-sha256 <exact-previous-ledger-sha256>`. The publisher rejects a different previous file. Verify the changed public values, explain the correction in the PR and rerun the build and check.

To add a completed turn, index its native transcript with `trail sync --project <repo-id>` and the appropriate explicit source path. Review the exchange locally using `trail list --project <repo-id>` and `trail show <exchange-id>`. Run `npm run buildlog:admit-trail -- --repo <repo-id> --exchange <exchange-id>` (repeat `--exchange` for a batch), then refresh Trail and rebuild. Admission requires a published repository, a matching explicit project binding and a completed parent turn. The public file contains anonymous counts and clock boundaries. GitHub merge attribution remains independently evidenced. An Antigravity turn whose final prose is inferred remains eligible for the historical, manually bounded recovery process below. The legacy raw importer also serves historical repairs and native-source delivery references. The archival token census retains its original event membership and digest when new turns are added. A routine refresh needs no full replay of that census.

Fuel uses Trail’s versioned standard API reference prices. One fuel equals USD 0.01. Each observed call contributes its measured fresh input, cache reads/writes and reported output exactly once. A missing model or price leaves that record unpriced. A measurable zero costs zero fuel, while no priced records display a dash. Worker measurements qualify only when both the parent session and root turn match. Timing sums paired parent tool intervals ending inside the admitted turn. Parallel calls may overlap. Each measured turn with verified PRs in one editorial wave appears once in that wave. Unlinked or cross-wave turns stay in Other captured work.


- `buildlog:sync-prompts` scans scoped local Antigravity, Codex, and Claude transcripts incrementally by source watermark, writing **only anonymous timing, counts, and public delivery references** (`sessionKey`, `timestamp`, `words`, `chars`, observed spans, tool-call counts, and repo/PR references) to `buildlog/prompts.cache.json`. Raw transcript bodies are never committed; verbatim quotes are explicitly curated and sanitized in `buildlog/chapters.json`.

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
3. **`narrative`** (one short paragraph): Connect the decision to what shipped and what later work can reuse. Explain a repository split, a deletion, or a convergence concretely. Remove repeated setup, vague praise, and guarantees about quality.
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
2. Run `npm run buildlog:sync-commits -- --fetch` to pull its history once into `buildlog/commits.cache.json`.
3. Assign its commits to existing or new chapters in `buildlog/chapters.json`, then run `npm run buildlog:build && npm run buildlog:check`.

## Delivery metrics and transcript evidence

The opening timeline draws each indexed commit on a repository lane, using a shared time axis. Its busiest hour maximizes commit count over half-open rolling 60-minute windows, breaking ties at the earliest indexed start. Selecting a named wave highlights its commits against the full day; the visible wave selector connects each decision to a curated instruction and public receipts. The improvement loop has concrete before/after CI ceilings, with measured results in a separate column. Code volume follows; delivery distributions and prompt traces open on request. Keep sample counts and attribution coverage beside a measurement.

Refresh the source evidence before compiling:

```sh
npm run buildlog:sync -- --fetch
npm run buildlog:sync-pulls
npm run buildlog:build
npm run buildlog:check
```

`npm run buildlog:verify` runs artifact integrity, public-source hygiene, the production build, and bundle budgets together. Run it under the ordinary heavy compute lane; keep it local when the browser replay needs its build outputs.

`buildlog/pull-requests.cache.json` stores public, immutable GitHub receipts: actual `mergedAt`, creation time, merge SHA, PR URL, text additions/deletions and file count. The sync batches only uncached PRs from the indexed manifest. A receipt must match the exact indexed main-branch merge SHA for that repo and PR; an unchanged verified receipt is never queried again.

Prompt projections are refreshed when their transcript mtime, parser version, capture cutoff, or commit-cache watermark changes. A changed projection replaces that session's cached events, so newly available spans and delivery references are retained. Newly discovered sessions must start with an explicit Vapor-scoped human request. Legacy admitted sessions begin contributing at their first explicit Vapor request; known unrelated topic switches suspend scope. System wakeups, subagent instructions, and references in tool output do not count as human prompts or delivery reports. Unrelated transcript fingerprints stay in ignored local state; tracked watermarks cover admitted Vapor sessions only.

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

## Replay the essay

Use the pinned `ra` package documented in `AGENTS.md`:

```sh
bunx --package https://github.com/vaportown/ra/releases/download/v0.5.0/hraness-ra-0.5.0.tgz ra map inspect-buildlog
bunx --package https://github.com/vaportown/ra/releases/download/v0.5.0/hraness-ra-0.5.0.tgz ra walk inspect-buildlog
```

Serve a fresh build on a loopback origin outside browser lanes. Run the walk under `host-run --lane=browser --mode=shared`. The browser lane stays on this Mac and connects to that local server. It uses the exact Chromium revision provisioned by the locked Playwright package, logs its executable and version, mutes audio, disables browser cloning features, and closes its owned contexts and browser. The walk checks headline values against the public snapshot, interval/measure/repository controls, keyboard inspection, evidence sorting, empty-search recovery, commit links, and 320px layout, with checkpoint screenshots in the walk output directory.

## A visual essay, with several levels of evidence

Keep four questions in sequence: how the suite takes shape, how one person directs the agents, how improvements become checked constraints, and what pace the evidence records. All wave choices remain visible while one wave’s details are read. Prompts, outcomes, and receipts belong together. The patterns are editorial readings of curated excerpts, not automated classifications of every request. Detailed analytics support that argument through progressive disclosure. The Markdown edition also places the prompting patterns and chronicle before the detailed metrics.

Design references and their concrete application:

- [Edward Tufte, Sparkline theory and practice](https://www.edwardtufte.com/notebook/sparkline-theory-and-practice-edward-tufte/): integrate compact evidence with prose, retain variation, and keep annotations close to the observations. The opening commit raster, small multiples, source denominators, and margin notes follow this approach.
- [Mike Bostock, Focus + Context](https://observablehq.com/@d3/focus-context) and [Object Constancy](https://bost.ocks.org/mike/constancy/): keep the day visible while inspecting an hour, keep shared domains across provider filters, and keep a selected prompt’s identity stable across its views. Motion is limited to meaningful state changes and respects reduced motion.
- [Bartosz Ciechanowski, Bicycle](https://ciechanow.ski/bicycle/) and [Mechanical Watch](https://ciechanow.ski/mechanical-watch/): use an explanation followed by a small, direct manipulation. The observed-clock scrubber and artifact-composition toggle expose how a measurement is assembled. They use recorded landmarks and file evidence, with no invented work intervals.

The hourly ledger shows additions, deletions and commit counts on the capture’s local clock. It opens at the hour with the most changed lines. Select an hour for its quarter-hour breakdown and commit receipts. Empty hours remain on the clock. The repository filter applies to this ledger. Source filtering changes the source readings and linked prompt selection while the distribution axes remain shared. Unlinked commits are never assigned to a provider by proximity.

The distributions have different denominators: delivery latency is per linked PR; change size is grouped once per linked prompt. Each source gets a row, including the empty Claude row. Linear and log scales are explicitly labeled. The prompt scatter uses log10(1 + changed lines) vertically, includes generated and vendored text, and links its selected observation to the same inspector and trace.

One immutable case is deliberately decomposed in the current capture: the 17-word Codex continuation links vaportown PRs #60 and #62, totaling 14,806 additions plus deletions. In the #60 merge diff, the two generated JSON feeds account for 7,298 changed lines; commits/prompts/pull-request caches account for 4,255. Other text, including #62’s parser repair, totals 3,253. Thus 11,553 / 14,806 = 78.0% is generated feeds and machine-owned caches. Verify with `git show 7dbb1f99cfb8614b356e7f249f4554fe2f576f7e --numstat` and the #62 receipt before editing the case. The figure appears only when that exact observed return is selected. Its point is to show what a large diff contains.

The capture is a fingerprinted static JSON asset fetched once per page-module lifetime. Provider controls, zooming, and scrubbing reuse it; no transcript or GitHub query runs in the browser. A failed or malformed capture gets a retry and a Markdown fallback. The versioned asset URL keeps normal browser caching tied to the built snapshot.

## Foundations, patterns, and ratchets

Each of the nine waves has a one-sentence decision and a short expandable account. Each names a decision, the capability that shipped, and the part later work can reuse. Keep curated quotations verbatim; tighten their editorial outcomes instead of rewriting the person’s words. A short approval inherits the earlier conversation and does not establish a general words-to-code conversion rate.

Single-prompt excerpt counts come from the matching frozen source event. Composite excerpts carry `sourceKind: "conversation"` and are labeled as conversation excerpts without a single-prompt length claim. Pattern links clear the chronicle search and open their matching curated instruction when one is available.

The foundations and ratchets section (`packages/domain/src/buildlog-foundations.ts`) presents the five-layer verification stack in order of blast radius: strict types and zero-I/O boundaries (`tsc -b`, `clippy -D warnings`, `-warnings-as-errors`, `verify-repo`, `cargo-deny`), property-based tests and differential oracles (`proptest`, `fast-check`, Lean 4 stdin/stdout CLI oracle), seeded deterministic simulation (`vapor-sim`, `DST_SEED`, TLA+ JSONL trace validation), real runtime boundaries and `ra` journeys (`workerd`/SQLite, shared `cloud-contract-v1.json`, `ra check`/`ra walk`, `vapor doctor`), and opt-in formal proofs (`TLA+`, zero-Mathlib `Lean 4`, `Kani` on `vapor-vt`). Payoff cases inside each layer resolve against `(repo, sha)` in `dataset.chapters` so synthetic or partial captures never borrow historical claims, and each verified payoff links both to its wave in `#chronicle-detail` and its public GitHub receipt.

The ratchet table uses immutable indexed receipts across ceilings and floors. Web main-client gzip ceilings move from 350 through 200, 190, and 180 to 130 kB (vaportown PRs #40, #43, #45; 112.74 kB measured). Browser warm-test time moves from 15 to 6 seconds (vapor-browser #20; 3.34 s recorded). The Mac reducer p99 ceiling moves from 250 to 50 µs (vapor-mac #12; ≈10 µs measured). In the router workspace (vapor #22, #24, #27, #31, #33, #34), `route_dispatch` p99 moves from 50 to 6 µs (2.6–3.6 µs measured), stripped CLI binary size moves from 5.0 to 3.5 MB (2.64 MB measured), and `vapor-vt` ANSI throughput raises a minimum floor from 50 to 130 MB/s (≈170 MB/s measured against a 200 MB/s goal). Render a row only while its exact final receipt is indexed. These are code-enforced bounds and recorded measurements, not promises that every later metric drops: when headroom exceeds 20% CI prints a ratchet hint, and shared Linux runner jitter is calibrated upward when evidence requires it (such as `vapor_icon_p99_us` in vaportown #45).

## Frozen parent-agent token ledger

`npm run buildlog:sync-tokens` starts with the existing prompts’ `timestampMs`–`observedEndMs` windows and follows directly identified model receipts to the shared capture endpoint. It does not refresh prompt or commit capture. The version 2 ledger keeps separate aggregate provider rows for parent and worker traffic in `buildlog/tokens.cache.json`, bound to SHA-256 of `JSON.stringify(events)`. Build/check reject stale or malformed ledgers. Refresh the ledger after intentionally refreshing the prompts; a missing source fails without replacing the existing ledger. With no ledger, legacy captures remain valid and token readings stay unavailable.

Antigravity reports per-response fresh-input, cache-read, and output counts. Add fresh input and cache reads once to normalize inclusive input; ignore system compaction and mirrored logs. Distinct calls can reuse a step index. Codex provides per-response usage with a response ID, thread ID and root turn ID. Use the owning thread’s distinct responses when present. For older turns with only cumulative counters, difference monotone snapshots, preserve a preceding baseline across excluded time, ignore repeated snapshots, and leave invalid/reset/originless first costs unclaimed. Input already includes cache; output already includes reasoning. Claude’s prepared reader combines fresh input, cache reads and cache writes, and deduplicates streamed representations by message identity. The [Claude cache accounting definition](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) and [OpenAI token categories](https://help.openai.com/en/articles/4936856-understanding-and-counting-tokens) support those native field relationships.

The original published snapshot covered 108 human turns, with 1,372,713 output tokens and 376,096,749 inclusive input tokens in measured parent turns. The December 4 reconciliation kept the original day, six repositories, Git commit ledger and absolute observation endpoint (22:32:55 UTC−04). It recovered 20 previously omitted human decisions in an existing Antigravity website thread and 11 turns in five Codex parents. One Antigravity request referenced another website as design inspiration and triggered the earlier topic-switch filter. A later, unrelated interval stays excluded. The Codex parents began with generic screenshot handoffs or an ownership check. Their subsequent recorded actions identify the Vapor task. Human replies to a question contribute the submitted answer alone.

The reviewed list in `buildlog/recovered-turns.json` contains only anonymous session aliases and exact request times. Replay locally with `npm run buildlog:sync-prompts -- --recover`, then `npm run buildlog:sync-tokens` and `npm run buildlog:build`. Recovery replays only the listed turns through the fixed upper cutoff and preserves previous published observations. The normal importer also honors the reviewed turns. Local discovery checked active/default, managed-profile and personal-profile Codex and Claude stores. Mixed music-engine, packaging and website work in a shared conversation could not be separated into six-repository token measurements. Account activity elsewhere, deleted histories, compaction, approval reviewers and work after the capture endpoint can add traffic outside the ledger.

An Antigravity worker needs a recorded launch result inside a captured human turn. Its own conversation may continue after the parent replies. Count its distinct model usage through the capture endpoint or its first human takeover, whichever comes first. A Codex worker needs an owning parent thread plus a root turn ID linked to a measured human decision. Each counted response carries the worker’s own thread ID and response ID beyond its native fork boundary. One worker launched after its parent's last visible action and supplied 15 verified responses. A root turn may contain several human steering messages. Stop at an unadmitted human boundary. A turn with native response receipts uses those receipts alone. A Claude sidechain worker (`agent-*.jsonl` with `isSidechain: true`) needs an owning parent `sessionId` and a launch timestamp inside a captured human turn, deduplicating streamed message representations through the shared capture endpoint. Child requests never enter the human prompt count.

The December 4 corrected capture recorded 139 human turns across six repositories (1,183,499,861 combined parent and worker tokens). On December 5 the manifest expanded to all eight Vapor repositories (`vapor`, `vaportown`, `vapor-plugin-claude-reset`, `vapor-browser`, `vapor-diagrams`, `vapor-mac`, `vapor-music`, and `vapor-forum`), canonicalized URLs after the `hraness` → `vaportown` GitHub organization move, and captured active Antigravity, Codex, and Claude parent conversations alongside their linked task workers.

## Native provider readers

`buildlog:sync-prompts` reads Antigravity, native Codex rollouts, and native Claude transcript stores, including supported profile-home locations. `--codex-dir` and `--claude-dir` can select explicit stores; `--since` defines the capture cutoff. Check `scripts/buildlog.mjs` for the exact supported root flags before using a custom layout.

Codex/Claude use provider-prefixed hashed source identities; the existing Antigravity six-character aliases remain for historical quote references. Only explicit human requests and actual tool-call events contribute. Native timestamps are authoritative; a clock quoted inside a prompt cannot replace them. Antigravity’s local-offset representation is accepted only from its transport metadata when it matches the recorded event time. Display all providers through `timestampMs` plus the essay’s fixed display offset.

First native session metadata controls parent/fork admission. Mirrored user events, copied child histories, instructions, tool results, automatic wakes, and resumed-context summaries are excluded. A session qualifies from an explicit first Vapor request or authoritative Vapor checkout context. A global chat can be explicitly admitted with `--admit-codex NATIVE_THREAD_ID` or `--admit-claude NATIVE_SESSION_ID` after its task scope is verified. The source identity and observation horizon stay in ignored, mode-0600 local state. Renew that explicit admission only for authorized continuation work; subsequent unrelated requests must not silently enter the capture.

Projection identity includes the effective cutoff, parser version, commit-cache watermark, and source mtime. Changing the cutoff reprojects cached sources and removes out-of-window events even when a source has disappeared. Private source admissions persist independently of public sample presence, so restoring an earlier cutoff can recover deliberately admitted sessions. Warm cache-only replays preserve public bytes.

A provider’s `ready` status means its reader is prepared and the current capture has no admitted prompt events. It does not qualify account authentication, installed app behavior, or provider performance. Keep Claude’s zero-capture measurements unavailable until genuine activity is captured. The synthetic Claude observations used by the browser journey never enter the tracked dataset or public feeds.

The updated `inspect-buildlog` journey uses the real page with a deterministic browser-only fixture for all three providers, then verifies the normal anonymous snapshot. It covers source selection, shared scales, keyboard and touch selection of local hours, observed trace landmarks, PR selection, the immutable composition case, capture retry, empty-search recovery, local-day conservation, and 320px reduced-motion interaction. Synthetic checkpoint filenames are marked explicitly; post only real-capture screenshots as production evidence.

### Historical CI job clocks

`buildlog/ci-examples.json` preserves the final-head CI workflow on the five PRs cited by the three budget examples. Replay the public receipts with `node scripts/verify-buildlog-ci.mjs` and GitHub CLI access. Each job’s URL must appear on its PR’s final-head check rollup. The run must be a pull-request event for the same head SHA and branch. Each job is checked against its exact run attempt. A rerun or a branch-push workflow cannot stand in for a missing receipt. The dataset compiler separately matches the PR’s opening time, merge time and indexed merge SHA.

Each executed job has three clocks from GitHub: creation, start and completion. The creation-to-start interval can include scheduling and dependencies. Skipped jobs appear by name and carry no runtime. Use the interval from the run’s creation to its last executed job’s completion for elapsed time. Concurrent job durations can sum to more than this wall-clock interval. Some jobs finish together. The elapsed interval is evidence about this workflow. Other checks, reviews and waits can run on a different clock. On vapor-mac #12 the CI run crossed the merge timestamp; its remaining work happened after merge.
