import { CodeBlock } from "../../components/CodeBlock";
import {
  MarginNote,
  MarginTerm,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
} from "../../components/blog/TuftePrimitives";
import {
  CiClockAndRatchetLedger,
  RotationStateBridgeFigure,
  VerificationFunnelExplorer,
} from "../../components/blog/VerificationFigures";
import type { BlogPostDocument } from "./types";

const CODE_PROPTEST_VT = `proptest! {
    #![proptest_config(ProptestConfig::with_cases(256))]

    #[test]
    fn chunk_boundary_invariance_structured_vt_stream(
        rows in 1usize..=12,
        cols in 1usize..=40,
        max_scrollback in 0usize..=16,
        stream in vt_stream_strategy(),
        chunk_sizes in prop::collection::vec(1usize..=16, 1..=32),
    ) {
        let mut whole = VtScreen::new(rows, cols, max_scrollback);
        whole.feed(&stream);

        let mut chunked = VtScreen::new(rows, cols, max_scrollback);
        feed_in_chunks(&mut chunked, &stream, &chunk_sizes);

        assert_bounds(&whole, rows, cols, max_scrollback);
        assert_bounds(&chunked, rows, cols, max_scrollback);

        prop_assert_eq!(chunked.grid(), whole.grid());
        prop_assert_eq!(chunked.visible_lines(), whole.visible_lines());
        prop_assert_eq!(
            chunked.tail_text(rows + max_scrollback),
            whole.tail_text(rows + max_scrollback)
        );
        prop_assert_eq!(chunked.cursor(), whole.cursor());
        prop_assert_eq!(chunked.screen_epoch, whole.screen_epoch);
        prop_assert_eq!(chunked, whole);
    }
}`;

const CODE_FASTCHECK_D1 = `describe("boundary helpers PBT", () => {
  it("chunkRowsForD1 preserves exact order/elements and never exceeds 100 bound params", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer(), { minLength: 0, maxLength: 400 }),
        fc.integer({ min: 1, max: D1_MAX_BOUND_PARAMS }),
        (rows, columnsPerRow) => {
          const chunks = chunkRowsForD1(rows, columnsPerRow);
          assert.deepEqual(chunks.flat(), rows);
          for (const chunk of chunks) {
            assert.ok(chunk.length > 0, "chunks must never be empty");
            assert.ok(
              chunk.length * columnsPerRow <= D1_MAX_BOUND_PARAMS,
              \`chunk exceeded D1 bound param cap: \${chunk.length} * \${columnsPerRow}\`,
            );
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});`;

const CODE_TLA_ROTATION = `\\* Re-check original child immediately before stopping it (NoStaleOriginalStop).
\\* Only enters swapping_in_place when still_limited /\\ ~transcript_advanced /\\ ~quota_renewed.
OriginalCheckResult(still_limited, transcript_advanced, quota_renewed) ==
    /\\ phase = "confirming_original"
    /\\ pending_lease # NoLease
    /\\ last_check_still_limited' = still_limited
    /\\ last_check_transcript_advanced' = transcript_advanced
    /\\ last_check_quota_renewed' = quota_renewed
    /\\ prev_swap_epoch' = swap_epoch
    /\\ IF still_limited /\\ ~transcript_advanced /\\ ~quota_renewed /\\ swap_epoch < MaxEpoch
       THEN phase' = "swapping_in_place"
       ELSE phase' = "withdrawing"
    /\\ UNCHANGED <<
        swap_epoch, active_lease, pending_lease, next_lease_token,
        queued_prompts, delivered_prompts, all_queued_ever,
        replacement_typed, original_stopped,
        last_replacement_disposition, retired_typed_replacement
       >>

\\* Safety Invariants
NoStaleOriginalStop ==
    original_stopped =>
        (last_check_still_limited /\\ ~last_check_transcript_advanced /\\ ~last_check_quota_renewed)

KeepTypedReplacement ==
    /\\ ~retired_typed_replacement
    /\\ (replacement_typed => last_replacement_disposition # "retired")

NoLostQueuedPrompts ==
    all_queued_ever = (queued_prompts \\cup delivered_prompts)`;

const CODE_LEAN_ORACLE = `fc.assert(
  fc.property(fc.array(cleanStepArb, { minLength: 1, maxLength: 30 }), (steps) => {
    let state = createEmptyAuthState();
    let nowMs = 1_000;
    const tsOutcomes: ("OK" | "ERR")[] = [];
    const lines: string[] = [];

    for (const step of steps) {
      nowMs += step.deltaMs;
      const cmd = step.command(nowMs);
      lines.push(formatLeanCommand(cmd));
      const res = stepAuthMachine(state, cmd, DEFAULT_AUTH_POLICY);
      if (res.ok) {
        state = res.value.state;
        tsOutcomes.push("OK");
      } else {
        tsOutcomes.push("ERR");
      }
    }

    const proc = spawnSync(oraclePath, {
      input: \`\${lines.join("\\n")}\\n\`,
      encoding: "utf8",
      timeout: 5_000,
    });
    assert.equal(proc.status, 0, \`Lean oracle failed: \${proc.stderr}\`);
    const oracleOutcomes = proc.stdout
      .trim()
      .split("\\n")
      .filter((l) => l.length > 0)
      .map((l) => (l.startsWith("OK") ? "OK" : "ERR"));

    assert.deepEqual(oracleOutcomes, tsOutcomes);
  }),
  { numRuns: 40 },
);`;

const CODE_KANI_VT = `#[kani::proof]
#[kani::unwind(5)]
fn proof_arbitrary_byte_feed_invariants() {
    let rows = 2;
    let cols = 2;
    let max_scrollback = 1;

    let mut screen = VtScreen::new(rows, cols, max_scrollback);
    let bytes: [u8; 2] = kani::any();
    let prev_epoch = screen.screen_epoch;
    screen.feed(&bytes);

    assert!(screen.screen_epoch >= prev_epoch);
    assert_invariants(&screen, rows, cols, max_scrollback);
}

#[kani::proof]
#[kani::unwind(5)]
fn proof_csi_cursor_moves_and_erases_invariants() {
    let rows = 2;
    let cols = 3;
    let max_scrollback = 2;

    let mut screen = VtScreen::new(rows, cols, max_scrollback);
    screen.feed_byte(b'X');

    let p0: u16 = kani::any();
    let p1: u16 = kani::any();
    let final_idx: u8 = kani::any();
    kani::assume(final_idx < 13);
    let final_byte = [
        b'A', b'B', b'C', b'D', b'E', b'F', b'G', b'd', b'H', b'f', b'J', b'K', b'm',
    ][usize::from(final_idx)];

    screen.csi.reset();
    screen.csi.params[0] = p0;
    screen.csi.params[1] = p1;
    screen.csi.param_count = 2;

    let prev_epoch = screen.screen_epoch;
    screen.dispatch_csi(final_byte);

    assert!(screen.screen_epoch >= prev_epoch);
    assert_invariants(&screen, rows, cols, max_scrollback);
}`;

const CODE_RUN_LOCALLY = `# 1. TLA+ trace validator + TLC model checking (in vaportown/vapor)
# Place tla2tools.jar at ~/.local/share/tla2tools.jar or set TLA2TOOLS_JAR (auto-cached in CI)
cd vapor && bash specs/check.sh

# 2. 20,000-tick 3-host deterministic simulation (in vaportown/vapor)
cd vapor && cargo test -p vapor-sim --release

# 3. Zero-Mathlib Lean 4 theorems + CLI differential oracle (in vaportown/vaportown)
cd vaportown && (cd specs/lean && lake build) && npm run test:pbt`;

