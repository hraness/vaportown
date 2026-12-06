import { CodeBlock } from "../../components/CodeBlock";
import {
  MarginNote,
  MarginTerm,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
  TufteScrollTable,
} from "../../components/blog/TuftePrimitives";
import {
  QuotaForecastStatesFigure,
  TokenToFuelPrismFigure,
  TranscriptSieveFigure,
} from "../../components/blog/TrailFigures";
import type { BlogPostDocument, BlogPostMeta } from "./types";

const CODE_PRICING_PY = `BASIS = "models.dev/2026-12-06/standard-text-v1"
SCALE = 1_000_000  # 1 fuel = $0.01 USD = 1,000,000 microfuel

def price_call(row):
    """Return integer microfuel for one request, or None for incomplete evidence."""
    data = dict(row)
    provider, model = data.get("provider"), data.get("model")
    if provider == "google" and model in ("gemini-4-neon-medium", "gemini-4-carbon-medium"):
        model = model.removesuffix("-medium")
    base = catalog().get(provider, {}).get(model)
    if not base:
        return None
    counts = {}
    for key in ("input", "cache_read", "cache_write", "output"):
        n = data.get(key)
        if not isinstance(n, int) or n < 0:
            return None
        counts[key] = n
    rates = dict(base)
    context = sum(counts[key] for key in ("input", "cache_read", "cache_write"))
    for tier in sorted(base.get("tiers", []), key=lambda t: t["tier"].get("size", 0)):
        threshold = tier["tier"]
        if threshold.get("type") == "context" and context > threshold["size"]:
            if data.get("method") == "total_delta":
                return None  # cumulative multi-call delta cannot prove per-call size
            rates.update(tier)
    # 1h and 12h cache-write TTL overrides omitted
    cost = sum(n * Decimal(rates.get(key, 0)) for key, n in counts.items())
    return int((100 * cost).to_integral_value(rounding=ROUND_HALF_UP))`;

const CODE_SWIFT_RUNWAYS = `private func description(for meter: Meter, at now: UInt64) -> String? {
    guard let stamp = meter.meterAt, stamp <= now, now - stamp <= 900,
          let runway = values[meter], let window = runway.bucket == .weekly ? meter.weekly : meter.primary,
          window.resetsAtSecs == runway.resetsAt,
          window.used < 10_000 || runway.hours == [0, 0] else { return nil }
    return runway.description(at: now)
}

func description(at now: UInt64) -> String? {
    guard hours.count == 2, hours.allSatisfy({ $0.isFinite && $0 >= 0 }), hours[0] <= hours[1],
          observedAt <= now, now - observedAt <= 3600, resetsAt > now,
          resetFirst == (hours[0] >= Double(resetsAt - observedAt) / 3600) else { return nil }
    let name = bucket == .weekly ? "Weekly quota" : "Primary quota"
    if resetFirst { return "\\(name) should reset before it runs out." }
    let low = hours[0].formatted(.number.precision(.fractionLength(0...1)))
    let high = hours[1].formatted(.number.precision(.fractionLength(0...1)))
    let range = low == high ? low : "\\(low)–\\(high)"
    return "\\(name) had \\(range)h left at the last observed pace."
}`;

const CODE_QUICKSTART = `gh release download v0.1.1 --repo vaportown/vapor-trail --pattern vapor-trail.pyz
gh release verify-asset v0.1.1 vapor-trail.pyz --repo vaportown/vapor-trail
python3 -I vapor-trail.pyz sync
python3 -I vapor-trail.pyz fuel
python3 -I vapor-trail.pyz sync --claude ~/.claude/projects --account work-claude
python3 -I vapor-trail.pyz fuel --account work-claude --month 2026-12 --fee 200`;

interface SemiAnalysisTableRow {
  readonly plan: string;
  readonly model: string;
  readonly monthlyUsd: string;
  readonly fuelEquiv: string;
  readonly multiple: string;
  readonly note: string;
}

const SEMIANALYSIS_TABLE_ROWS: readonly SemiAnalysisTableRow[] = [
  {
    plan: "Claude Ultra",
    model: "claude-opus-5-5",
    monthlyUsd: "$11,726",
    fuelEquiv: "1,172,600 F",
    multiple: "58.63x",
    note: "Full 5h and weekly utilization",
  },
  {
    plan: "Claude Ultra",
    model: "claude-fable-5-2",
    monthlyUsd: "$2,460",
    fuelEquiv: "246,000 F",
    multiple: "12.30x",
    note: "Separate 0.50 weekly share cap",
  },
  {
    plan: "Google AI Ultra 20x",
    model: "gemini-4-neon",
    monthlyUsd: "$10,436",
    fuelEquiv: "1,043,600 F",
    multiple: "52.18x",
    note: "Full-utilization Neon ceiling",
  },
  {
    plan: "Google AI Ultra 20x",
    model: "gemini-4-carbon",
    monthlyUsd: "$3,477",
    fuelEquiv: "347,700 F",
    multiple: "17.39x",
    note: "3.0x lower dollar ceiling than Neon",
  },
  {
    plan: "ChatGPT Pro 200",
    model: "gpt-6.2-sol",
    monthlyUsd: "$4,484",
    fuelEquiv: "448,400 F",
    multiple: "22.42x",
    note: "Cut ~25% from $5,980 on Nov 26",
  },
  {
    plan: "ChatGPT Pro 200",
    model: "gpt-6.2-astra",
    monthlyUsd: "$3,538",
    fuelEquiv: "353,800 F",
    multiple: "17.69x",
    note: "Higher rate exhausts weekly bar faster",
  },
];

export const VAPOR_TRAIL_MARKDOWN_BODY = `Thursday afternoon arrives, and your coding session halts on a \`100% weekly limit\` banner. Opening your local session folder reveals hundreds of millions of logged tokens that look like four thousand dollars at API list prices. Yet \`97.6%\` of those input tokens were cached prefix reads, repeated streaming snapshots of one response, or parent transcripts copied into subagent logs.

Vendor percentage bars obscure the other side of the bill too. On December 3, 2026, semiconductor and AI research firm [SemiAnalysis](https://x.com/SemiAnalysis_/status/2128294227326926985) measured full-utilization monthly ceilings across \`$200\` individual subscriptions. Depending on model choice, one \`$200\` seat delivered \`$2,460\` (\`12.30x\`) to \`$11,726\` (\`58.63x\`) in API value. Days earlier on November 26, OpenAI cut \`ChatGPT Pro 200\` capacity on \`gpt-6.2-sol\` from \`$5,980\` to \`$4,484\` (roughly \`25%\`) behind the same \`0–100%\` bar. In December, OpenAI also merged ChatGPT web, mobile, and Codex CLI limits so phone chats drain terminal headroom.

We built [Vapor Trail](https://github.com/vaportown/vapor-trail) (\`vaportown/vapor-trail\`) to price local transcripts from Claude Code, OpenAI Codex, and Google's Antigravity coding CLI in cents. Trail ships as \`vapor-trail.pyz\`, an \`MIT\`-licensed single-file Python 3.9+ archive (\`zipapp\`) requiring zero third-party packages. It also powers quota runway estimates inside [Vapor](https://github.com/vaportown/vapor), [Vapor.app](https://github.com/vaportown/vapor-mac), and [\`/buildlog\`](/buildlog).

> **Why this matters if you ship with AI:** Pricing local agent logs in cents exposes what token totals and percentage bars hide.
> - **12.7x cache spread:** One \`110,000\`-token step costs \`$0.11\` warm on \`gpt-6.2-sol\` versus \`$1.40\` seeding cache.
> - **Personal multiple:** Divide monthly priced usage by your subscription fee to catch silent re-metering.
> - **Zero-text ledger:** SQLite deduplicates streaming and subagent calls with zero prompt bytes stored.

## Why raw token counts lie across vendors

Summing \`input_tokens + output_tokens\` across local harness logs fails before any pricing table enters the picture. Anthropic, OpenAI, and Google do not even define \`input_tokens\` with the same algebra.

In [\`trail/parser.py\`](https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/parser.py#L123-L140) (lines 123 to 140), OpenAI's Codex logs report **inclusive** \`input_tokens\` containing \`cached_input_tokens\` and **inclusive** \`output_tokens\` containing \`reasoning_output_tokens\`. Anthropic's Claude Code logs report **disjoint** \`input_tokens\` covering fresh uncached input alone, plus \`cache_read_input_tokens\` and \`cache_creation_input_tokens\` across 5-minute and 1-hour time-to-live (\`TTL\`) buckets. Adding OpenAI's \`input_tokens\` and \`cached_input_tokens\` double-counts every cache hit. Omitting Anthropic's \`cache_read_input_tokens\` drops over \`98%\` of the context window.

> **Note (Prompt cache TTLs):** Providers bill cached context prefixes at 2.5% to 10% of fresh input rates, while charging a write premium to seed the cache. Anthropic splits cache creation into 5-minute (1.25x fresh input) and 1-hour (2.0x fresh input) time-to-live tiers.

Once tokens are normalized into four mutually exclusive buckets (\`input\`, \`cache_read\`, \`cache_write\`, and \`output\`), cache state dominates agentic cost. In interactive chat, most input tokens are fresh. In coding loops over one repository, \`95%\` to \`99%\` of input tokens are cached prefix reads:

- **214-turn Buildlog (\`2,400,007,615\` inclusive input tokens):** \`2,342,009,995\` (\`97.58%\`) were cache reads (\`98.52%\` in Claude Code, \`98.51%\` in Codex, and \`96.18%\` in Antigravity).
- **43.65 GB workstation archive (\`trail_usage\`):** Anthropic logs recorded \`55.14B\` cache reads (\`97.13%\`), \`1.63B\` cache writes, \`457.13M\` output tokens, and \`766,728\` fresh input tokens (\`0.00135%\`). OpenAI logs hit \`98.49%\` cache reads (\`80.37B\` vs. \`1.24B\` fresh), and Google logs hit \`94.98%\` (\`2.49B\` vs. \`131.31M\` fresh).

Cache reads cost \`2.5%\` to \`10%\` of fresh input, whereas output tokens cost \`5x\` fresh input. Trail expresses every call in **fuel** (\`1 fuel = $0.01 USD\`) using standard text rates from Anomaly's open-source [\`models.dev\`](https://models.dev) catalog (\`models.dev/2026-12-06/standard-text-v1\`). One \`110,000\`-token call (\`100k\` in plus \`10k\` out) costs **\`11 F\` (\`$0.11\`)** warm on \`gpt-6.2-sol\` and **\`22 F\` (\`$0.22\`)** warm on \`claude-opus-5-5\`. Cold input raises \`claude-opus-5-5\` to **\`60 F\` (\`$0.60\`)**. Seeding a 5-minute cache on \`gpt-6.2-astra\` or \`claude-fable-5-2\` reaches **\`140 F\` (\`$1.40\`)**, or \`200 F\` on 1-hour TTL.

Exporting Vapor's \`214\`-turn Buildlog from the \`43.65 GB\` ledger (\`0.604s\` into [\`buildlog/trail.cache.json\`](https://github.com/vaportown/vaportown/commit/166f9be)) exposed a sharp inversion across harnesses. Priced work across \`9,642\` of \`10,945\` calls totaled **\`87,752.90 F\` (\`$877.53\`)**. Codex processed \`905.96M\` tokens (\`43\` parent turns plus \`1,563\` worker calls), \`1.67x\` Claude Code's \`544.06M\`, yet burned \`43.7%\` less fuel (**\`19,249.12 F\` / \`$192.49\`**). Nine deep Claude Code turns burned **\`34,201.84 F\` (\`$342.02\`)**, matching \`162\` Antigravity turns at **\`34,301.94 F\` (\`$343.02\`)**. Wave 12, a four-turn multi-agent sprint in \`/buildlog\`, burned \`19,942.47 F\` (\`$199.42\`), led by one \`426\`-call Claude turn at \`7,764.58 F\` (\`$77.65\`). Across \`87\` parent turns shipping \`152\` merged pull requests, parent fuel measured \`p50 = 193.56 F\` (\`$1.94\`) and \`p90 = 1,160.52 F\` (\`$11.61\`).

> **Note (Scoped Buildlog projection):** \`trail export --format buildlog --scope manifest.json\` exports numeric token, fuel, and tool-timing aggregates only for approved public prompt IDs. In \`vaportown\`, \`isBuildlogTrailCapture\` verifies the manifest SHA-256 digest and rejects any unexpected field.

## Defining fuel and measuring subscription subsidies

A dollar-denominated unit stays reproducible only when tomorrow's price cuts do not rewrite last month's history. Trail pairs immutable per-call token counters with a dated reference rate card. Historical receipts keep their standard text API value regardless of private enterprise discounts or plan changes.

Trail defines three constants in [\`trail/pricing.py\`](https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/pricing.py) (\`vaportown/vapor-trail\` tag \`v0.1.1\`): \`1 fuel (F) = $0.01 USD\` and \`1 fuel = 1,000,000 microfuel\` (\`SCALE = 1_000_000\`). Rates are pinned to \`BASIS = "models.dev/2026-12-06/standard-text-v1"\` in \`trail/rates.json\`, using Python \`decimal.Decimal\` with \`ROUND_HALF_UP\`. \`trail/rates.json\` records the SHA-256 digest (\`0b41ca664ee6410b45e1bb47706c0d4e0c7144d502ed0367e93fd5c890876e3e\`) of the decompressed \`models.dev/api.json\` catalog inside \`reference/models.dev-2026-12-06.json.gz\`.

> **Note (Integer microfuel):** IEEE-754 binary floats cannot represent \`$0.01\` or \`$0.10\` without rounding drift across hundreds of thousands of calls. Storing integer microfuel (\`10^-8 USD\`, or one-millionth of a cent) keeps SQLite \`SUM()\` queries associative and exact up to 92 billion dollars.

In \`trail/pricing.py\`, \`price_call(row)\` prices mutually exclusive token buckets and returns \`None\` whenever a log lacks evidence for an exact standard-rate figure:

\`\`\`python
${CODE_PRICING_PY}
\`\`\`

Two refusal rules in \`price_call\` block silent guesswork. First, Antigravity appends effort settings to model IDs; \`-medium\` variants map to base rates while keeping raw IDs on receipts, whereas unverified \`-high\` suffixes return \`None\`. Second, if a legacy log records only a cumulative \`total_delta\` across a \`100K\`, \`200K\`, or \`272K\` context cliff, \`price_call\` returns \`None\` instead of guessing. Every \`trail fuel\` report prints \`priced_calls\` beside total \`calls\` so coverage gaps remain explicit.

> **Note (Long-context pricing cliffs):** Several frontier models double input and cache-read prices once a single request exceeds 100K, 200K, or 272K context tokens. When a log records only a multi-call cumulative delta across that threshold, single-request size is unrecoverable, so Trail returns \`None\`.

With per-call fuel pinned to a public rate card, subscription percentage bars become measurable in dollars. Bundled in [\`trail/benchmarks.json\`](https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/benchmarks.json), SemiAnalysis's December 3, 2026 study measured full-utilization monthly ceilings across \`$200\` tiers:

| Subscription tier ($200/mo) | Model | Monthly API ceiling | Fuel equivalent | Fee multiple | Constraint note |
| --- | --- | ---: | ---: | ---: | --- |
| \`Claude Ultra\` | \`claude-opus-5-5\` | \`$11,726\` | \`1,172,600 F\` | \`58.63x\` | Full 5h and weekly utilization |
| \`Claude Ultra\` | \`claude-fable-5-2\` | \`$2,460\` | \`246,000 F\` | \`12.30x\` | Separate \`0.50\` weekly share cap |
| \`Google AI Ultra 20x\` | \`gemini-4-neon\` | \`$10,436\` | \`1,043,600 F\` | \`52.18x\` | Full-utilization Neon ceiling |
| \`Google AI Ultra 20x\` | \`gemini-4-carbon\` | \`$3,477\` | \`347,700 F\` | \`17.39x\` | 3.0x lower dollar ceiling than Neon |
| \`ChatGPT Pro 200\` | \`gpt-6.2-sol\` | \`$4,484\` | \`448,400 F\` | \`22.42x\` | Cut ~25% from \`$5,980\` on Nov 26 |
| \`ChatGPT Pro 200\` | \`gpt-6.2-astra\` | \`$3,538\` | \`353,800 F\` | \`17.69x\` | Higher rate exhausts weekly bar faster |

Published ceilings show continuous saturation; \`trail fuel --account ALIAS --month 2026-12 --fee 200\` measures the multiple **you** realized (\`observed_value_per_fee\` in [\`trail/tasks.py\`](https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/tasks.py#L93-L95)). Native quota endpoints often emit broad labels like \`"pro"\` or \`"ultra"\` (\`BENCHMARK_FAMILIES\` in [\`trail/plans.py\`](https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/plans.py)). Running \`trail plan --account sample --provider openai --sku 'ChatGPT Pro 200' --at 1800000000\` records a dated SKU confirmation that retires as \`"superseded"\` if a later meter disagrees.

> **Note (Superseded plan confirmations):** Native quota endpoints often report broad family strings such as \`"pro"\` or \`"ultra"\` instead of the billed tier. Confirming \`"ChatGPT Pro 200"\` via \`trail plan\` binds benchmarks from that timestamp forward and flips to \`"superseded"\` if a later meter disagrees.

## One unified transcript without double-counting or storing prompts

Local coding harnesses write verbose JSONL append logs designed for crash recovery, not cost accounting. One twenty-minute debugging run can scatter megabytes of file diffs, streaming partial counts, and duplicated subagent histories across multiple directories.

Designing Trail's compact exchange projection started with an audit of Letta AI's \`@letta-ai/trajectory\` (Apache-2.0) and Atuin Threads (MIT). That audit settled a strict ordering rule: Trail must extract native per-call token counters before stripping system wrappers or discarding tool output bodies.

> **Note (Why text length cannot price calls):** Tools like Letta's \`@letta-ai/trajectory\` and Atuin Threads inspired Trail's compact exchange model. However, character counts on normalized transcripts cannot reconstruct provider bills because normalization strips system wrappers, drops reasoning tokens, and truncates multi-megabyte tool outputs.

Scanning \`~/.codex\`, \`~/.claude/projects\`, \`~/.gemini/antigravity-cli/brain\`, and isolated profile directories without following symlinks (\`followlinks=False\`), [\`trail/parser.py\`](https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/parser.py) and [\`trail/index.py\`](https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/index.py) pass raw JSONL events through four stages:

1. **Wrapper strip and inbound-mail quarantine:** \`INJECTED\` strips \`AGENTS.md\` preambles, \`<system-reminder>\` blocks, compaction summaries, and \`isMeta\` / \`isCompactSummary\` / \`isSynthetic\` events so harness glue never counts as human prompts. \`MAIL\` and \`MAIL_PATH\` quarantine inbound email tool calls, mail paths, and RFC 822 headers by setting \`blocked = 1\` and zeroing text metadata.
2. **Subagent fork-history guard:** Multi-agent runs duplicate history across parent and worker logs. In Trail's December 6 build session (\`01a249ea\`), Codex subagents \`Tesla\`, \`Locke\`, and \`Boole\` each inherited a fresh-timestamped copy of the parent transcript. Trail ignores copied pre-fork rows in Codex children and skips \`isSidechain\` rows in Claude parent files in favor of \`subagents/agent-*.jsonl\`.
3. **Monotonic streaming UPSERT and receipt priority:** Streaming responses emit multiple partial rows per \`call_id\`. SQLite \`UPSERT\` (\`INSERT ... ON CONFLICT(src, call_id) DO UPDATE\`) updates a call in place only when all four token buckets increase monotonically. Above \`calls\`, the \`trail_usage\` SQL view prefers per-response \`receipt\` rows over cumulative \`total_delta\` or \`last_call\` records.
4. **Active-source election and sweep-line tool timing:** When one session exists in both \`sessions/\` and \`archived_sessions/\`, Trail sets \`active = 1\` only on the copy with the most \`complete_rows\`. For parallel tool calls, Trail computes both \`summed_tool_ms\` and \`overlapping_tool_union_ms\` via a sweep-line pass (sorting start and end timestamps to merge overlapping intervals).

> **Note (Forked rollout prefixes):** When Codex spawns a subagent, the child rollout file copies parent events up to \`subagent_history_start_ordinal\` with new wall-clock timestamps. Trail sets \`guarded = True\` until \`thread_settings_applied\` matches the child's own thread ID, preventing N-fold parent token inflation.

Across our \`43.65 GB\` workstation archive (\`7,808\` JSONL files and \`8,989,511\` rows, with \`4\` truncated rows skipped), the sieve reconciles \`99,104\` exchanges and \`933,936\` deduplicated calls. Trail prices \`399,711\` calls (\`141.61B\` disjoint tokens) at **\`3,697,651.68 F\` (\`$36,976.52\`)** while leaving \`528,981\` older \`openai/unknown\` calls explicitly unpriced.

The SQLite ledger lives at \`~/.local/share/vapor-trail/trail.sqlite3\` (mode \`0600\`, \`application_id = 0x54524C31\` \`"TRL1"\`, \`user_version = 5\`). By default, \`prompt\` and \`final\` stay \`NULL\`, storing **zero bytes of prompt or assistant text** on disk. Running \`trail show EXCHANGE_ID --include-text\` re-parses one matching JSONL file into an ephemeral \`:memory:\` SQLite database and discards it on exit. Incremental \`trail sync\` runs resume from per-file byte offsets guarded by dual 256-byte SHA-256 content anchors (\`LINE_LIMIT = 16 MiB\`).

> **Note (Dual 256-byte SHA-256 anchors):** Log files can rotate, truncate, or copy across directories between sync runs. Trail records byte cursor plus 256-byte SHA-256 digests at byte 0 and \`cursor - 256\`, re-parsing from zero only when an anchor changes.

## Three quota forecast states and six bugs caught

Converting past transcripts into fuel solves historical accounting, whereas live session routing needs to know when an active \`0–100%\` meter will run dry. Because vendors change burn multipliers unannounced, [\`trail/quota.py\`](https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/quota.py) learns each bucket's empirical fuel capacity from timestamped meter readings over a 28-day window (\`HISTORY = 28 * 86400\`).

Flat readings accumulate until a bucket moves by at least \`2\` percentage points (\`delta >= 2\`), splitting across resets, plan changes, or 24-hour gaps. Walk-forward validation (testing each forecast solely on spans recorded before that moment) checks every span \`i >= 3\` against \`prior = ratios[max(0, i - 30) : i]\`. A bucket qualifies to answer \`fit: "yes" | "no"\` only when \`held_out >= 3\`, \`interval_coverage >= 0.60\` across the P10–P90 cone (the 10th-to-90th percentile pace band), and \`unexplained_delta <= 0.25 * total_delta\`.

> **Note (Gram-Schmidt collinearity guard):** Fitting separate drawdown weights for fresh input, cache read, cache write, and output fails when 98.5% of every turn is cache reads. Trail orthogonalizes the four token columns via Gram-Schmidt and rejects per-class weights whenever any residual norm falls below 5%.

In [\`trail/calibration.py\`](https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/calibration.py), Trail also tests nonnegative least squares (fitting non-negative per-token weights so no bucket predicts negative burn) on single-model histories of \`>= 12\` spans. Whenever collinearity or held-out error on the final third fails to beat the median fuel-rate baseline, Trail falls back to fuel-rate forecasting.

On desktop and terminal views ([Vapor.app \`v0.10.3\`](https://github.com/vaportown/vapor-mac/commit/87d8d70ef0205392eed766178443983551baf766) in \`Sources/VaporMacCore/TrailRunways.swift\` and \`vapor tui\` in [\`vapor\` \`v0.6.2\`](https://github.com/vaportown/vapor/commit/5cfb573a09e3b7ed791a3022c47115370decb477)), forecasts map to three UI states:

1. **Hours range (\`reset_first == false\`):** \`"Trail · Weekly quota had 1–4.5h left at the last observed pace."\` (\`vapor tui\`: \`"weekly meter · 1.0–4.5h at recent pace"\`).
2. **Reset before exhaustion (\`hours[0] >= (resetsAt - observedAt) / 3600\`):** \`"Trail · Primary quota should reset before it runs out."\` (\`vapor tui\`: \`"primary meter resets before projected exhaustion"\`).
3. **Unavailable (\`< 3\` spans \`>= 2pp\`, meter older than \`15m\` in UI / \`1h\` in Trail, or conflicting readings):** \`"Trail estimate unavailable"\` (\`vapor tui\`: \`"runway unknown"\`).

In \`TrailRunways.swift\`, \`Vapor\` stores meter usage in integer basis points, where \`10,000\` equals \`100.00%\` used. The guard \`window.used < 10_000 || runway.hours == [0, 0]\` rejects non-zero runway on exhausted accounts:

\`\`\`swift
${CODE_SWIFT_RUNWAYS}
\`\`\`

Wiring Trail across four repositories against \`43.65 GB\` of live logs surfaced six production bugs during the December 6 build:

- **Global Antigravity meter bleed (\`vapor\` \`5cfb573\`):** \`vapord\` (Vapor's local background service) copied global \`agy usage --json\` onto inactive accounts and merged \`max(groups)\` across group switches. Trail restricted meters to the verified active payer and emitted named \`group-<id>\` buckets.
- **Antigravity effort suffixes (\`vapor-trail\` \`pricing.py:28-32\`):** Live transcripts logged \`gemini-4-neon-medium\` and \`gemini-4-carbon-medium\`, missing exact \`models.dev\` keys until base-rate normalization was added while keeping raw strings on receipts.
- **SQLite \`LEFT JOIN\` materializing 43.65 GB (\`vapor-trail\` \`4eb53c1\`):** \`trail estimate\` joined tasks to \`trail_usage\` via \`LEFT JOIN\`, materializing \`8.99M\` rows even with zero matching tasks. Fetching usage in \`400\`-ID \`IN (...)\` batches dropped the 41-test suite to \`0.283s\`.
- **Ambiguous \`"pro"\` plan strings (\`vapor-trail\` \`4eb53c1\`):** Native meters reported \`"pro"\`, which could not separate \`$20\` tiers from \`ChatGPT Pro 200\`, motivating dated \`trail plan\` SKU confirmations with \`"superseded"\` retirement.
- **Live quota exhaustion mid-verification:** Mid-way through verifying \`vapord\` pool runway, all four Claude seats and the active Codex seat on the workstation hit \`100%\` weekly usage. That live state exercised the \`window.used < 10_000 || runway.hours == [0, 0]\` boundary before release.
- **Linux \`vapord\` binary size ceiling (\`vapor\` \`5cfb573\`):** Adding Trail HTTP and CLI endpoints pushed stripped Linux \`vapord\` to \`4.19 MiB\` against an enforced \`4.00 MiB\` CI ceiling. Routing JSON parsing through concrete helpers cut \`338\` duplicate \`serde_json\` specializations and shrank \`vapord\` to \`3.88 MiB\`.

> **Note (Monomorphization bloat in Rust):** Calling \`serde_json::from_slice::<T>\` or \`to_vec::<T>\` across dozens of generic call sites duplicates parser and serializer machine code for each type. Routing JSON decoding through concrete helper functions in \`vapord\` trimmed 338 duplicate specializations and cut the stripped Linux binary by 317 KiB.

## Measure your own machine in sixty seconds

Vapor Trail measures local CLI transcripts and recorded meter observations; three explicit limits govern its numbers:

- **Standard-service text reference basis:** Fuel values use \`models.dev/2026-12-06/standard-text-v1\` list rates instead of private enterprise discounts, priority-tier surcharges, or non-text image and audio billing.
- **Explicit unpriced history:** Pre-receipt \`openai/unknown\` logs, unverified \`-high\` effort suffixes, and cumulative \`total_delta\` spans crossing context cliffs return \`None\` and appear in \`calls - priced_calls\` instead of estimated totals.
- **Cross-surface spend outside local logs:** Web or mobile chats sharing a quota bucket without writing local CLI JSONL files surface in \`unattributed_movement_pp\` on meter spans instead of per-call fuel totals.

Download and verify \`vapor-trail.pyz\` from [\`vaportown/vapor-trail\`](https://github.com/vaportown/vapor-trail) to price your local archive (zero prompt bytes stored on disk by default at \`~/.local/share/vapor-trail/trail.sqlite3\`):

\`\`\`sh
${CODE_QUICKSTART}
\`\`\``;