const VERIFICATION_MARKDOWN_BODY = `When a coding agent writes both a feature and its three example unit tests, both share the model's blind spots. The pull request turns green, and the bug ships anyway. A double-clicked button charges twice, a mobile tab drops offline edits on wake, or a batch insert crashes on row 101.

That risk multiplies when parallel agents merge code all day. During the 32-hour build in \`/buildlog\`, agents landed \`233\` commits across eight Vapor repositories (\`323,155\` insertions and \`54,448\` deletions, or \`7.2\` merges per hour). Across Rust, Swift, TypeScript, and SQLite, manual diff review misses rare account-handoff races and multi-byte characters split across kernel reads.

Most engineering teams skip formal verification for sound practical reasons. Heavy theorem provers stall everyday refactors, stretch CI from two minutes to forty, and leave behind academic specifications that drift away from production code within months.

Vapor treats verification as a strict wall-clock budget where every check pays for its runtime. Local Rust workspace tests finish in under five seconds, and ten-job Linux CI runs finish in \`28\` to \`40\` seconds ([vaportown #40](https://github.com/vaportown/vaportown/actions/runs/47438293082) and [vaportown #45](https://github.com/vaportown/vaportown/actions/runs/47447096335)). Unrelated UI or docs pull requests skip formal and macOS runners via path gating in \`4\` to \`7\` seconds ([vapor-browser #20](https://github.com/vaportown/vapor-browser/actions/runs/47450894611)).

> **Why this matters if you ship with AI:** You do not need a PhD or a 40-minute CI pipeline to catch agent blind spots before merge.
> - Property tests generate hundreds of randomized inputs and shrink failures to the smallest counterexample.
> - Seeded simulations replace flaky \`sleep()\` timers with virtual clocks that replay multi-device races from one integer.
> - Saving \`TLA+\`, \`Lean 4\`, and \`Kani\` for the \`5%\` of state that can lose user work keeps formal checks between two and four seconds.

## Why agent velocity breaks example-based testing

A traditional unit test checks one scenario its author pictured while writing the function. You pass \`"alice@example.com"\` into an email parser, assert it returns \`Ok\`, pass \`""\` to check the error branch, and move on. When the same engineer or agent writes both the code and the examples, neither tests an unescaped control byte or an expired account lock (lease token).

Across Vapor's 30 build targets (8 Rust crates, 12 TypeScript packages and apps, and 10 Swift/C targets across eight repositories), blind spots compound across process and machine boundaries:

- **Terminal byte streams (\`vapor-vt\`):** Inside a pseudo-terminal (\`PTY\`), kernel \`read()\` syscalls slice escape sequences and four-byte UTF-8 glyphs at arbitrary byte offsets. Meanwhile, \`vapord\` classifies whether Claude Code, Codex, or Antigravity hit a quota limit.
- **In-place session rotation (\`vapor-core\`):** When an account hits a rate limit inside Superlogical's \`Rex\` app or any macOS or Linux terminal, \`vapord\` boots a backup account in a hidden shadow PTY. Your original session stays open while quota windows reset, transcripts advance, or you type keystrokes mid-handoff.
- **Multi-device sync and leases (\`vaportown\` and \`vapor-mac\`):** Laptops sleep with active lease tokens, and plugins emit bursts of edits under skewed clocks. Phones stay offline for weeks past the server's garbage-collection watermark (the oldest sync sequence number kept before history compaction).

> **Note (PTY (pseudo-terminal)):** An operating-system byte pipe pairing a terminal app (Ghostty, iTerm2, or Superlogical's Rex) with a CLI process (\`claude\` or \`codex\`). Keystrokes flow in; text and escape codes flow out.

Instead of running one heavy tool everywhere, we route changes through a five-layer funnel. Sub-second compiler checks cover \`100%\` of targets (\`30/30\`). Exhaustive formal proofs touch roughly \`5%\` of source lines across \`5/30\` critical state and parser kernels where a single bug would kill live work or corrupt auth state.

### Summary of the 5-layer verification funnel (30 build targets across 8 repositories)

| Layer | Target & surface share | Warm clock | Primary toolchains | Explicitly banned scope |
| --- | --- | ---: | --- | --- |
| L1. Strict types & zero-I/O cores | 100% (30/30 targets) | <1s | \`tsc -b\`, \`clippy -D warnings\`, \`cargo-deny\`, \`verify-repo.sh\` | Nightly-only Rust proof compilers (Verus, Flux) |
| L2. Property tests & CLI oracles | ~68% (20/30 targets) | 2-4s | \`proptest\` (14 blocks / 10 modules), \`fast-check\` (26 suites), \`vaportown-oracle\` | Unmapped IEEE-754 float bit generators on periodic math |
| L3. Deterministic simulation (DST) | ~44% (13/30 targets) | <2s local / 19s CI | \`vapor-sim\` (\`ChaCha8Rng\`), \`tests/dst\` (4 shards), Swift \`SplitMix64\` | Real \`sleep()\` timers, OS thread races, system RNGs |
| L4. Real runtimes & \`ra\` journeys | 30% (9/30 targets) | 3.3s-17s | \`workerd\`, \`node:sqlite\`, \`ra check\`, \`ra walk\`, \`vapor doctor\` | Mocked SQL dialects; HTTP-only UI tests |
| L5. Bounded formal models & proofs | ~5% LOC (5/30 kernels) | 2s TLA+ / 3s Lean | 6 TLA+ specs, 25 Lean 4 theorems (zero Mathlib), 3 Kani harnesses | UI rendering crates (\`vapor-tui\`) and Lean's Mathlib |

## Isolating pure state cores from I/O

Formal verification and simulation share one prerequisite. You cannot exhaustively test a state machine if every branch opens a TCP socket, queries the OS clock, or spawns a child process.

Layer 1 enforces a hard architectural boundary across all eight repositories. Core packages (\`vapor-proto\`, \`vapor-core\`, \`vapor-vt\`, \`@vaportown/domain\`, and \`VaporMacCore\`) are pure state machines driven by data structs and swappable \`Clock\`, \`Rng\`, and \`Crypto\` interfaces. In \`vapor\`, \`scripts/verify-repo.sh\` fails the build if async I/O, HTTP, or PTY crates (\`tokio\`, \`axum\`, \`reqwest\`, or \`portable-pty\`) appear inside \`vapor-proto\`, \`vapor-core\`, or \`vapor-vt\` ([vapor commit 1f734b17](https://github.com/vaportown/vapor/commit/1f734b17880010cb84b2e0562cd03eb54c219495)).

Within those pure cores, we encode domain rules in ordinary Rust types:

- **Domain newtypes:** Identifiers and units use distinct single-field structs: \`LeaseToken(u64)\`, handoff counter \`SwapEpoch(u64)\`, and \`BasisPoints(u16)\`. Passing a swap epoch where a lease token is expected fails at compile time.
- **Fixed-point integer scoring:** Account pool ranking uses \`u128\` and \`i128\` fixed-point arithmetic scaled by \`SCORE_SCALE = 10^12\` instead of IEEE-754 floating-point numbers, guaranteeing deterministic sort order across architectures.

> **Note (Basis points & fixed-point math):** One basis point equals \`0.01%\`, so \`10,000\` basis points represent \`100.00%\` without decimals. Scaling scores by \`10^12\` in 128-bit integers prevents floating-point \`NaN\` bugs and rounding cycles where \`A\` beats \`B\`, \`B\` beats \`C\`, yet \`C\` beats \`A\`.

Every build target also compiles under \`tsc -b\` with strict null checks, \`cargo clippy --workspace --all-targets -- -D warnings\`, or Swift \`-warnings-as-errors\`. Turning on strict \`tsc\` gates in \`vapor-diagrams\` ([commit 31705f3c](https://github.com/vaportown/vapor-diagrams/commit/31705f3c40b5afdc0879e1111d16865f5ab628b7)) caught a nonexistent \`edges\` property that runtime JavaScript tests had missed.

Keeping runtime crates on stable Rust lets coding agents refactor structs at full speed while standalone Lean 4, TLA+, and bounded Kani suites verify core invariants externally.

> **Note (Why stable Rust):** Nightly-only Rust proof compilers (Verus, Flux, and Creusot) pin nightly \`rustc\` builds and add ghost variables (compile-time proof annotations) to structs. That extra ceremony slows ordinary edits across crates that do not need mathematical proof.

## Shrinking adversarial inputs with property tests

Property-Based Testing (PBT) replaces hand-picked input examples with universal laws paired with an automated adversary.

Instead of asserting \`parse("hello") == "hello"\`, you write a rule that holds for **every** valid input. For a terminal parser, chopping a byte stream into arbitrary slices must yield the same screen as feeding the whole buffer. Across 14 \`proptest\` blocks in 10 Rust modules and 26 \`fast-check\` suites in TypeScript, generators synthesize empty slices, emoji, control codes, \`u16::MAX\` coordinates, and 400-row SQL batches. When a generated input breaks an assertion, a **shrinker** deletes bytes and lowers integers until it isolates the smallest counterexample.

### Byte-chunk invariance and false-swap resistance in vapor-vt

When an agent runs inside a PTY, the OS kernel delivers output in unpredictable \`read()\` chunks. A three-byte UTF-8 box glyph (\`■\`), a curly apostrophe (\`’\`), or \`CSI\` and \`OSC\` escape sequences like \`\\x1b[12;34H\` and \`OSC 7501\` can split across two \`read()\` calls.

> **Note (CSI & OSC escape sequences):** In-band terminal control codes mixed into text output. \`CSI\` (\`ESC [\`) moves cursors, erases lines, and sets colors. \`OSC\` (\`ESC ]\`) updates window titles, wraps clickable \`OSC 8\` links, and emits \`OSC 7501\` agent status frames.

In \`vapor/crates/vapor-vt/tests/proptest_vt.rs\`, \`proptest\` generates composite streams mixing raw bytes, CJK text, prompt glyphs, \`CSI\` commands, and \`OSC 7501\` frames. Each stream feeds into two \`VtScreen\` instances, one whole and one sliced into cycling \`1..=16\` byte chunks:

\`\`\`rust
${CODE_PROPTEST_VT}
\`\`\`

A second suite in \`proptest_readers.rs\` prevents false account swaps. When a coding agent debugs a test or reads logs, it frequently prints quoted text containing \`Usage limit reached\`. Grepping the screen buffer for rate-limit text would rotate your account whenever an agent quoted an error log. The property suite proves two paired rules. First, every rate-limit banner fixture **is** detected when drawn at the active bottom of the terminal, confirming the generator produces real limit screens. Second, placing up to 40 rate-limit and folder-trust lines **above** a live prompt composer (\`❯ \`) never classifies the session as rate-limited.

Property generators also catch injection bugs that code reviewers overlook. In [vapor commit 45ae6cc8](https://github.com/vaportown/vapor/commit/45ae6cc8607d0825bb4bf8fbfcf3c0be127d4f17), \`proptest\` generated non-printing \`C0\` and \`C1\` control bytes (\`ESC\` \`\\x1b\`, \`BEL\` \`\\x07\`, and \`\\u{009c}\`) inside \`OSC 8\` terminal hyperlink labels. Those bytes broke out of the hyperlink escape sequence in \`vapor-tui\`, prompting \`sanitize_osc8_field\`.

### Catching Cloudflare D1's 100-parameter ceiling

Example tests miss database limits because hand-written fixtures are small. A unit test inserting three rows with ten columns binds 30 SQL parameters and passes, whereas twelve rows hit Cloudflare D1's 100-bound-parameter ceiling in production.

> **Note (Cloudflare D1 parameter cap):** Cloudflare D1 is managed edge SQLite for Workers. Each prepared SQL statement accepts at most \`100\` bound \`?\` parameters. Inserting twelve 10-column rows (\`120\` parameters) throws a runtime error unless split into chunks.

In \`vaportown/tests/pbt/boundaries-pbt.test.ts\`, \`fast-check\` checks \`chunkRowsForD1\` across 300 random batch shapes from \`0\` to \`400\` rows and \`1\` to \`100\` columns per row:

\`\`\`ts
${CODE_FASTCHECK_D1}
\`\`\`

Generator distributions matter whenever floating-point math enters a test. Default IEEE-754 \`fc.double()\` generators sample uniformly across 64-bit bit patterns instead of uniformly across the number line. Half of all IEEE-754 floats carry negative binary exponents between \`-1022\` and \`-1\`, packing half of naive bit draws into tiny fractions near \`0\`. In \`seascape-sim-pbt.test.ts\`, we map integer draws uniformly across \`[0, 1]\` so every hour of the 24-hour solar and tidal cycle receives equal testing.

Companion suites in \`sync-hlc-quota-pbt.test.ts\` check multi-device sync envelopes across forward, reversed, Fisher-Yates shuffled, and duplicated batches. Every permutation converges through HLCs, CRDTs, and monotonic fencing tokens while rejecting stale worker writes (\`fence < highFence\`).

> **Note (HLCs, CRDTs, & fencing tokens):** Hybrid Logical Clocks (\`HLCs\`) pair wall-clock milliseconds with a counter so skewed clocks preserve edit order. Conflict-Free Replicated Data Types (\`CRDTs\`) merge concurrent edits to identical state regardless of arrival order. Monotonic fencing tokens reject delayed writes carrying an older lease number.

## Collapsing multi-machine chaos into one integer seed

Property tests exercise single-process parsers and reducers, while distributed bugs hide in message **interleavings** across machines. Picture three workstations sharing eight accounts while packets drop and a laptop wakes from sleep with an expired 120-second lease. At the same moment, a backup account hits a quota wall during boot while you type mid-swap.

Testing those races with containers and \`sleep(500)\` timers yields ten-minute test suites that fail non-deterministically once a week. Deterministic Simulation Testing (DST), popularized by FoundationDB and TigerBeetle, replaces wall-clock sleeps, OS sockets, and system entropy with virtual clocks and seeded pseudo-random number generators (PRNGs).

Each runtime in Vapor pairs a virtual clock with an explicit deterministic PRNG. Rust's \`vapor-sim\` uses \`ChaCha8Rng\` and \`SimClock\` (\`AtomicU64\`), while Swift's suites (\`vapor-mac\`, \`vapor-browser\`, and \`vapor-plugin-claude-reset\`) use \`SplitMix64\`. TypeScript's \`vaportown/tests/dst/\` suites use a seeded 32-bit linear congruential generator (\`sync-multi-device-dst.test.ts\`) and \`Mulberry32\` (\`auth-dst.test.ts\`).

> **Note (Seeded PRNGs):** A pseudo-random number generator initialized from one integer (such as seed \`171\`) produces the identical number sequence everywhere. That sequence replays the same packet drops, virtual clock jumps, and byte splits on demand.

Driving every scheduling choice, packet drop, clock jump, and byte read from one integer seed buys three properties:

1. **Zero idle waiting:** Advancing a virtual clock by 31 days is one integer addition (\`clock_ms += 2_678_400_000\`). Twenty thousand multi-host ticks execute in memory in under two seconds.
2. **Omniscient invariant checks:** All simulated hosts step inside one single-threaded process, so the runner checks global invariants across every node, lease table, and terminal buffer after every tick.
3. **Single-seed replay:** When CI shard 3 fails on seed \`171\`, running \`DST_SEED=171 npm run test:dst\` locally replays the exact failure step for step in milliseconds.

In \`vapor-sim\`, \`FaultConfig::aggressive()\` models a three-host session mesh (\`mac-laptop\`, \`mac-mini\`, and \`linux-dev\`) competing over eight accounts ([vapor commit 55df16db](https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131)). Simultaneous faults inject \`18%\` RPC drops, \`15%\` \`1..180s\` clock jumps, \`22%\` replacement boot limits, \`25%\` mid-swap typing, and \`85%\` \`1..7\` byte fragmentation. Running \`100 seeds × 200 ticks\` (\`20,000\` mesh ticks) finishes in under two seconds in release builds. On \`vapor-mac\`, \`VaporMacCore\` runs a companion \`500 seeds × 50 steps = 25,000\` reducer simulation directly on Linux CI.

In \`vaportown/tests/dst/sync-multi-device-dst.test.ts\`, Mac (\`0ms\`), Linux (\`-1200ms\` skew), and iPhone (\`+950ms\` skew) clients sync through SQLite and \`UserPoolDO\` (each account's single-threaded Cloudflare Durable Object coordinator). Mid-run, the Linux client floods \`520\` \`plugin:runaway\` operations, tripping the \`500\`-op per-namespace quota while proving the Mac's \`core\` workspace edit commits unimpeded. The iPhone then disconnects for \`+31 days\` past the garbage-collection watermark, reconnects via snapshot fallback, and satisfies \`assert.deepEqual(iphoneState, macState)\`. Across \`vaportown\`, \`250\` multi-fault seeds run across four parallel Linux CI shards in \`17\` to \`21\` seconds.

## Exhausting protocol races with TLA+ and trace checks

Deterministic simulation samples thousands of paths quickly, yet random walks remain probabilistic. When a state corruption bug requires four low-probability events to fire in one exact order, \`20,000\` random ticks can miss the sequence.

TLA+ (Temporal Logic of Actions) and its model checker, TLC, work like a chess endgame tablebase for concurrent state machines. You declare state variables, atomic transitions, **safety invariants** that hold in every reachable state, and **temporal step properties** governing allowed \`x\` to \`x'\` transitions. Within small finite bounds (\`2\` queued prompts, \`3\` swap epochs, and \`4\` lease tokens), TLC checks **every reachable interleaving** and prints the shortest counterexample trace.

Across the Vapor suite, six TLA+ specifications and one finite-state depth-first explorer run in \`50ms\` to \`4s\`:

1. **\`vapor/specs/InPlaceRotation.tla\`:** Checks in-place PTY account rotation across seven phases (\`running\` through \`swapping_in_place\` and \`withdrawing\`).
2. **\`vapor/specs/PoolLease.tla\`:** Checks \`NoDoubleLease\` and \`FencingMonotonic\` so a laptop waking from sleep with stale \`token = 1\` cannot overwrite or decrement a session owned by \`token = 2\`.
3. **\`vaportown/specs/tla/AuthProtocol.tla\` and \`vaportown/specs/protocols/relay-admission.mjs\`:** Checks \`SingleUseMagicLinks\`, \`RevokedSessionNeverRotates\`, and \`PasskeyCounterMonotonic\`. The companion DFS explorer checks \`63\` Durable Object relay states in \`<50ms\`: \`38\` out-of-order Stripe billing states (\`captured >= stored\`), \`4\` pairing states, and \`21\` R2/D1 sync states.
4. **\`vapor-browser/specs/BrowserSession.tla\`:** Checks \`NoStaleRefAction\` (an agent click targeting element \`@e1\` from page snapshot version 2, \`--epoch 2\`, fails closed once navigation advances the tab to \`epoch 3\`) and \`ProfileIsolation\`.
5. **\`vapor-browser/specs/EngramExecution.tla\`:** Checks \`ConfirmedWriteSafety\` and \`NoRepeatDispatch\` (\`sends <= 1\`), holding an \`"indeterminate"\` crash fence until DOM or API \`ReadBack\` verifies whether an interrupted write landed.
6. **\`vapor-plugin-claude-reset/specs/ResetClaim.tla\`:** Checks \`JournalBeforeClick\`, proving every clicked reset was logged to disk first (\`clicked \\subseteq journal\`), alongside \`AtMostOncePerWindow\`.

### Anatomy of NoStaleOriginalStop and KeepTypedReplacement

Consider the race window during an in-place terminal swap. Child A hits a provider usage limit, so \`vapord\` leases Account B and boots Shadow Child B in a hidden PTY. Booting Child B and waiting for its prompt composer takes roughly two seconds. At \`1.9\` seconds, Child A's quota window can reset or emit delayed output, or you can type into Shadow Child B before the swap aborts.

\`InPlaceRotation.tla\` interposes a mandatory \`confirming_original\` re-check phase immediately before stopping Child A ([vapor commit 65a41845](https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31)), enforcing three safety invariants across every reachable state.

> **Note (Reading TLA+ notation):** Key TLA+ symbols here: \`/\\\` means AND, \`~\` means NOT, \`#\` means not-equal, \`=>\` means implies, \`\\subseteq\` means subset, and \`\\cup\` means union. Primed names like \`phase'\` denote the next state, and \`UNCHANGED\` holds listed variables constant.

\`\`\`text
${CODE_TLA_ROTATION}
\`\`\`

### Closing the disconnected-spec gap with validate_trace.py

The classic failure mode of TLA+ in production is the **disconnected spec**. An author checks a \`.tla\` model in January, and in March a refactor changes the Rust \`match\` arms without updating the spec. Both CI jobs stay green while live sessions break.

We close that gap with trace validation. Production Rust (\`InPlaceRotation::step\` in \`vapor-core\`) and production Swift (\`BrowserSessionLedger\` in \`vapor-browser\`) emit structured JSONL \`TraceEvent\` records (\`step\`, \`phase_before\`, \`phase_after\`, \`swap_epoch\`, \`active_lease\`, \`pending_lease\`, \`queued_count\`, and \`input\`) during simulation runs. Inside \`cargo test\` and \`swift test\`, \`specs/validate_trace.py\` replays every emitted JSONL step against the TLA+ transition guards and safety invariants. Skipping \`confirming_original\` or retiring a typed replacement in Rust fails \`validate_trace.py\` before the PR can merge.

## Proving unbounded laws in Lean 4 without Mathlib

TLC checks every state inside small finite bounds (\`MaxLeaseToken = 4\`). Arithmetic edge cases or tie-breaker bugs that surface only at \`token = 50,000\` or \`9,999\` basis points need unbounded proof.

Interactive theorem provers like **Lean 4** close that horizon by proving laws across **unbounded** types: every natural number \`Nat\`, every list length, and every basis-point tuple simultaneously. Instead of enumerating states, you write a pure functional specification and construct a mathematical proof by induction and case analysis that Lean's small kernel checks from axioms.

Across \`vapor\` and \`vaportown\`, **25 Lean 4 theorems** compile with zero \`sorry\` placeholders (Lean's keyword for an unproven assumption):

- **\`vapor/proofs/VaporProofs/Ranking.lean\` (13 theorems):** Proves that \`rankLt\` and \`rankLe\` form a consistent total order on \`RankKey\`: no account outranks itself, rankings never cycle, and every pair is comparable. Passing a non-transitive comparator into Rust's \`slice::sort_by\` can panic or produce input-order-dependent rankings. Lean also proves \`demoted_always_after_healthy\` (\`< 9,000\` basis points, or \`< 90%\` 5-hour usage, strictly outranks \`>= 9,000\` bp) and \`spare_beats_short\`.
- **\`vapor/proofs/VaporProofs/Lease.lean\` (6 theorems):** Proves \`acquire_preserves_tokensUnique\`, \`release_conserves_count\` (releasing a live token decrements active sessions by \`1\`, while releasing an expired or duplicate token is a no-op), and \`frontier_cap_preserved\`.
- **\`vaportown/specs/lean/VaporTown/Auth.lean\` (6 theorems):** Proves single-use magic links, monotonic session rotation, and passkey replay rejection across unbounded command sequences.

### Differential testing against vaportown-oracle

Where \`validate_trace.py\` connects TLA+ to Rust, a differential oracle named \`vaportown-oracle\` (\`specs/lean/Main.lean\`, built via \`lake build\`) connects our proven \`VaporTown.Auth.step\` specification directly to TypeScript.

> **Note (Lean 4 & differential oracles):** Lean 4 is both an interactive theorem prover and a compiled functional language. Compiling the proven Lean state machine into a standalone CLI binary lets property tests compare random inputs against production TypeScript step for step.

In \`vaportown/tests/pbt/auth-pbt.test.ts\`, \`fast-check\` generates 40 random command histories of up to 30 magic-link, passkey, rotation, and revocation steps each. Each run steps TypeScript \`stepAuthMachine\`, pipes the same tab-separated history to \`vaportown-oracle\` over \`stdin\`/\`stdout\`, and asserts identical outcomes:

\`\`\`ts
${CODE_LEAN_ORACLE}
\`\`\`

### Why we ban Mathlib

Lean 4 CI jobs that take ten minutes almost always spend that time fetching or compiling \`Mathlib\`, Lean's sprawling mathematics archive covering topology and Galois theory. Protocol invariants need \`Nat\`, \`Int\`, \`List\`, \`Option\`, \`simp\` (equational rewriting), and \`omega\` (Lean's built-in solver for linear integer inequalities), all of which ship in the standard toolchain. Banning \`Mathlib\` keeps cold builds around ten seconds and cached CI runs at **3 seconds** ([vaportown #45](https://github.com/vaportown/vaportown/actions/runs/47447096335)).

## Proving byte bounds in Kani and banning UI proofs

Specifications and differential oracles guard state transitions, while low-level Rust parsers face memory and arithmetic hazards inside the implementation itself: \`usize\` underflows, out-of-bounds slice indexing, and integer overflows.

Kani checks Rust code symbolically instead of testing concrete inputs one at a time. Writing \`let p0: u16 = kani::any();\` introduces an unconstrained 16-bit variable representing all \`65,536\` values simultaneously. In the harness below, \`#[kani::unwind(5)]\` bounds loop unrolling depth and \`kani::assume(final_idx < 13)\` restricts symbolic indices to the 13 valid \`CSI\` final bytes.

> **Note (Kani, CBMC, & SAT bit-blasting):** Kani lowers compiled Rust \`MIR\` (typed control-flow blocks) into \`CBMC\`, which bit-blasts integer math and slice bounds into Boolean logic circuits. A \`SAT\` solver then searches mathematically for any bit pattern that triggers a panic.

In \`vapor/crates/vapor-vt/src/screen.rs\`, three \`#[kani::proof]\` harnesses verify \`VtScreen\` on \`2×2\` and \`2×3\` grids:

\`\`\`rust
${CODE_KANI_VT}
\`\`\`

Together with \`proof_scrollback_cap_under_repeated_line_feeds\`, Kani verifies all \`65,536\` two-byte feeds and all \`65,536 × 65,536 × 13\` \`CSI\` parameter combinations (\`55.8 billion\` symbolic inputs). Across every combination, \`VtScreen\` never panics, cursor coordinates stay inside \`(rows, cols)\`, scrollback respects \`max_scrollback\`, and \`screen_epoch\` never decreases.

### Why formal tools are banned on vapor-tui

Seeing Kani verify 55 billion inputs in seconds tempts teams to mandate \`#[kani::proof]\` everywhere. Yielding to that temptation turns verification into theater.

In \`vapor/AGENTS.md\`, Kani, Lean 4, and TLA+ are **explicitly banned** on \`vapor-tui\` and UI glue. \`vapor-tui\` renders capacity gauges and sparklines via \`tiny-skia\` (\`f32\` cubic Bezier math) and pulls in transitive PNG \`DEFLATE\` encoders (\`png\` and \`flate2\`). Bit-blasting 32-bit floating-point multipliers and Huffman tables into Boolean SAT clauses exhausts solver memory without catching layout regressions. Restricting formal proofs to the \`~5%\` protocol and parser core keeps CI fast ([vapor commit b0be31a5](https://github.com/vaportown/vapor/commit/b0be31a5b94c6c5af4f860c9d2db4f1956910b96)).

## Where these five layers stop

Formal models and deterministic simulations do not prove a program free of all defects. Three explicit boundaries remain:

- **External vendor TUI changes:** \`vapor-vt\` proves chunk invariance and false-swap resistance against current Claude Code, Codex, and Antigravity terminal layouts. When a provider redesigns its rate-limit banner or trust prompt, screen classifiers require updated fixture captures.
- **Bounded model-checking horizons:** TLC checks \`InPlaceRotation.tla\` at small constants (\`MaxLeaseToken = 4\`) and Kani verifies \`VtScreen\` on \`2×2\` and \`2×3\` grids. Bugs that trigger only at larger buffer dimensions outside Lean-proven laws rely on randomized \`proptest\` and \`fast-check\` shrinking instead of exhaustive proof.
- **Adapter SQL and runtime seams:** Proving a pure state machine in \`@vaportown/domain\` or \`vapor-core\` does not prove a SQL query in \`@vaportown/db\` binds columns in order. Layer 4 exists specifically to test \`workerd\` (Cloudflare's open-source Workers runtime) and \`node:sqlite\` migrations without mocks.

## Ratcheting CI clocks and rendered visual journeys

Passing every state invariant leaves open visual and performance regressions. Unreadable muted text on warm paper, colliding icons on a \`320px\` phone, or a client bundle creeping from \`112 kB\` to \`350 kB\` all slip past unit tests.

Layer 4 and repository-wide \`budgets.json\` manifests close that loop:

- **Rendered visual journeys with \`ra\`:** \`ra check\` and \`ra walk\` boot browser viewports from \`1440px\` desktops down to \`320px\` phones, open menus, and measure WCAG contrast and horizontal overflow (\`scrollWidth <= innerWidth\`). In [vaportown commit dbeecddf](https://github.com/vaportown/vaportown/commit/dbeecddf8869b6dff5c255c53eada06a60041cad), \`ra check\` caught narrow-screen glyph overlap and low-contrast code comments after unit tests passed. On macOS, [vapor-mac commit c540614f](https://github.com/vaportown/vapor-mac/commit/c540614f5ed7d567da78522bf82fb76533d0dd94) pairs \`vapor doctor --json\` with offscreen native scenarios. CI also runs a negative-control meta-test (\`--legacy-menu-buttons\`) asserting that \`ra\` fails when injected with a known low-contrast button.
- **Parallel CI clocks under 40 seconds:** On [vaportown #45](https://github.com/vaportown/vaportown/actions/runs/47447096335), ten Linux x86_64 jobs run concurrently and finish in \`40s\` wall-clock (\`28s\` on [vaportown #40](https://github.com/vaportown/vaportown/actions/runs/47438293082)). TLA+ (\`2s\`) and Lean 4 (\`3s\`) finish well inside the four DST shards (\`17s\` to \`21s\`) and static build (\`36s\`). Unrelated PRs skip formal and macOS runners via path gating in \`4s\` of job runtime ([vapor-browser #20](https://github.com/vaportown/vapor-browser/actions/runs/47450894611)).
- **Enforced \`budgets.json\` ratchets:** Latency, throughput, and binary limits in \`budgets.json\` fail CI on regression. The \`6 µs\` \`route_dispatch\` p99 ceiling ratcheted down three times from \`50 µs\` ([vapor commit b6d2dabc](https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57)). When an optimization leaves more than \`20%\` headroom, the budget runner prints a ratchet hint so the bound tightens. Raising any ceiling when a new subsystem lands requires an explicit, reviewed diff to \`budgets.json\`.

### Enforced budget ratchets across Vapor CI

| Metric | Runner & sample denominator | Gate | Initial | Enforced | Measured | Receipt |
| --- | --- | --- | ---: | ---: | ---: | --- |
| Web client gzip bundle | Vite prod · Linux x86_64 CI | ceiling | 350 kB | <= 130 kB | 112.74 kB | [vaportown 9e02c838](https://github.com/vaportown/vaportown/commit/9e02c8386fc65c572bc89906fae38d82db955fff) |
| Router \`route_dispatch\` p99 | Linux x86_64 release · n = 100 sessions | ceiling | 50 µs | <= 6 µs | 2.6-3.6 µs | [vapor b6d2dabc](https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57) |
| \`vapor-vt\` ANSI throughput | Linux x86_64 release · mixed UTF-8/CSI | floor | 50 MB/s | >= 130 MB/s | 170 MB/s | [vapor b6d2dabc](https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57) |
| Stripped \`vapor\` CLI binary | Linux x86_64 thin-LTO (2.31 MB macOS) | ceiling | 5.0 MB | <= 3.5 MB | 2.64 MB | [vapor b6d2dabc](https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57) |
| \`VaporMacCore\` reducer p99 | Linux x86_64 Swift · n = 1,000 events | ceiling | 250 µs | <= 35 µs | 7.29 µs | [vapor-mac 2fc84676](https://github.com/vaportown/vapor-mac/commit/2fc846769d7a69f321737716b8e20523f93ccafa) |
| \`vapor-browser\` warm XCTest | macOS arm64 CI · Foundation core suite | ceiling | 15.0 s | <= 6.0 s | 3.34 s | [vapor-browser 8283ba14](https://github.com/vaportown/vapor-browser/commit/8283ba141cfe80db5538fa92c42b488200029de8) |

Every specification, trace validator, Lean proof, and simulation suite above runs locally from a fresh checkout without cloud credentials:

\`\`\`bash
${CODE_RUN_LOCALLY}
\`\`\``;