export const VAPOR_TRAIL_META: BlogPostMeta = {
  slug: "measuring-ai-subscription-subsidies",
  title: "How to measure your own AI coding subscription subsidy",
  dek: "Flat-rate AI plans can deliver thousands of dollars in API tokens behind opaque percentage bars. Vapor Trail prices local Claude, Codex, and Antigravity logs in cents.",
  category: "Token economics",
  publishedAt: "2026-12-06",
  readingMinutes: 14,
  indexable: true,
  headings: [
    {
      id: "why-raw-tokens-lie",
      label: "Why raw token counts lie across vendors",
    },
    {
      id: "the-fuel-unit",
      label: "Defining fuel and measuring subscription subsidies",
    },
    {
      id: "unified-transcript-sieve",
      label: "One unified transcript without double-counting or storing prompts",
    },
    {
      id: "forecasting-quota-runway",
      label: "Three quota forecast states and six bugs caught",
    },
    {
      id: "measure-your-own",
      label: "Measure your own machine in sixty seconds",
    },
  ],
  highlights: [
    "11 F ($0.11) to 140 F ($1.40) across identical 110k-token turns",
    "87,752.90 F ($877.53) priced across 214 Buildlog turns (97.58% cached)",
    "43.65 GB workstation archive reconciled with 0 B prompt text on disk",
    "Walk-forward P10–P90 quota runway in Vapor.app v0.10.3 & vapor tui",
  ],
  review: {
    author: "Vapor Engineering",
    reviewer: "Gemini 4 Carbon adversarial economics & SQLite review",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-06",
  },
};