export const POST_VERIFICATION: BlogPostDocument = {
  slug: "formal-verification-and-testing",
  title: "How we verify seven agent commits an hour in 40 seconds of CI",
  dek: "At seven merges an hour across eight repositories, manual diff review misses race conditions. A five-layer funnel from types to TLA+ catches them in 40 seconds.",
  category: "Verification",
  publishedAt: "2026-12-06",
  readingMinutes: 14,
  indexable: true,
  headings: [
    {
      id: "why-velocity-breaks-manual-qa",
      label: "Why velocity breaks example tests",
    },
    {
      id: "zero-io-cores-and-types",
      label: "Pure state cores & types",
    },
    {
      id: "property-based-testing",
      label: "Property-based testing",
    },
    {
      id: "deterministic-simulation",
      label: "Deterministic simulation",
    },
    {
      id: "tla-model-checking",
      label: "TLA+ & trace checks",
    },
    {
      id: "lean-proofs-and-oracles",
      label: "Lean 4 without Mathlib",
    },
    {
      id: "kani-and-scope-bans",
      label: "Kani & UI proof bans",
    },
    {
      id: "where-these-layers-stop",
      label: "Where these layers stop",
    },
    {
      id: "ratchets-and-visual-journeys",
      label: "CI clocks & ratchets",
    },
  ],
  highlights: [
    "6 TLA+ specs + JSONL trace validation across Rust and Swift",
    "25 zero-sorry, zero-Mathlib Lean 4 theorems built in 3 seconds",
    "20,000-tick 3-host deterministic simulation in under 2 seconds",
    "28–40s full Linux CI clock with enforced latency and size ratchets",
  ],
  review: {
    author: "Vapor Engineering",
    reviewer: "Gemini 4 Carbon adversarial verification review",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-06",
  },
  markdownBody: VERIFICATION_MARKDOWN_BODY,
  renderBody: () => (
    <>
      <p>
        When a coding agent writes both a feature and its three example unit
        tests, both share the model's blind spots. The pull request turns green,
        and the bug ships anyway. A double-clicked button charges twice, a
        mobile tab drops offline edits on wake, or a batch insert crashes on row
        101.
      </p>
      <p>
        That risk multiplies when parallel agents merge code all day. During the
        32-hour build in <a href="/buildlog">/buildlog</a>, agents landed{" "}
        <code>233</code> commits across eight Vapor repositories (
        <code>323,155</code> insertions and <code>54,448</code> deletions, or{" "}
        <code>7.2</code> merges per hour). Across Rust, Swift, TypeScript, and
        SQLite, manual diff review misses rare account-handoff races and
        multi-byte characters split across kernel reads.
      </p>
      <p>
        Most engineering teams skip formal verification for sound practical
        reasons. Heavy theorem provers stall everyday refactors, stretch CI from
        two minutes to forty, and leave behind academic specifications that
        drift away from production code within months.
      </p>
      <p>
        Vapor treats verification as a strict wall-clock budget where every
        check pays for its runtime. Local Rust workspace tests finish in under
        five seconds, and ten-job Linux CI runs finish in <code>28</code> to{" "}
        <code>40</code> seconds (
        <a
          href="https://github.com/vaportown/vaportown/actions/runs/47438293082"
          target="_blank"
          rel="noreferrer"
        >
          vaportown #40
        </a>{" "}
        and{" "}
        <a
          href="https://github.com/vaportown/vaportown/actions/runs/47447096335"
          target="_blank"
          rel="noreferrer"
        >
          vaportown #45
        </a>
        ). Unrelated UI or docs pull requests skip formal and macOS runners via
        path gating in <code>4</code> to <code>7</code> seconds (
        <a
          href="https://github.com/vaportown/vapor-browser/actions/runs/47450894611"
          target="_blank"
          rel="noreferrer"
        >
          vapor-browser #20
        </a>
        ).
      </p>

      <TakeawayCard
        id="takeaway-verification"
        title="You do not need a PhD or a 40-minute CI pipeline to catch agent blind spots before merge."
        items={[
          <>
            Property tests generate hundreds of randomized inputs and shrink
            failures to the smallest counterexample.
          </>,
          <>
            Seeded simulations replace flaky <code>sleep()</code> timers with
            virtual clocks that replay multi-device races from one integer.
          </>,
          <>
            Saving <code>TLA+</code>, <code>Lean 4</code>, and <code>Kani</code>{" "}
            for the <code>5%</code> of state that can lose user work keeps
            formal checks between two and four seconds.
          </>,
        ]}
      />

      <SectionHeading id="why-velocity-breaks-manual-qa">
        Why agent velocity breaks example-based testing
      </SectionHeading>
      <p>
        A traditional unit test checks one scenario its author pictured while
        writing the function. You pass <code>"alice@example.com"</code> into an
        email parser, assert it returns <code>Ok</code>, pass <code>""</code> to
        check the error branch, and move on. When the same engineer or agent writes both the code and the
        examples, neither tests an unescaped control byte or an expired account
        lock (lease token).
      </p>
      <p>
        Across Vapor's 30 build targets (8 Rust crates, 12 TypeScript packages
        and apps, and 10 Swift/C targets across eight repositories), blind spots
        compound across process and machine boundaries:
      </p>

      <ProseWithNote
        note={
          <MarginNote id="mn-pty" term="PTY (pseudo-terminal)" number={1}>
            An operating-system byte pipe pairing a terminal app (Ghostty,
            iTerm2, or Superlogical's Rex) with a CLI process (
            <code>claude</code> or <code>codex</code>). Keystrokes flow in; text
            and escape codes flow out.
          </MarginNote>
        }
      >
        <ul>
          <li>
            <strong>Terminal byte streams (<code>vapor-vt</code>):</strong>{" "}
            Inside a{" "}
            <MarginTerm noteId="mn-pty" number={1}>
              pseudo-terminal (<code>PTY</code>)
            </MarginTerm>
            , kernel <code>read()</code> syscalls slice escape sequences and
            four-byte UTF-8 glyphs at arbitrary byte offsets. Meanwhile,{" "}
            <code>vapord</code> classifies whether Claude Code, Codex, or
            Antigravity hit a quota limit.
          </li>
          <li>
            <strong>In-place session rotation (<code>vapor-core</code>):</strong>{" "}
            When an account hits a rate limit inside Superlogical's{" "}
            <code>Rex</code> app or any macOS or Linux terminal,{" "}
            <code>vapord</code> boots a backup account in a hidden shadow PTY.
            Your original session stays open while quota windows reset,
            transcripts advance, or you type keystrokes mid-handoff.
          </li>
          <li>
            <strong>
              Multi-device sync and leases (<code>vaportown</code> and{" "}
              <code>vapor-mac</code>):
            </strong>{" "}
            Laptops sleep with active lease tokens, and plugins emit bursts of
            edits under skewed clocks. Phones stay offline for weeks past the
            server's garbage-collection watermark (the oldest sync sequence
            number kept before history compaction).
          </li>
        </ul>
      </ProseWithNote>

      <p>
        Instead of running one heavy tool everywhere, we route changes through a
        five-layer funnel. Sub-second compiler checks cover <code>100%</code> of
        targets (<code>30/30</code>). Exhaustive formal proofs touch roughly{" "}
        <code>5%</code> of source lines across <code>5/30</code> critical state
        and parser kernels where a single bug would kill live work or corrupt
        auth state.
      </p>

      <VerificationFunnelExplorer />

      <SectionHeading id="zero-io-cores-and-types">
        Isolating pure state cores from I/O
      </SectionHeading>
      <p>
        Formal verification and simulation share one prerequisite. You cannot
        exhaustively test a state machine if every branch opens a TCP socket,
        queries the OS clock, or spawns a child process.
      </p>
      <p>
        Layer 1 enforces a hard architectural boundary across all eight
        repositories. Core packages (<code>vapor-proto</code>,{" "}
        <code>vapor-core</code>, <code>vapor-vt</code>,{" "}
        <code>@vaportown/domain</code>, and <code>VaporMacCore</code>) are pure
        state machines driven by data structs and swappable <code>Clock</code>,{" "}
        <code>Rng</code>, and <code>Crypto</code> interfaces. In{" "}
        <code>vapor</code>, <code>scripts/verify-repo.sh</code> fails the build
        if async I/O, HTTP, or PTY crates (<code>tokio</code>,{" "}
        <code>axum</code>, <code>reqwest</code>, or <code>portable-pty</code>)
        appear inside <code>vapor-proto</code>, <code>vapor-core</code>, or{" "}
        <code>vapor-vt</code> (
        <a
          href="https://github.com/vaportown/vapor/commit/1f734b17880010cb84b2e0562cd03eb54c219495"
          target="_blank"
          rel="noreferrer"
        >
          vapor commit 1f734b17
        </a>
        ).
      </p>
      <p>
        Within those pure cores, we encode domain rules in ordinary Rust types:
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-bps"
            term="Basis points & fixed-point math"
            number={2}
          >
            One basis point equals <code>0.01%</code>, so <code>10,000</code>{" "}
            basis points represent <code>100.00%</code> without decimals.
            Scaling scores by <code>10^12</code> in 128-bit integers prevents
            floating-point <code>NaN</code> bugs and rounding cycles where{" "}
            <code>A</code> beats <code>B</code>, <code>B</code> beats{" "}
            <code>C</code>, yet <code>C</code> beats <code>A</code>.
          </MarginNote>
        }
      >
        <ul>
          <li>
            <strong>Domain newtypes:</strong> Identifiers and units use distinct
            single-field structs: <code>LeaseToken(u64)</code>, handoff counter{" "}
            <code>SwapEpoch(u64)</code>, and{" "}
            <MarginTerm noteId="mn-bps" number={2}>
              <code>BasisPoints(u16)</code>
            </MarginTerm>
            . Passing a swap epoch where a lease token is expected fails at
            compile time.
          </li>
          <li>
            <strong>Fixed-point integer scoring:</strong> Account pool ranking
            uses <code>u128</code> and <code>i128</code> fixed-point arithmetic
            scaled by <code>SCORE_SCALE = 10^12</code> instead of IEEE-754
            floating-point numbers, guaranteeing deterministic sort order across
            architectures.
          </li>
        </ul>
      </ProseWithNote>

      <p>
        Every build target also compiles under <code>tsc -b</code> with strict
        null checks,{" "}
        <code>cargo clippy --workspace --all-targets -- -D warnings</code>, or
        Swift <code>-warnings-as-errors</code>. Turning on strict{" "}
        <code>tsc</code> gates in <code>vapor-diagrams</code> (
        <a
          href="https://github.com/vaportown/vapor-diagrams/commit/31705f3c40b5afdc0879e1111d16865f5ab628b7"
          target="_blank"
          rel="noreferrer"
        >
          commit 31705f3c
        </a>
        ) caught a nonexistent <code>edges</code> property that runtime
        JavaScript tests had missed.
      </p>

      <ProseWithNote
        note={
          <MarginNote id="mn-rust-ghost" term="Why stable Rust" number={3}>
            Nightly-only Rust proof compilers (Verus, Flux, and Creusot) pin
            nightly <code>rustc</code> builds and add ghost variables
            (compile-time proof annotations) to structs. That extra ceremony
            slows ordinary edits across crates that do not need mathematical
            proof.
          </MarginNote>
        }
      >
        <p>
          Keeping runtime crates on{" "}
          <MarginTerm noteId="mn-rust-ghost" number={3}>
            stable Rust
          </MarginTerm>{" "}
          lets coding agents refactor structs at full speed while standalone
          Lean 4, TLA+, and bounded Kani suites verify core invariants
          externally.
        </p>
      </ProseWithNote>

      <SectionHeading id="property-based-testing">
        Shrinking adversarial inputs with property tests
      </SectionHeading>
      <p>
        Property-Based Testing (PBT) replaces hand-picked input examples with
        universal laws paired with an automated adversary.
      </p>
      <p>
        Instead of asserting <code>parse("hello") == "hello"</code>, you write a
        rule that holds for <strong>every</strong> valid input. For a terminal
        parser, chopping a byte stream into arbitrary slices must yield the same
        screen as feeding the whole buffer. Across 14 <code>proptest</code>{" "}
        blocks in 10 Rust modules and 26 <code>fast-check</code> suites in
        TypeScript, generators synthesize empty slices, emoji, control codes,{" "}
        <code>u16::MAX</code> coordinates, and 400-row SQL batches. When a
        generated input breaks an assertion, a <strong>shrinker</strong> deletes
        bytes and lowers integers until it isolates the smallest counterexample.
      </p>

      <h3>Byte-chunk invariance and false-swap resistance in vapor-vt</h3>
      <ProseWithNote
        note={
          <MarginNote
            id="mn-ansi-escapes"
            term="CSI & OSC escape sequences"
            number={4}
          >
            In-band terminal control codes mixed into text output.{" "}
            <code>CSI</code> (<code>ESC [</code>) moves cursors, erases lines,
            and sets colors. <code>OSC</code> (<code>ESC ]</code>) updates
            window titles, wraps clickable <code>OSC 8</code> links, and emits{" "}
            <code>OSC 7501</code> agent status frames.
          </MarginNote>
        }
      >
        <p>
          When an agent runs inside a PTY, the OS kernel delivers output in
          unpredictable <code>read()</code> chunks. A three-byte UTF-8 box glyph
          (<code>■</code>), a curly apostrophe (<code>’</code>), or{" "}
          <MarginTerm noteId="mn-ansi-escapes" number={4}>
            <code>CSI</code> and <code>OSC</code> escape sequences
          </MarginTerm>{" "}
          like <code>\x1b[12;34H</code> and <code>OSC 7501</code> can split
          across two <code>read()</code> calls.
        </p>
      </ProseWithNote>

      <p>
        In <code>vapor/crates/vapor-vt/tests/proptest_vt.rs</code>,{" "}
        <code>proptest</code> generates composite streams mixing raw bytes, CJK
        text, prompt glyphs, <code>CSI</code> commands, and{" "}
        <code>OSC 7501</code> frames. Each stream feeds into two{" "}
        <code>VtScreen</code> instances, one whole and one sliced into cycling{" "}
        <code>1..=16</code> byte chunks:
      </p>

      <CodeBlock
        lang="rust"
        title="vapor/crates/vapor-vt/tests/proptest_vt.rs"
        code={CODE_PROPTEST_VT}
      />

      <p>
        A second suite in <code>proptest_readers.rs</code> prevents false
        account swaps. When a coding agent debugs a test or reads logs, it
        frequently prints quoted text containing{" "}
        <code>Usage limit reached</code>. Grepping the screen buffer for
        rate-limit text would rotate your account whenever an agent quoted an
        error log. The property suite proves two paired rules. First, every
        rate-limit banner fixture <strong>is</strong> detected when drawn at the
        active bottom of the terminal, confirming the generator produces real
        limit screens. Second, placing up to 40 rate-limit and folder-trust
        lines <strong>above</strong> a live prompt composer (<code>❯ </code>)
        never classifies the session as rate-limited.
      </p>
      <p>
        Property generators also catch injection bugs that code reviewers
        overlook. In{" "}
        <a
          href="https://github.com/vaportown/vapor/commit/45ae6cc8607d0825bb4bf8fbfcf3c0be127d4f17"
          target="_blank"
          rel="noreferrer"
        >
          vapor commit 45ae6cc8
        </a>
        , <code>proptest</code> generated non-printing <code>C0</code> and{" "}
        <code>C1</code> control bytes (<code>ESC</code> <code>\x1b</code>,{" "}
        <code>BEL</code> <code>\x07</code>, and{" "}
        <code>\u&#123;009c&#125;</code>) inside <code>OSC 8</code> terminal
        hyperlink labels. Those bytes broke out of the hyperlink escape sequence
        in <code>vapor-tui</code>, prompting <code>sanitize_osc8_field</code>.
      </p>

      <h3>Catching Cloudflare D1's 100-parameter ceiling</h3>
      <ProseWithNote
        note={
          <MarginNote
            id="mn-d1"
            term="Cloudflare D1 parameter cap"
            number={5}
          >
            Cloudflare D1 is managed edge SQLite for Workers. Each prepared SQL
            statement accepts at most <code>100</code> bound <code>?</code>{" "}
            parameters. Inserting twelve 10-column rows (<code>120</code>{" "}
            parameters) throws a runtime error unless split into chunks.
          </MarginNote>
        }
      >
        <p>
          Example tests miss database limits because hand-written fixtures are
          small. A unit test inserting three rows with ten columns binds 30 SQL
          parameters and passes, whereas twelve rows hit{" "}
          <MarginTerm noteId="mn-d1" number={5}>
            Cloudflare D1's 100-bound-parameter ceiling
          </MarginTerm>{" "}
          in production.
        </p>
      </ProseWithNote>

      <p>
        In <code>vaportown/tests/pbt/boundaries-pbt.test.ts</code>,{" "}
        <code>fast-check</code> checks <code>chunkRowsForD1</code> across 300
        random batch shapes from <code>0</code> to <code>400</code> rows and{" "}
        <code>1</code> to <code>100</code> columns per row:
      </p>

      <CodeBlock
        lang="ts"
        title="vaportown/tests/pbt/boundaries-pbt.test.ts"
        code={CODE_FASTCHECK_D1}
      />

      <p>
        Generator distributions matter whenever floating-point math enters a
        test. Default IEEE-754 <code>fc.double()</code> generators sample
        uniformly across 64-bit bit patterns instead of uniformly across the
        number line. Half of all IEEE-754 floats carry negative binary exponents
        between <code>-1022</code> and <code>-1</code>, packing half of naive
        bit draws into tiny fractions near <code>0</code>. In{" "}
        <code>seascape-sim-pbt.test.ts</code>, we map integer draws uniformly
        across <code>[0, 1]</code> so every hour of the 24-hour solar and tidal
        cycle receives equal testing.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-hlc-crdt"
            term="HLCs, CRDTs, & fencing tokens"
            number={6}
          >
            Hybrid Logical Clocks (<code>HLCs</code>) pair wall-clock
            milliseconds with a counter so skewed clocks preserve edit order.
            Conflict-Free Replicated Data Types (<code>CRDTs</code>) merge
            concurrent edits to identical state regardless of arrival order.
            Monotonic fencing tokens reject delayed writes carrying an older
            lease number.
          </MarginNote>
        }
      >
        <p>
          Companion suites in <code>sync-hlc-quota-pbt.test.ts</code> check
          multi-device sync envelopes across forward, reversed, Fisher-Yates
          shuffled, and duplicated batches. Every permutation converges through{" "}
          <MarginTerm noteId="mn-hlc-crdt" number={6}>
            HLCs, CRDTs, and monotonic fencing tokens
          </MarginTerm>{" "}
          while rejecting stale worker writes (
          <code>fence &lt; highFence</code>).
        </p>
      </ProseWithNote>

      <SectionHeading id="deterministic-simulation">
        Collapsing multi-machine chaos into one integer seed
      </SectionHeading>
      <p>
        Property tests exercise single-process parsers and reducers, while
        distributed bugs hide in message <strong>interleavings</strong> across
        machines. Picture three workstations sharing eight accounts while
        packets drop and a laptop wakes from sleep with an expired 120-second
        lease. At the same moment, a backup account hits a quota wall during
        boot while you type mid-swap.
      </p>
      <p>
        Testing those races with containers and <code>sleep(500)</code> timers
        yields ten-minute test suites that fail non-deterministically once a
        week. Deterministic Simulation Testing (DST), popularized by
        FoundationDB and TigerBeetle, replaces wall-clock sleeps, OS sockets,
        and system entropy with virtual clocks and seeded pseudo-random number
        generators (PRNGs).
      </p>

      <ProseWithNote
        note={
          <MarginNote id="mn-prng" term="Seeded PRNGs" number={7}>
            A pseudo-random number generator initialized from one integer (such
            as seed <code>171</code>) produces the identical number sequence
            everywhere. That sequence replays the same packet drops, virtual
            clock jumps, and byte splits on demand.
          </MarginNote>
        }
      >
        <p>
          Each runtime in Vapor pairs a virtual clock with an explicit{" "}
          <MarginTerm noteId="mn-prng" number={7}>
            deterministic PRNG
          </MarginTerm>
          . Rust's <code>vapor-sim</code> uses <code>ChaCha8Rng</code> and{" "}
          <code>SimClock</code> (<code>AtomicU64</code>), while Swift's suites (
          <code>vapor-mac</code>, <code>vapor-browser</code>, and{" "}
          <code>vapor-plugin-claude-reset</code>) use <code>SplitMix64</code>.
          TypeScript's <code>vaportown/tests/dst/</code> suites use a seeded
          32-bit linear congruential generator (
          <code>sync-multi-device-dst.test.ts</code>) and{" "}
          <code>Mulberry32</code> (<code>auth-dst.test.ts</code>).
        </p>
      </ProseWithNote>

      <p>
        Driving every scheduling choice, packet drop, clock jump, and byte read
        from one integer seed buys three properties:
      </p>
      <ol>
        <li>
          <strong>Zero idle waiting:</strong> Advancing a virtual clock by 31
          days is one integer addition (<code>clock_ms += 2_678_400_000</code>).
          Twenty thousand multi-host ticks execute in memory in under two
          seconds.
        </li>
        <li>
          <strong>Omniscient invariant checks:</strong> All simulated hosts step
          inside one single-threaded process, so the runner checks global
          invariants across every node, lease table, and terminal buffer after
          every tick.
        </li>
        <li>
          <strong>Single-seed replay:</strong> When CI shard 3 fails on seed{" "}
          <code>171</code>, running <code>DST_SEED=171 npm run test:dst</code>{" "}
          locally replays the exact failure step for step in milliseconds.
        </li>
      </ol>
      <p>
        In <code>vapor-sim</code>, <code>FaultConfig::aggressive()</code> models
        a three-host session mesh (<code>mac-laptop</code>,{" "}
        <code>mac-mini</code>, and <code>linux-dev</code>) competing over eight
        accounts (
        <a
          href="https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131"
          target="_blank"
          rel="noreferrer"
        >
          vapor commit 55df16db
        </a>
        ). Simultaneous faults inject <code>18%</code> RPC drops,{" "}
        <code>15%</code> <code>1..180s</code> clock jumps, <code>22%</code>{" "}
        replacement boot limits, <code>25%</code> mid-swap typing, and{" "}
        <code>85%</code> <code>1..7</code> byte fragmentation. Running{" "}
        <code>100 seeds × 200 ticks</code> (<code>20,000</code> mesh ticks)
        finishes in under two seconds in release builds. On{" "}
        <code>vapor-mac</code>, <code>VaporMacCore</code> runs a companion{" "}
        <code>500 seeds × 50 steps = 25,000</code> reducer simulation directly
        on Linux CI.
      </p>
      <p>
        In <code>vaportown/tests/dst/sync-multi-device-dst.test.ts</code>, Mac (
        <code>0ms</code>), Linux (<code>-1200ms</code> skew), and iPhone (
        <code>+950ms</code> skew) clients sync through SQLite and{" "}
        <code>UserPoolDO</code> (each account's single-threaded Cloudflare
        Durable Object coordinator). Mid-run, the Linux client floods{" "}
        <code>520</code> <code>plugin:runaway</code> operations, tripping the{" "}
        <code>500</code>-op per-namespace quota while proving the Mac's{" "}
        <code>core</code> workspace edit commits unimpeded. The iPhone then
        disconnects for <code>+31 days</code> past the garbage-collection
        watermark, reconnects via snapshot fallback, and satisfies{" "}
        <code>assert.deepEqual(iphoneState, macState)</code>. Across{" "}
        <code>vaportown</code>, <code>250</code> multi-fault seeds run across
        four parallel Linux CI shards in <code>17</code> to <code>21</code>{" "}
        seconds.
      </p>

      <SectionHeading id="tla-model-checking">
        Exhausting protocol races with TLA+ and trace checks
      </SectionHeading>
      <p>
        Deterministic simulation samples thousands of paths quickly, yet random
        walks remain probabilistic. When a state corruption bug requires four
        low-probability events to fire in one exact order, <code>20,000</code>{" "}
        random ticks can miss the sequence.
      </p>
      <p>
        TLA+ (Temporal Logic of Actions) and its model checker, TLC, work like a
        chess endgame tablebase for concurrent state machines. You declare state
        variables, atomic transitions, <strong>safety invariants</strong> that
        hold in every reachable state, and{" "}
        <strong>temporal step properties</strong> governing allowed{" "}
        <code>x</code> to <code>x'</code> transitions. Within small finite
        bounds (<code>2</code> queued prompts, <code>3</code> swap epochs, and{" "}
        <code>4</code> lease tokens), TLC checks{" "}
        <strong>every reachable interleaving</strong> and prints the shortest
        counterexample trace.
      </p>
      <p>
        Across the Vapor suite, six TLA+ specifications and one finite-state
        depth-first explorer run in <code>50ms</code> to <code>4s</code>:
      </p>
      <ol>
        <li>
          <strong><code>vapor/specs/InPlaceRotation.tla</code>:</strong> Checks
          in-place PTY account rotation across seven phases (
          <code>running</code> through <code>swapping_in_place</code> and{" "}
          <code>withdrawing</code>).
        </li>
        <li>
          <strong><code>vapor/specs/PoolLease.tla</code>:</strong> Checks{" "}
          <code>NoDoubleLease</code> and <code>FencingMonotonic</code> so a
          laptop waking from sleep with stale <code>token = 1</code> cannot
          overwrite or decrement a session owned by <code>token = 2</code>.
        </li>
        <li>
          <strong>
            <code>vaportown/specs/tla/AuthProtocol.tla</code> and{" "}
            <code>vaportown/specs/protocols/relay-admission.mjs</code>:
          </strong>{" "}
          Checks <code>SingleUseMagicLinks</code>,{" "}
          <code>RevokedSessionNeverRotates</code>, and{" "}
          <code>PasskeyCounterMonotonic</code>. The companion DFS explorer
          checks <code>63</code> Durable Object relay states in{" "}
          <code>&lt;50ms</code>: <code>38</code> out-of-order Stripe billing
          states (<code>captured &gt;= stored</code>), <code>4</code> pairing
          states, and <code>21</code> R2/D1 sync states.
        </li>
        <li>
          <strong><code>vapor-browser/specs/BrowserSession.tla</code>:</strong>{" "}
          Checks <code>NoStaleRefAction</code> (an agent click targeting element{" "}
          <code>@e1</code> from page snapshot version 2, <code>--epoch 2</code>,
          fails closed once navigation advances the tab to <code>epoch 3</code>)
          and <code>ProfileIsolation</code>.
        </li>
        <li>
          <strong><code>vapor-browser/specs/EngramExecution.tla</code>:</strong>{" "}
          Checks <code>ConfirmedWriteSafety</code> and{" "}
          <code>NoRepeatDispatch</code> (<code>sends &lt;= 1</code>), holding an{" "}
          <code>"indeterminate"</code> crash fence until DOM or API{" "}
          <code>ReadBack</code> verifies whether an interrupted write landed.
        </li>
        <li>
          <strong>
            <code>vapor-plugin-claude-reset/specs/ResetClaim.tla</code>:
          </strong>{" "}
          Checks <code>JournalBeforeClick</code>, proving every clicked reset
          was logged to disk first (<code>clicked \subseteq journal</code>),
          alongside <code>AtMostOncePerWindow</code>.
        </li>
      </ol>

      <h3>Anatomy of NoStaleOriginalStop and KeepTypedReplacement</h3>
      <p>
        Consider the race window during an in-place terminal swap. Child A hits
        a provider usage limit, so <code>vapord</code> leases Account B and
        boots Shadow Child B in a hidden PTY. Booting Child B and waiting for
        its prompt composer takes roughly two seconds. At <code>1.9</code>{" "}
        seconds, Child A's quota window can reset or emit delayed output, or you
        can type into Shadow Child B before the swap aborts.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-tla-syntax"
            term="Reading TLA+ notation"
            number={8}
          >
            Key TLA+ symbols here: <code>/\</code> means AND, <code>~</code>{" "}
            means NOT, <code>#</code> means not-equal, <code>=&gt;</code> means
            implies, <code>\subseteq</code> means subset, and{" "}
            <code>\cup</code> means union. Primed names like{" "}
            <code>phase'</code> denote the next state, and{" "}
            <code>UNCHANGED</code> holds listed variables constant.
          </MarginNote>
        }
      >
        <p>
          <MarginTerm noteId="mn-tla-syntax" number={8}>
            <code>InPlaceRotation.tla</code>
          </MarginTerm>{" "}
          interposes a mandatory <code>confirming_original</code> re-check phase
          immediately before stopping Child A (
          <a
            href="https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31"
            target="_blank"
            rel="noreferrer"
          >
            vapor commit 65a41845
          </a>
          ), enforcing three safety invariants across every reachable state.
        </p>
      </ProseWithNote>

      <CodeBlock
        lang="text"
        title="vapor/specs/InPlaceRotation.tla"
        code={CODE_TLA_ROTATION}
      />

      <RotationStateBridgeFigure />

      <h3>Closing the disconnected-spec gap with validate_trace.py</h3>
      <p>
        The classic failure mode of TLA+ in production is the{" "}
        <strong>disconnected spec</strong>. An author checks a <code>.tla</code>{" "}
        model in January, and in March a refactor changes the Rust{" "}
        <code>match</code> arms without updating the spec. Both CI jobs stay
        green while live sessions break.
      </p>
      <p>
        We close that gap with trace validation. Production Rust (
        <code>InPlaceRotation::step</code> in <code>vapor-core</code>) and
        production Swift (<code>BrowserSessionLedger</code> in{" "}
        <code>vapor-browser</code>) emit structured JSONL{" "}
        <code>TraceEvent</code> records (<code>step</code>,{" "}
        <code>phase_before</code>, <code>phase_after</code>,{" "}
        <code>swap_epoch</code>, <code>active_lease</code>,{" "}
        <code>pending_lease</code>, <code>queued_count</code>, and{" "}
        <code>input</code>) during simulation runs. Inside{" "}
        <code>cargo test</code> and <code>swift test</code>,{" "}
        <code>specs/validate_trace.py</code> replays every emitted JSONL step
        against the TLA+ transition guards and safety invariants. Skipping{" "}
        <code>confirming_original</code> or retiring a typed replacement in Rust
        fails <code>validate_trace.py</code> before the PR can merge.
      </p>

      <SectionHeading id="lean-proofs-and-oracles">
        Proving unbounded laws in Lean 4 without Mathlib
      </SectionHeading>
      <p>
        TLC checks every state inside small finite bounds (
        <code>MaxLeaseToken = 4</code>). Arithmetic edge cases or tie-breaker
        bugs that surface only at <code>token = 50,000</code> or{" "}
        <code>9,999</code> basis points need unbounded proof.
      </p>
      <p>
        Interactive theorem provers like <strong>Lean 4</strong> close that
        horizon by proving laws across <strong>unbounded</strong> types: every
        natural number <code>Nat</code>, every list length, and every
        basis-point tuple simultaneously. Instead of enumerating states, you
        write a pure functional specification and construct a mathematical proof
        by induction and case analysis that Lean's small kernel checks from
        axioms.
      </p>
      <p>
        Across <code>vapor</code> and <code>vaportown</code>,{" "}
        <strong>25 Lean 4 theorems</strong> compile with zero{" "}
        <code>sorry</code> placeholders (Lean's keyword for an unproven
        assumption):
      </p>
      <ul>
        <li>
          <strong>
            <code>vapor/proofs/VaporProofs/Ranking.lean</code> (13 theorems):
          </strong>{" "}
          Proves that <code>rankLt</code> and <code>rankLe</code> form a
          consistent total order on <code>RankKey</code>: no account outranks
          itself, rankings never cycle, and every pair is comparable. Passing a
          non-transitive comparator into Rust's <code>slice::sort_by</code> can
          panic or produce input-order-dependent rankings. Lean also proves{" "}
          <code>demoted_always_after_healthy</code> (<code>&lt; 9,000</code>{" "}
          basis points, or <code>&lt; 90%</code> 5-hour usage, strictly outranks{" "}
          <code>&gt;= 9,000</code> bp) and <code>spare_beats_short</code>.
        </li>
        <li>
          <strong>
            <code>vapor/proofs/VaporProofs/Lease.lean</code> (6 theorems):
          </strong>{" "}
          Proves <code>acquire_preserves_tokensUnique</code>,{" "}
          <code>release_conserves_count</code> (releasing a live token
          decrements active sessions by <code>1</code>, while releasing an
          expired or duplicate token is a no-op), and{" "}
          <code>frontier_cap_preserved</code>.
        </li>
        <li>
          <strong>
            <code>vaportown/specs/lean/VaporTown/Auth.lean</code> (6 theorems):
          </strong>{" "}
          Proves single-use magic links, monotonic session rotation, and passkey
          replay rejection across unbounded command sequences.
        </li>
      </ul>

      <h3>Differential testing against vaportown-oracle</h3>
      <ProseWithNote
        note={
          <MarginNote
            id="mn-lean-oracle"
            term="Lean 4 & differential oracles"
            number={9}
          >
            Lean 4 is both an interactive theorem prover and a compiled
            functional language. Compiling the proven Lean state machine into a
            standalone CLI binary lets property tests compare random inputs
            against production TypeScript step for step.
          </MarginNote>
        }
      >
        <p>
          Where <code>validate_trace.py</code> connects TLA+ to Rust, a{" "}
          <MarginTerm noteId="mn-lean-oracle" number={9}>
            differential oracle
          </MarginTerm>{" "}
          named <code>vaportown-oracle</code> (
          <code>specs/lean/Main.lean</code>, built via <code>lake build</code>)
          connects our proven <code>VaporTown.Auth.step</code> specification
          directly to TypeScript.
        </p>
      </ProseWithNote>

      <p>
        In <code>vaportown/tests/pbt/auth-pbt.test.ts</code>,{" "}
        <code>fast-check</code> generates 40 random command histories of up to
        30 magic-link, passkey, rotation, and revocation steps each. Each run
        steps TypeScript <code>stepAuthMachine</code>, pipes the same
        tab-separated history to <code>vaportown-oracle</code> over{" "}
        <code>stdin</code>/<code>stdout</code>, and asserts identical outcomes:
      </p>

      <CodeBlock
        lang="ts"
        title="vaportown/tests/pbt/auth-pbt.test.ts"
        code={CODE_LEAN_ORACLE}
      />

      <h3>Why we ban Mathlib</h3>
      <p>
        Lean 4 CI jobs that take ten minutes almost always spend that time
        fetching or compiling <code>Mathlib</code>, Lean's sprawling mathematics
        archive covering topology and Galois theory. Protocol invariants need{" "}
        <code>Nat</code>, <code>Int</code>, <code>List</code>,{" "}
        <code>Option</code>, <code>simp</code> (equational rewriting), and{" "}
        <code>omega</code> (Lean's built-in solver for linear integer
        inequalities), all of which ship in the standard toolchain. Banning{" "}
        <code>Mathlib</code> keeps cold builds around ten seconds and cached CI
        runs at <strong>3 seconds</strong> (
        <a
          href="https://github.com/vaportown/vaportown/actions/runs/47447096335"
          target="_blank"
          rel="noreferrer"
        >
          vaportown #45
        </a>
        ).
      </p>

      <SectionHeading id="kani-and-scope-bans">
        Proving byte bounds in Kani and banning UI proofs
      </SectionHeading>
      <p>
        Specifications and differential oracles guard state transitions, while
        low-level Rust parsers face memory and arithmetic hazards inside the
        implementation itself: <code>usize</code> underflows, out-of-bounds
        slice indexing, and integer overflows.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-kani-cbmc"
            term="Kani, CBMC, & SAT bit-blasting"
            number={10}
          >
            Kani lowers compiled Rust <code>MIR</code> (typed control-flow
            blocks) into <code>CBMC</code>, which bit-blasts integer math and
            slice bounds into Boolean logic circuits. A <code>SAT</code> solver
            then searches mathematically for any bit pattern that triggers a
            panic.
          </MarginNote>
        }
      >
        <p>
          <MarginTerm noteId="mn-kani-cbmc" number={10}>
            <strong>Kani</strong>
          </MarginTerm>{" "}
          checks Rust code symbolically instead of testing concrete inputs one
          at a time. Writing <code>let p0: u16 = kani::any();</code> introduces
          an unconstrained 16-bit variable representing all <code>65,536</code>{" "}
          values simultaneously. In the harness below,{" "}
          <code>#[kani::unwind(5)]</code> bounds loop unrolling depth and{" "}
          <code>kani::assume(final_idx &lt; 13)</code> restricts symbolic
          indices to the 13 valid <code>CSI</code> final bytes.
        </p>
      </ProseWithNote>

      <p>
        In <code>vapor/crates/vapor-vt/src/screen.rs</code>, three{" "}
        <code>#[kani::proof]</code> harnesses verify <code>VtScreen</code> on{" "}
        <code>2×2</code> and <code>2×3</code> grids:
      </p>

      <CodeBlock
        lang="rust"
        title="vapor/crates/vapor-vt/src/screen.rs"
        code={CODE_KANI_VT}
      />

      <p>
        Together with <code>proof_scrollback_cap_under_repeated_line_feeds</code>
        , Kani verifies all <code>65,536</code> two-byte feeds and all{" "}
        <code>65,536 × 65,536 × 13</code> <code>CSI</code> parameter
        combinations (<code>55.8 billion</code> symbolic inputs). Across every
        combination, <code>VtScreen</code> never panics, cursor coordinates stay
        inside <code>(rows, cols)</code>, scrollback respects{" "}
        <code>max_scrollback</code>, and <code>screen_epoch</code> never
        decreases.
      </p>

      <h3>Why formal tools are banned on vapor-tui</h3>
      <p>
        Seeing Kani verify 55 billion inputs in seconds tempts teams to mandate{" "}
        <code>#[kani::proof]</code> everywhere. Yielding to that temptation
        turns verification into theater.
      </p>
      <p>
        In <code>vapor/AGENTS.md</code>, Kani, Lean 4, and TLA+ are{" "}
        <strong>explicitly banned</strong> on <code>vapor-tui</code> and UI
        glue. <code>vapor-tui</code> renders capacity gauges and sparklines via{" "}
        <code>tiny-skia</code> (<code>f32</code> cubic Bezier math) and pulls in
        transitive PNG <code>DEFLATE</code> encoders (<code>png</code> and{" "}
        <code>flate2</code>). Bit-blasting 32-bit floating-point multipliers and
        Huffman tables into Boolean SAT clauses exhausts solver memory without
        catching layout regressions. Restricting formal proofs to the{" "}
        <code>~5%</code> protocol and parser core keeps CI fast (
        <a
          href="https://github.com/vaportown/vapor/commit/b0be31a5b94c6c5af4f860c9d2db4f1956910b96"
          target="_blank"
          rel="noreferrer"
        >
          vapor commit b0be31a5
        </a>
        ).
      </p>

      <SectionHeading id="where-these-layers-stop">
        Where these five layers stop
      </SectionHeading>
      <p>
        Formal models and deterministic simulations do not prove a program free
        of all defects. Three explicit boundaries remain:
      </p>
      <ul>
        <li>
          <strong>External vendor TUI changes:</strong> <code>vapor-vt</code>{" "}
          proves chunk invariance and false-swap resistance against current
          Claude Code, Codex, and Antigravity terminal layouts. When a provider
          redesigns its rate-limit banner or trust prompt, screen classifiers
          require updated fixture captures.
        </li>
        <li>
          <strong>Bounded model-checking horizons:</strong> TLC checks{" "}
          <code>InPlaceRotation.tla</code> at small constants (
          <code>MaxLeaseToken = 4</code>) and Kani verifies{" "}
          <code>VtScreen</code> on <code>2×2</code> and <code>2×3</code> grids.
          Bugs that trigger only at larger buffer dimensions outside Lean-proven
          laws rely on randomized <code>proptest</code> and{" "}
          <code>fast-check</code> shrinking instead of exhaustive proof.
        </li>
        <li>
          <strong>Adapter SQL and runtime seams:</strong> Proving a pure state
          machine in <code>@vaportown/domain</code> or <code>vapor-core</code>{" "}
          does not prove a SQL query in <code>@vaportown/db</code> binds columns
          in order. Layer 4 exists specifically to test <code>workerd</code>{" "}
          (Cloudflare's open-source Workers runtime) and{" "}
          <code>node:sqlite</code> migrations without mocks.
        </li>
      </ul>

      <SectionHeading id="ratchets-and-visual-journeys">
        Ratcheting CI clocks and rendered visual journeys
      </SectionHeading>
      <p>
        Passing every state invariant leaves open visual and performance
        regressions. Unreadable muted text on warm paper, colliding icons on a{" "}
        <code>320px</code> phone, or a client bundle creeping from{" "}
        <code>112 kB</code> to <code>350 kB</code> all slip past unit tests.
      </p>
      <p>
        Layer 4 and repository-wide <code>budgets.json</code> manifests close
        that loop:
      </p>
      <ul>
        <li>
          <strong>
            Rendered visual journeys with <code>ra</code>:
          </strong>{" "}
          <code>ra check</code> and <code>ra walk</code> boot browser viewports
          from <code>1440px</code> desktops down to <code>320px</code> phones,
          open menus, and measure WCAG contrast and horizontal overflow (
          <code>scrollWidth &lt;= innerWidth</code>). In{" "}
          <a
            href="https://github.com/vaportown/vaportown/commit/dbeecddf8869b6dff5c255c53eada06a60041cad"
            target="_blank"
            rel="noreferrer"
          >
            vaportown commit dbeecddf
          </a>
          , <code>ra check</code> caught narrow-screen glyph overlap and
          low-contrast code comments after unit tests passed. On macOS,{" "}
          <a
            href="https://github.com/vaportown/vapor-mac/commit/c540614f5ed7d567da78522bf82fb76533d0dd94"
            target="_blank"
            rel="noreferrer"
          >
            vapor-mac commit c540614f
          </a>{" "}
          pairs <code>vapor doctor --json</code> with offscreen native
          scenarios. CI also runs a negative-control meta-test (
          <code>--legacy-menu-buttons</code>) asserting that <code>ra</code>{" "}
          fails when injected with a known low-contrast button.
        </li>
        <li>
          <strong>Parallel CI clocks under 40 seconds:</strong> On{" "}
          <a
            href="https://github.com/vaportown/vaportown/actions/runs/47447096335"
            target="_blank"
            rel="noreferrer"
          >
            vaportown #45
          </a>
          , ten Linux x86_64 jobs run concurrently and finish in{" "}
          <code>40s</code> wall-clock (<code>28s</code> on{" "}
          <a
            href="https://github.com/vaportown/vaportown/actions/runs/47438293082"
            target="_blank"
            rel="noreferrer"
          >
            vaportown #40
          </a>
          ). TLA+ (<code>2s</code>) and Lean 4 (<code>3s</code>) finish well
          inside the four DST shards (<code>17s</code> to <code>21s</code>) and
          static build (<code>36s</code>). Unrelated PRs skip formal and macOS
          runners via path gating in <code>4s</code> of job runtime (
          <a
            href="https://github.com/vaportown/vapor-browser/actions/runs/47450894611"
            target="_blank"
            rel="noreferrer"
          >
            vapor-browser #20
          </a>
          ).
        </li>
        <li>
          <strong>
            Enforced <code>budgets.json</code> ratchets:
          </strong>{" "}
          Latency, throughput, and binary limits in <code>budgets.json</code>{" "}
          fail CI on regression. The <code>6 µs</code>{" "}
          <code>route_dispatch</code> p99 ceiling ratcheted down three times
          from <code>50 µs</code> (
          <a
            href="https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57"
            target="_blank"
            rel="noreferrer"
          >
            vapor commit b6d2dabc
          </a>
          ). When an optimization leaves more than <code>20%</code> headroom,
          the budget runner prints a ratchet hint so the bound tightens. Raising
          any ceiling when a new subsystem lands requires an explicit, reviewed
          diff to <code>budgets.json</code>.
        </li>
      </ul>

      <CiClockAndRatchetLedger />

      <p>
        Every specification, trace validator, Lean proof, and simulation suite
        above runs locally from a fresh checkout without cloud credentials:
      </p>

      <CodeBlock
        lang="bash"
        title="Run the formal and simulation suites locally"
        code={CODE_RUN_LOCALLY}
      />
    </>
  ),
};