export const VAPOR_TRAIL_POST: BlogPostDocument = {
  ...VAPOR_TRAIL_META,
  markdownBody: VAPOR_TRAIL_MARKDOWN_BODY,
  renderBody: () => (
    <>
      <p>
        Thursday afternoon arrives, and your coding session halts on a{" "}
        <code>100% weekly limit</code> banner. Opening your local session folder
        reveals hundreds of millions of logged tokens that look like four
        thousand dollars at API list prices. Yet <code>97.6%</code> of those
        input tokens were cached prefix reads, repeated streaming snapshots of
        one response, or parent transcripts copied into subagent logs.
      </p>

      <p>
        Vendor percentage bars obscure the other side of the bill too. On
        December 3, 2026, semiconductor and AI research firm{" "}
        <a
          href="https://x.com/SemiAnalysis_/status/2128294227326926985"
          target="_blank"
          rel="noreferrer"
        >
          SemiAnalysis
        </a>{" "}
        measured full-utilization monthly ceilings across <code>$200</code>{" "}
        individual subscriptions. Depending on model choice, one{" "}
        <code>$200</code> seat delivered <code>$2,460</code> (
        <code>12.30x</code>) to <code>$11,726</code> (<code>58.63x</code>) in
        API value. Days earlier on November 26, OpenAI cut{" "}
        <code>ChatGPT Pro 200</code> capacity on <code>gpt-6.2-sol</code> from{" "}
        <code>$5,980</code> to <code>$4,484</code> (roughly <code>25%</code>)
        behind the same <code>0–100%</code> bar. In December, OpenAI also merged
        ChatGPT web, mobile, and Codex CLI limits so phone chats drain terminal
        headroom.
      </p>

      <p>
        We built{" "}
        <a
          href="https://github.com/vaportown/vapor-trail"
          target="_blank"
          rel="noreferrer"
        >
          Vapor Trail
        </a>{" "}
        (<code>vaportown/vapor-trail</code>) to price local transcripts from
        Claude Code, OpenAI Codex, and Google&rsquo;s Antigravity coding CLI in
        cents. Trail ships as <code>vapor-trail.pyz</code>, an{" "}
        <code>MIT</code>-licensed single-file Python 3.9+ archive (
        <code>zipapp</code>) requiring zero third-party packages. It also powers
        quota runway estimates inside{" "}
        <a
          href="https://github.com/vaportown/vapor"
          target="_blank"
          rel="noreferrer"
        >
          Vapor
        </a>
        ,{" "}
        <a
          href="https://github.com/vaportown/vapor-mac"
          target="_blank"
          rel="noreferrer"
        >
          Vapor.app
        </a>
        , and <a href="/buildlog">/buildlog</a>.
      </p>

      <TakeawayCard
        id="trail-takeaway"
        title="Pricing local agent logs in cents exposes what token totals and percentage bars hide."
        items={[
          <>
            <strong>12.7x cache spread:</strong> One <code>110,000</code>-token
            step costs <code>$0.11</code> warm on <code>gpt-6.2-sol</code>{" "}
            versus <code>$1.40</code> seeding cache.
          </>,
          <>
            <strong>Personal multiple:</strong> Divide monthly priced usage by
            your subscription fee to catch silent re-metering.
          </>,
          <>
            <strong>Zero-text ledger:</strong> SQLite deduplicates streaming and
            subagent calls with zero prompt bytes stored.
          </>,
        ]}
      />

      <SectionHeading id="why-raw-tokens-lie">
        Why raw token counts lie across vendors
      </SectionHeading>

      <p>
        Summing <code>input_tokens + output_tokens</code> across local harness
        logs fails before any pricing table enters the picture. Anthropic,
        OpenAI, and Google do not even define <code>input_tokens</code> with the
        same algebra.
      </p>

      <ProseWithNote
        note={
          <MarginNote id="note-prompt-cache" term="Prompt cache TTLs" number={1}>
            Providers bill cached context prefixes at 2.5% to 10% of fresh input
            rates, while charging a write premium to seed the cache. Anthropic
            splits cache creation into 5-minute (1.25x fresh input) and 1-hour
            (2.0x fresh input) time-to-live tiers.
          </MarginNote>
        }
      >
        <p>
          In{" "}
          <a
            href="https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/parser.py#L123-L140"
            target="_blank"
            rel="noreferrer"
          >
            <code>trail/parser.py</code>
          </a>{" "}
          (lines 123 to 140), OpenAI&rsquo;s Codex logs report{" "}
          <strong>inclusive</strong> <code>input_tokens</code> containing{" "}
          <code>cached_input_tokens</code> and <strong>inclusive</strong>{" "}
          <code>output_tokens</code> containing{" "}
          <code>reasoning_output_tokens</code>. Anthropic&rsquo;s Claude Code
          logs report <strong>disjoint</strong> <code>input_tokens</code>{" "}
          covering fresh uncached input alone, plus{" "}
          <code>cache_read_input_tokens</code> and{" "}
          <code>cache_creation_input_tokens</code> across{" "}
          <MarginTerm noteId="note-prompt-cache" number={1}>
            5-minute and 1-hour time-to-live (<code>TTL</code>) buckets
          </MarginTerm>
          . Adding OpenAI&rsquo;s <code>input_tokens</code> and{" "}
          <code>cached_input_tokens</code> double-counts every cache hit.
          Omitting Anthropic&rsquo;s <code>cache_read_input_tokens</code> drops
          over <code>98%</code> of the context window.
        </p>
      </ProseWithNote>

      <p>
        Once tokens are normalized into four mutually exclusive buckets (
        <code>input</code>, <code>cache_read</code>, <code>cache_write</code>,
        and <code>output</code>), cache state dominates agentic cost. In
        interactive chat, most input tokens are fresh. In coding loops over one
        repository, <code>95%</code> to <code>99%</code> of input tokens are
        cached prefix reads:
      </p>

      <ul>
        <li>
          <strong>
            214-turn Buildlog (<code>2,400,007,615</code> inclusive input
            tokens):
          </strong>{" "}
          <code>2,342,009,995</code> (<code>97.58%</code>) were cache reads (
          <code>98.52%</code> in Claude Code, <code>98.51%</code> in Codex, and{" "}
          <code>96.18%</code> in Antigravity).
        </li>
        <li>
          <strong>
            43.65 GB workstation archive (<code>trail_usage</code>):
          </strong>{" "}
          Anthropic logs recorded <code>55.14B</code> cache reads (
          <code>97.13%</code>), <code>1.63B</code> cache writes,{" "}
          <code>457.13M</code> output tokens, and <code>766,728</code> fresh
          input tokens (<code>0.00135%</code>). OpenAI logs hit{" "}
          <code>98.49%</code> cache reads (<code>80.37B</code> vs.{" "}
          <code>1.24B</code> fresh), and Google logs hit <code>94.98%</code> (
          <code>2.49B</code> vs. <code>131.31M</code> fresh).
        </li>
      </ul>

      <p>
        Cache reads cost <code>2.5%</code> to <code>10%</code> of fresh input,
        whereas output tokens cost <code>5x</code> fresh input. Trail expresses
        every call in <strong>fuel</strong> (<code>1 fuel = $0.01 USD</code>)
        using standard text rates from Anomaly&rsquo;s open-source{" "}
        <a href="https://models.dev" target="_blank" rel="noreferrer">
          <code>models.dev</code>
        </a>{" "}
        catalog (<code>models.dev/2026-12-06/standard-text-v1</code>). One{" "}
        <code>110,000</code>-token call (<code>100k</code> in plus{" "}
        <code>10k</code> out) costs{" "}
        <strong>
          <code>11 F</code> (<code>$0.11</code>)
        </strong>{" "}
        warm on <code>gpt-6.2-sol</code> and{" "}
        <strong>
          <code>22 F</code> (<code>$0.22</code>)
        </strong>{" "}
        warm on <code>claude-opus-5-5</code>. Cold input raises{" "}
        <code>claude-opus-5-5</code> to{" "}
        <strong>
          <code>60 F</code> (<code>$0.60</code>)
        </strong>
        . Seeding a 5-minute cache on <code>gpt-6.2-astra</code> or{" "}
        <code>claude-fable-5-2</code> reaches{" "}
        <strong>
          <code>140 F</code> (<code>$1.40</code>)
        </strong>
        , or <code>200 F</code> on 1-hour TTL.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="note-buildlog-scope"
            term="Scoped Buildlog projection"
            number={2}
          >
            <code>trail export --format buildlog --scope manifest.json</code>{" "}
            exports numeric token, fuel, and tool-timing aggregates only for
            approved public prompt IDs. In <code>vaportown</code>,{" "}
            <code>isBuildlogTrailCapture</code> verifies the manifest SHA-256
            digest and rejects any unexpected field.
          </MarginNote>
        }
      >
        <p>
          Exporting Vapor&rsquo;s <code>214</code>-turn{" "}
          <MarginTerm noteId="note-buildlog-scope" number={2}>
            scoped Buildlog capture
          </MarginTerm>{" "}
          from the <code>43.65 GB</code> ledger (<code>0.604s</code> into{" "}
          <a
            href="https://github.com/vaportown/vaportown/commit/166f9be"
            target="_blank"
            rel="noreferrer"
          >
            <code>buildlog/trail.cache.json</code>
          </a>
          ) exposed a sharp inversion across harnesses. Priced work across{" "}
          <code>9,642</code> of <code>10,945</code> calls totaled{" "}
          <strong>
            <code>87,752.90 F</code> (<code>$877.53</code>)
          </strong>
          . Codex processed <code>905.96M</code> tokens (<code>43</code> parent
          turns plus <code>1,563</code> worker calls), <code>1.67x</code> Claude
          Code&rsquo;s <code>544.06M</code>, yet burned <code>43.7%</code> less
          fuel (
          <strong>
            <code>19,249.12 F</code> / <code>$192.49</code>
          </strong>
          ). Nine deep Claude Code turns burned{" "}
          <strong>
            <code>34,201.84 F</code> (<code>$342.02</code>)
          </strong>
          , matching <code>162</code> Antigravity turns at{" "}
          <strong>
            <code>34,301.94 F</code> (<code>$343.02</code>)
          </strong>
          . Wave 12, a four-turn multi-agent sprint in <code>/buildlog</code>,
          burned <code>19,942.47 F</code> (<code>$199.42</code>), led by one{" "}
          <code>426</code>-call Claude turn at <code>7,764.58 F</code> (
          <code>$77.65</code>). Across <code>87</code> parent turns shipping{" "}
          <code>152</code> merged pull requests, parent fuel measured{" "}
          <code>p50 = 193.56 F</code> (<code>$1.94</code>) and{" "}
          <code>p90 = 1,160.52 F</code> (<code>$11.61</code>).
        </p>
      </ProseWithNote>

      <TokenToFuelPrismFigure />

      <SectionHeading id="the-fuel-unit">
        Defining fuel and measuring subscription subsidies
      </SectionHeading>

      <p>
        A dollar-denominated unit stays reproducible only when tomorrow&rsquo;s
        price cuts do not rewrite last month&rsquo;s history. Trail pairs
        immutable per-call token counters with a dated reference rate card.
        Historical receipts keep their standard text API value regardless of
        private enterprise discounts or plan changes.
      </p>

      <ProseWithNote
        note={
          <MarginNote id="note-microfuel" term="Integer microfuel" number={3}>
            IEEE-754 binary floats cannot represent <code>$0.01</code> or{" "}
            <code>$0.10</code> without rounding drift across hundreds of
            thousands of calls. Storing integer microfuel (
            <code>10^-8 USD</code>, or one-millionth of a cent) keeps SQLite{" "}
            <code>SUM()</code> queries associative and exact up to 92 billion
            dollars.
          </MarginNote>
        }
      >
        <p>
          Trail defines three constants in{" "}
          <a
            href="https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/pricing.py"
            target="_blank"
            rel="noreferrer"
          >
            <code>trail/pricing.py</code>
          </a>{" "}
          (<code>vaportown/vapor-trail</code> tag <code>v0.1.1</code>):{" "}
          <code>1 fuel (F) = $0.01 USD</code> and{" "}
          <MarginTerm noteId="note-microfuel" number={3}>
            <code>1 fuel = 1,000,000 microfuel</code>
          </MarginTerm>{" "}
          (<code>SCALE = 1_000_000</code>). Rates are pinned to{" "}
          <code>BASIS = &quot;models.dev/2026-12-06/standard-text-v1&quot;</code>{" "}
          in <code>trail/rates.json</code>, using Python{" "}
          <code>decimal.Decimal</code> with <code>ROUND_HALF_UP</code>.{" "}
          <code>trail/rates.json</code> records the SHA-256 digest (
          <code>
            0b41ca664ee6410b45e1bb47706c0d4e0c7144d502ed0367e93fd5c890876e3e
          </code>
          ) of the decompressed <code>models.dev/api.json</code> catalog inside{" "}
          <code>reference/models.dev-2026-12-06.json.gz</code>.
        </p>
      </ProseWithNote>

      <p>
        In <code>trail/pricing.py</code>, <code>price_call(row)</code> prices
        mutually exclusive token buckets and returns <code>None</code> whenever
        a log lacks evidence for an exact standard-rate figure:
      </p>

      <CodeBlock
        lang="python"
        title="trail/pricing.py (vaportown/vapor-trail v0.1.1)"
        code={CODE_PRICING_PY}
      />

      <ProseWithNote
        note={
          <MarginNote
            id="note-context-cliff"
            term="Long-context pricing cliffs"
            number={4}
          >
            Several frontier models double input and cache-read prices once a
            single request exceeds 100K, 200K, or 272K context tokens. When a
            log records only a multi-call cumulative delta across that
            threshold, single-request size is unrecoverable, so Trail returns{" "}
            <code>None</code>.
          </MarginNote>
        }
      >
        <p>
          Two refusal rules in <code>price_call</code> block silent guesswork.
          First, Antigravity appends effort settings to model IDs;{" "}
          <code>-medium</code> variants map to base rates while keeping raw IDs
          on receipts, whereas unverified <code>-high</code> suffixes return{" "}
          <code>None</code>. Second, if a legacy log records only a cumulative{" "}
          <code>total_delta</code> across{" "}
          <MarginTerm noteId="note-context-cliff" number={4}>
            a <code>100K</code>, <code>200K</code>, or <code>272K</code> context
            cliff
          </MarginTerm>
          , <code>price_call</code> returns <code>None</code> instead of
          guessing. Every <code>trail fuel</code> report prints{" "}
          <code>priced_calls</code> beside total <code>calls</code> so coverage
          gaps remain explicit.
        </p>
      </ProseWithNote>

      <p>
        With per-call fuel pinned to a public rate card, subscription percentage
        bars become measurable in dollars. Bundled in{" "}
        <a
          href="https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/benchmarks.json"
          target="_blank"
          rel="noreferrer"
        >
          <code>trail/benchmarks.json</code>
        </a>
        , SemiAnalysis&rsquo;s December 3, 2026 study measured full-utilization
        monthly ceilings across <code>$200</code> tiers:
      </p>

      <TufteScrollTable>
        <table className="vb-table">
          <thead>
            <tr>
              <th>Subscription tier ($200/mo)</th>
              <th>Model</th>
              <th className="vb-num">Monthly API ceiling</th>
              <th className="vb-num">Fuel equivalent</th>
              <th className="vb-num">Fee multiple</th>
              <th>Constraint note</th>
            </tr>
          </thead>
          <tbody>
            {SEMIANALYSIS_TABLE_ROWS.map((row) => (
              <tr key={`${row.plan}-${row.model}`}>
                <td>
                  <code>{row.plan}</code>
                </td>
                <td>
                  <code>{row.model}</code>
                </td>
                <td className="vb-num">{row.monthlyUsd}</td>
                <td className="vb-num">{row.fuelEquiv}</td>
                <td
                  className="vb-num"
                  style={{ fontWeight: 700, color: "var(--vb-rust-ink)" }}
                >
                  {row.multiple}
                </td>
                <td style={{ color: "var(--vb-muted)" }}>{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TufteScrollTable>

      <ProseWithNote
        note={
          <MarginNote
            id="note-sku-superseded"
            term="Superseded plan confirmations"
            number={5}
          >
            Native quota endpoints often report broad family strings such as{" "}
            <code>&quot;pro&quot;</code> or <code>&quot;ultra&quot;</code>{" "}
            instead of the billed tier. Confirming{" "}
            <code>&quot;ChatGPT Pro 200&quot;</code> via <code>trail plan</code>{" "}
            binds benchmarks from that timestamp forward and flips to{" "}
            <code>&quot;superseded&quot;</code> if a later meter disagrees.
          </MarginNote>
        }
      >
        <p>
          Published ceilings show continuous saturation;{" "}
          <code>trail fuel --account ALIAS --month 2026-12 --fee 200</code>{" "}
          measures the multiple <strong>you</strong> realized (
          <code>observed_value_per_fee</code> in{" "}
          <a
            href="https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/tasks.py#L93-L95"
            target="_blank"
            rel="noreferrer"
          >
            <code>trail/tasks.py</code>
          </a>
          ). Native quota endpoints often emit broad labels like{" "}
          <code>&quot;pro&quot;</code> or <code>&quot;ultra&quot;</code> (
          <code>BENCHMARK_FAMILIES</code> in{" "}
          <a
            href="https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/plans.py"
            target="_blank"
            rel="noreferrer"
          >
            <code>trail/plans.py</code>
          </a>
          ). Running{" "}
          <code>
            trail plan --account sample --provider openai --sku &apos;ChatGPT
            Pro 200&apos; --at 1800000000
          </code>{" "}
          records{" "}
          <MarginTerm noteId="note-sku-superseded" number={5}>
            a dated SKU confirmation
          </MarginTerm>{" "}
          that retires as <code>&quot;superseded&quot;</code> if a later meter
          disagrees.
        </p>
      </ProseWithNote>

      <SectionHeading id="unified-transcript-sieve">
        One unified transcript without double-counting or storing prompts
      </SectionHeading>

      <p>
        Local coding harnesses write verbose JSONL append logs designed for
        crash recovery, not cost accounting. One twenty-minute debugging run can
        scatter megabytes of file diffs, streaming partial counts, and
        duplicated subagent histories across multiple directories.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="note-trajectory-limits"
            term="Why text length cannot price calls"
            number={6}
          >
            Tools like Letta&rsquo;s <code>@letta-ai/trajectory</code> and Atuin
            Threads inspired Trail&rsquo;s compact exchange model. However,
            character counts on normalized transcripts cannot reconstruct
            provider bills because normalization strips system wrappers, drops
            reasoning tokens, and truncates multi-megabyte tool outputs.
          </MarginNote>
        }
      >
        <p>
          Designing Trail&rsquo;s compact exchange projection started with an
          audit of{" "}
          <MarginTerm noteId="note-trajectory-limits" number={6}>
            Letta AI&rsquo;s <code>@letta-ai/trajectory</code> (Apache-2.0) and
            Atuin Threads (MIT)
          </MarginTerm>
          . That audit settled a strict ordering rule: Trail must extract native
          per-call token counters before stripping system wrappers or discarding
          tool output bodies.
        </p>
      </ProseWithNote>

      <p>
        Scanning <code>~/.codex</code>, <code>~/.claude/projects</code>,{" "}
        <code>~/.gemini/antigravity-cli/brain</code>, and isolated profile
        directories without following symlinks (<code>followlinks=False</code>),{" "}
        <a
          href="https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/parser.py"
          target="_blank"
          rel="noreferrer"
        >
          <code>trail/parser.py</code>
        </a>{" "}
        and{" "}
        <a
          href="https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/index.py"
          target="_blank"
          rel="noreferrer"
        >
          <code>trail/index.py</code>
        </a>{" "}
        pass raw JSONL events through four stages:
      </p>

      <ol>
        <li>
          <strong>Wrapper strip and inbound-mail quarantine:</strong>{" "}
          <code>INJECTED</code> strips <code>AGENTS.md</code> preambles,{" "}
          <code>&lt;system-reminder&gt;</code> blocks, compaction summaries, and{" "}
          <code>isMeta</code> / <code>isCompactSummary</code> /{" "}
          <code>isSynthetic</code> events so harness glue never counts as human
          prompts. <code>MAIL</code> and <code>MAIL_PATH</code> quarantine
          inbound email tool calls, mail paths, and RFC 822 headers by setting{" "}
          <code>blocked = 1</code> and zeroing text metadata.
        </li>
        <li>
          <strong>Subagent fork-history guard:</strong> Multi-agent runs
          duplicate history across parent and worker logs. In Trail&rsquo;s
          December 6 build session (<code>01a249ea</code>), Codex subagents{" "}
          <code>Tesla</code>, <code>Locke</code>, and <code>Boole</code> each
          inherited a fresh-timestamped copy of the parent transcript. Trail
          ignores copied pre-fork rows in Codex children and skips{" "}
          <code>isSidechain</code> rows in Claude parent files in favor of{" "}
          <code>subagents/agent-*.jsonl</code>.
        </li>
        <li>
          <strong>Monotonic streaming UPSERT and receipt priority:</strong>{" "}
          Streaming responses emit multiple partial rows per{" "}
          <code>call_id</code>. SQLite <code>UPSERT</code> (
          <code>INSERT ... ON CONFLICT(src, call_id) DO UPDATE</code>) updates a
          call in place only when all four token buckets increase monotonically.
          Above <code>calls</code>, the <code>trail_usage</code> SQL view
          prefers per-response <code>receipt</code> rows over cumulative{" "}
          <code>total_delta</code> or <code>last_call</code> records.
        </li>
        <li>
          <strong>
            Active-source election and sweep-line tool timing:
          </strong>{" "}
          When one session exists in both <code>sessions/</code> and{" "}
          <code>archived_sessions/</code>, Trail sets <code>active = 1</code>{" "}
          only on the copy with the most <code>complete_rows</code>. For
          parallel tool calls, Trail computes both <code>summed_tool_ms</code>{" "}
          and <code>overlapping_tool_union_ms</code> via a sweep-line pass
          (sorting start and end timestamps to merge overlapping intervals).
        </li>
      </ol>

      <ProseWithNote
        note={
          <MarginNote
            id="note-fork-ordinal"
            term="Forked rollout prefixes"
            number={7}
          >
            When Codex spawns a subagent, the child rollout file copies parent
            events up to <code>subagent_history_start_ordinal</code> with new
            wall-clock timestamps. Trail sets <code>guarded = True</code> until{" "}
            <code>thread_settings_applied</code> matches the child&rsquo;s own
            thread ID, preventing N-fold parent token inflation.
          </MarginNote>
        }
      >
        <p>
          Across our <code>43.65 GB</code> workstation archive (
          <code>7,808</code> JSONL files and <code>8,989,511</code> rows, with{" "}
          <code>4</code> truncated rows skipped),{" "}
          <MarginTerm noteId="note-fork-ordinal" number={7}>
            this fork-aware reconciliation
          </MarginTerm>{" "}
          reconciles <code>99,104</code> exchanges and <code>933,936</code>{" "}
          deduplicated calls. Trail prices <code>399,711</code> calls (
          <code>141.61B</code> disjoint tokens) at{" "}
          <strong>
            <code>3,697,651.68 F</code> (<code>$36,976.52</code>)
          </strong>{" "}
          while leaving <code>528,981</code> older <code>openai/unknown</code>{" "}
          calls explicitly unpriced.
        </p>
      </ProseWithNote>

      <TranscriptSieveFigure />

      <ProseWithNote
        note={
          <MarginNote
            id="note-sqlite-anchors"
            term="Dual 256-byte SHA-256 anchors"
            number={8}
          >
            Log files can rotate, truncate, or copy across directories between
            sync runs. Trail records byte cursor plus 256-byte SHA-256 digests
            at byte 0 and <code>cursor - 256</code>, re-parsing from zero only
            when an anchor changes.
          </MarginNote>
        }
      >
        <p>
          The SQLite ledger lives at{" "}
          <code>~/.local/share/vapor-trail/trail.sqlite3</code> (mode{" "}
          <code>0600</code>, <code>application_id = 0x54524C31</code>{" "}
          <code>&quot;TRL1&quot;</code>, <code>user_version = 5</code>). By
          default, <code>prompt</code> and <code>final</code> stay{" "}
          <code>NULL</code>, storing{" "}
          <strong>zero bytes of prompt or assistant text</strong> on disk.
          Running <code>trail show EXCHANGE_ID --include-text</code> re-parses
          one matching JSONL file into an ephemeral <code>:memory:</code> SQLite
          database and discards it on exit. Incremental <code>trail sync</code>{" "}
          runs resume from per-file byte offsets guarded by{" "}
          <MarginTerm noteId="note-sqlite-anchors" number={8}>
            dual 256-byte SHA-256 content anchors
          </MarginTerm>{" "}
          (<code>LINE_LIMIT = 16 MiB</code>).
        </p>
      </ProseWithNote>

      <SectionHeading id="forecasting-quota-runway">
        Three quota forecast states and six bugs caught
      </SectionHeading>

      <p>
        Converting past transcripts into fuel solves historical accounting,
        whereas live session routing needs to know when an active{" "}
        <code>0–100%</code> meter will run dry. Because vendors change burn
        multipliers unannounced,{" "}
        <a
          href="https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/quota.py"
          target="_blank"
          rel="noreferrer"
        >
          <code>trail/quota.py</code>
        </a>{" "}
        learns each bucket&rsquo;s empirical fuel capacity from timestamped
        meter readings over a 28-day window (<code>HISTORY = 28 * 86400</code>).
      </p>

      <p>
        Flat readings accumulate until a bucket moves by at least{" "}
        <code>2</code> percentage points (<code>delta &gt;= 2</code>), splitting
        across resets, plan changes, or 24-hour gaps. Walk-forward validation
        (testing each forecast solely on spans recorded before that moment)
        checks every span <code>i &gt;= 3</code> against{" "}
        <code>prior = ratios[max(0, i - 30) : i]</code>. A bucket qualifies to
        answer <code>fit: &quot;yes&quot; | &quot;no&quot;</code> only when{" "}
        <code>held_out &gt;= 3</code>, <code>interval_coverage &gt;= 0.60</code>{" "}
        across the P10–P90 cone (the 10th-to-90th percentile pace band), and{" "}
        <code>unexplained_delta &lt;= 0.25 * total_delta</code>.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="note-gram-schmidt"
            term="Gram-Schmidt collinearity guard"
            number={9}
          >
            Fitting separate drawdown weights for fresh input, cache read, cache
            write, and output fails when 98.5% of every turn is cache reads.
            Trail orthogonalizes the four token columns via Gram-Schmidt and
            rejects per-class weights whenever any residual norm falls below 5%.
          </MarginNote>
        }
      >
        <p>
          In{" "}
          <a
            href="https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/calibration.py"
            target="_blank"
            rel="noreferrer"
          >
            <code>trail/calibration.py</code>
          </a>
          , Trail also tests{" "}
          <MarginTerm noteId="note-gram-schmidt" number={9}>
            nonnegative least squares
          </MarginTerm>{" "}
          (fitting non-negative per-token weights so no bucket predicts negative
          burn) on single-model histories of <code>&gt;= 12</code> spans.
          Whenever collinearity or held-out error on the final third fails to
          beat the median fuel-rate baseline, Trail falls back to fuel-rate
          forecasting.
        </p>
      </ProseWithNote>

      <p>
        On desktop and terminal views (
        <a
          href="https://github.com/vaportown/vapor-mac/commit/87d8d70ef0205392eed766178443983551baf766"
          target="_blank"
          rel="noreferrer"
        >
          <code>Vapor.app</code> <code>v0.10.3</code>
        </a>{" "}
        in <code>Sources/VaporMacCore/TrailRunways.swift</code> and{" "}
        <code>vapor tui</code> in{" "}
        <a
          href="https://github.com/vaportown/vapor/commit/5cfb573a09e3b7ed791a3022c47115370decb477"
          target="_blank"
          rel="noreferrer"
        >
          <code>vapor</code> <code>v0.6.2</code>
        </a>
        ), forecasts map to three UI states:
      </p>

      <ol>
        <li>
          <strong>
            Hours range (<code>reset_first == false</code>):
          </strong>{" "}
          <code>
            &quot;Trail · Weekly quota had 1–4.5h left at the last observed
            pace.&quot;
          </code>{" "}
          (<code>vapor tui</code>:{" "}
          <code>&quot;weekly meter · 1.0–4.5h at recent pace&quot;</code>).
        </li>
        <li>
          <strong>
            Reset before exhaustion (
            <code>hours[0] &gt;= (resetsAt - observedAt) / 3600</code>):
          </strong>{" "}
          <code>
            &quot;Trail · Primary quota should reset before it runs out.&quot;
          </code>{" "}
          (<code>vapor tui</code>:{" "}
          <code>
            &quot;primary meter resets before projected exhaustion&quot;
          </code>
          ).
        </li>
        <li>
          <strong>
            Unavailable (<code>&lt; 3</code> spans <code>&gt;= 2pp</code>, meter
            older than <code>15m</code> in UI / <code>1h</code> in Trail, or
            conflicting readings):
          </strong>{" "}
          <code>&quot;Trail estimate unavailable&quot;</code> (
          <code>vapor tui</code>: <code>&quot;runway unknown&quot;</code>).
        </li>
      </ol>

      <p>
        In <code>TrailRunways.swift</code>, <code>Vapor</code> stores meter
        usage in integer basis points, where <code>10,000</code> equals{" "}
        <code>100.00%</code> used. The guard{" "}
        <code>window.used &lt; 10_000 || runway.hours == [0, 0]</code> rejects
        non-zero runway on exhausted accounts:
      </p>

      <CodeBlock
        lang="swift"
        title="Sources/VaporMacCore/TrailRunways.swift (vaportown/vapor-mac v0.10.3)"
        code={CODE_SWIFT_RUNWAYS}
      />

      <QuotaForecastStatesFigure />

      <p>
        Wiring Trail across four repositories against <code>43.65 GB</code> of
        live logs surfaced six production bugs during the December 6 build:
      </p>

      <ul>
        <li>
          <strong>
            Global Antigravity meter bleed (
            <a
              href="https://github.com/vaportown/vapor/commit/5cfb573a09e3b7ed791a3022c47115370decb477"
              target="_blank"
              rel="noreferrer"
            >
              <code>vapor</code> <code>5cfb573</code>
            </a>
            ):
          </strong>{" "}
          <code>vapord</code> (Vapor&rsquo;s local background service) copied
          global <code>agy usage --json</code> onto inactive accounts and merged{" "}
          <code>max(groups)</code> across group switches. Trail restricted
          meters to the verified active payer and emitted named{" "}
          <code>group-&lt;id&gt;</code> buckets.
        </li>
        <li>
          <strong>
            Antigravity effort suffixes (
            <a
              href="https://github.com/vaportown/vapor-trail/blob/v0.1.1/trail/pricing.py#L28-L32"
              target="_blank"
              rel="noreferrer"
            >
              <code>pricing.py:28-32</code>
            </a>
            ):
          </strong>{" "}
          Live transcripts logged <code>gemini-4-neon-medium</code> and{" "}
          <code>gemini-4-carbon-medium</code>, missing exact{" "}
          <code>models.dev</code> keys until base-rate normalization was added
          while keeping raw strings on receipts.
        </li>
        <li>
          <strong>
            SQLite <code>LEFT JOIN</code> materializing 43.65 GB (
            <a
              href="https://github.com/vaportown/vapor-trail/commit/4eb53c1da1f696e405c16e5e9e6a95518ac91686"
              target="_blank"
              rel="noreferrer"
            >
              <code>vapor-trail</code> <code>4eb53c1</code>
            </a>
            ):
          </strong>{" "}
          <code>trail estimate</code> joined tasks to <code>trail_usage</code>{" "}
          via <code>LEFT JOIN</code>, materializing <code>8.99M</code> rows even
          with zero matching tasks. Fetching usage in <code>400</code>-ID{" "}
          <code>IN (...)</code> batches dropped the 41-test suite to{" "}
          <code>0.283s</code>.
        </li>
        <li>
          <strong>
            Ambiguous <code>&quot;pro&quot;</code> plan strings (
            <code>vapor-trail</code> <code>4eb53c1</code>):
          </strong>{" "}
          Native meters reported <code>&quot;pro&quot;</code>, which could not
          separate <code>$20</code> tiers from <code>ChatGPT Pro 200</code>,
          motivating dated <code>trail plan</code> SKU confirmations with{" "}
          <code>&quot;superseded&quot;</code> retirement.
        </li>
        <li>
          <strong>Live quota exhaustion mid-verification:</strong> Mid-way
          through verifying <code>vapord</code> pool runway, all four Claude
          seats and the active Codex seat on the workstation hit{" "}
          <code>100%</code> weekly usage. That live state exercised the{" "}
          <code>window.used &lt; 10_000 || runway.hours == [0, 0]</code>{" "}
          boundary before release.
        </li>
      </ul>

      <ProseWithNote
        note={
          <MarginNote
            id="note-serde-monomorph"
            term="Monomorphization bloat in Rust"
            number={10}
          >
            Calling <code>serde_json::from_slice::&lt;T&gt;</code> or{" "}
            <code>to_vec::&lt;T&gt;</code> across dozens of generic call sites
            duplicates parser and serializer machine code for each type. Routing
            JSON decoding through concrete helper functions in{" "}
            <code>vapord</code> trimmed 338 duplicate specializations and cut
            the stripped Linux binary by 317 KiB.
          </MarginNote>
        }
      >
        <p>
          A sixth constraint hit during CI release packaging on{" "}
          <a
            href="https://github.com/vaportown/vapor/commit/5cfb573a09e3b7ed791a3022c47115370decb477"
            target="_blank"
            rel="noreferrer"
          >
            <code>vapor</code> <code>5cfb573</code>
          </a>
          . Adding Trail HTTP and CLI endpoints pushed stripped Linux{" "}
          <code>vapord</code> to <code>4.19 MiB</code> against an enforced{" "}
          <code>4.00 MiB</code> CI ceiling. Routing JSON parsing through
          concrete helpers cut{" "}
          <MarginTerm noteId="note-serde-monomorph" number={10}>
            <code>338</code> duplicate <code>serde_json</code> specializations
          </MarginTerm>{" "}
          and shrank <code>vapord</code> to <code>3.88 MiB</code>.
        </p>
      </ProseWithNote>

      <SectionHeading id="measure-your-own">
        Measure your own machine in sixty seconds
      </SectionHeading>

      <p>
        Vapor Trail measures local CLI transcripts and recorded meter
        observations; three explicit limits govern its numbers:
      </p>

      <ul>
        <li>
          <strong>Standard-service text reference basis:</strong> Fuel values
          use <code>models.dev/2026-12-06/standard-text-v1</code> list rates
          instead of private enterprise discounts, priority-tier surcharges, or
          non-text image and audio billing.
        </li>
        <li>
          <strong>Explicit unpriced history:</strong> Pre-receipt{" "}
          <code>openai/unknown</code> logs, unverified <code>-high</code> effort
          suffixes, and cumulative <code>total_delta</code> spans crossing
          context cliffs return <code>None</code> and appear in{" "}
          <code>calls - priced_calls</code> instead of estimated totals.
        </li>
        <li>
          <strong>Cross-surface spend outside local logs:</strong> Web or mobile
          chats sharing a quota bucket without writing local CLI JSONL files
          surface in <code>unattributed_movement_pp</code> on meter spans
          instead of per-call fuel totals.
        </li>
      </ul>

      <p>
        Download and verify <code>vapor-trail.pyz</code> from{" "}
        <a
          href="https://github.com/vaportown/vapor-trail"
          target="_blank"
          rel="noreferrer"
        >
          <code>vaportown/vapor-trail</code>
        </a>{" "}
        to price your local archive (zero prompt bytes stored on disk by default
        at <code>~/.local/share/vapor-trail/trail.sqlite3</code>):
      </p>

      <CodeBlock
        lang="sh"
        title="Verify vapor-trail.pyz and measure monthly subscription multiple"
        code={CODE_QUICKSTART}
      />
    </>
  ),
};

export const POST_VAPOR_TRAIL: BlogPostDocument = VAPOR_TRAIL_POST;
