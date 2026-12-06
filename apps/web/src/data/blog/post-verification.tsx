import { CodeBlock } from "../../components/CodeBlock";
import { SectionHeading, TufteNote } from "../../components/blog/TuftePrimitives";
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

const VERIFICATION_MARKDOWN_BODY = `During the recorded 32-hour build captured in \`/buildlog\`, parallel coding agents landed 233 commits across eight Vapor repositories (\`323,155\` insertions and \`54,448\` deletions, or \`7.2\` commits per hour). At seven merges an hour across Rust, Swift, TypeScript, and SQLite, manual pull-request QA fails as a safety net. Code reviewers cannot spot a 1-in-10,000 session-swap race, a split UTF-8 byte boundary, or an off-by-one lease counter by reading diffs faster.

Skepticism toward formal methods in systems software is well earned. Teams adopt a heavy theorem prover, spend weeks encoding trivial getters, watch CI balloon from two minutes to forty, and abandon the specs six months later when production code drifts away from the math.

Vapor treats verification as a strict wall-clock budget. Every check must pay for its runtime. Local Rust workspace tests finish in under five seconds, and full ten-job Linux CI pipelines finish in 28 to 40 seconds ([vaportown #40](https://github.com/vaportown/vaportown/actions/runs/47438293082) and [vaportown #45](https://github.com/vaportown/vaportown/actions/runs/47447096335)). Unrelated pull requests skip formal and macOS runners via path gating in four to seven seconds ([vapor-browser #20](https://github.com/vaportown/vapor-browser/actions/runs/47450894611)).

Below, we walk through all five verification layers from first principles, assuming zero prior familiarity with property-based testing, deterministic simulation, TLA+, Lean 4, or Kani. Each section pairs the core mental model with the production failure it blocks and the crates where we explicitly ban it.

## Why agent velocity breaks example-based testing

A traditional unit test checks one scenario its author pictured while writing the function. You pass \`"alice@example.com"\` into an email parser, assert it returns \`Ok\`, pass \`""\` to check the error branch, and move on. When the same engineer or coding agent writes both the code and the three example tests, both share the same blind spots.

Across Vapor's 30 build targets (8 Rust crates, 12 TypeScript packages and apps, and 10 Swift/C targets across eight repositories), blind spots compound across process and machine boundaries:

- **Terminal byte streams (\`vapor-vt\`):** Inside a pseudo-terminal (\`PTY\`, the virtual device pair connecting a terminal window to a CLI process), kernel \`read()\` syscalls slice escape sequences and four-byte UTF-8 glyphs at arbitrary byte offsets while \`vapord\` classifies whether Claude Code, Codex, or Antigravity hit a quota limit.
- **In-place session rotation (\`vapor-core\`):** When an account hits a rate limit inside \`Rex\` (Vapor's built-in terminal multiplexer), \`vapord\` boots a backup account in a hidden shadow PTY while keeping your original session open. Quota windows can reset, transcripts can advance, and you can type keystrokes mid-handoff.
- **Multi-device sync and leases (\`vaportown\` and \`vapor-mac\`):** Laptops sleep while holding active lease tokens, phones stay offline for weeks past the server's garbage-collection watermark (the oldest sync sequence number retained before history compaction), and plugins emit bursts of edits under skewed clocks.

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

Layer 1 enforces a hard architectural boundary across all eight repositories. Core packages (\`vapor-proto\`, \`vapor-core\`, \`vapor-vt\`, \`@vaportown/domain\`, and \`VaporMacCore\`) are pure state machines driven by value structs and injectable \`Clock\`, \`Rng\`, and \`Crypto\` traits. In \`vapor\`, \`scripts/verify-repo.sh\` inspects the Cargo dependency graph on every run and fails the build if \`tokio\`, \`axum\`, \`reqwest\`, or \`portable-pty\` appear anywhere inside \`vapor-proto\`, \`vapor-core\`, or \`vapor-vt\` ([vapor commit 1f734b17](https://github.com/vaportown/vapor/commit/1f734b17880010cb84b2e0562cd03eb54c219495)).

Within those pure cores, we encode domain rules in stable Rust types rather than nightly verification dialects:

- **Domain newtypes:** Identifiers and units use distinct single-field structs: \`LeaseToken(u64)\`, \`SwapEpoch(u64)\`, and \`BasisPoints(u16)\` (hundredths of a percent, where \`1\` basis point is \`0.01%\` and \`10,000\` is \`100.00%\`). Passing a swap epoch where a lease token is expected fails at compile time.
- **Fixed-point integer scoring:** Account pool ranking uses \`u128\` and \`i128\` fixed-point arithmetic scaled by \`SCORE_SCALE = 10^12\`. Avoiding IEEE-754 floats eliminates \`NaN\` values and rounding non-transitivity (where rounding error lets \`A\` beat \`B\` and \`B\` beat \`C\`, while \`C\` ties or beats \`A\`).
- **Strict compiler gates:** Every target builds under \`tsc -b\` with strict null checks, \`cargo clippy --workspace --all-targets -- -D warnings\`, or Swift \`-warnings-as-errors\`. Turning on strict \`tsc\` gates in \`vapor-diagrams\` ([commit 31705f3c](https://github.com/vaportown/vapor-diagrams/commit/31705f3c40b5afdc0879e1111d16865f5ab628b7)) caught a nonexistent \`edges\` property that runtime JavaScript tests had missed.

We avoid nightly-only Rust proof compilers such as Verus, Flux, and Creusot. Those tools pin nightly \`rustc\` versions and thread ghost variables (proof-only bookkeeping values erased at compile time) through borrow-checked structs. Keeping production crates on stable Rust lets agents refactor at full speed while keeping proofs in standalone Lean 4, TLA+, and bounded Kani suites.

## Shrinking adversarial inputs with property tests

Property-Based Testing (PBT) replaces hand-picked input examples with universal laws paired with an automated adversary.

Instead of asserting \`parse("hello") == "hello"\`, you write a rule that must hold for **every** valid input. For a terminal parser, that rule is chunk invariance: chopping a byte stream into arbitrary slices must produce the exact same screen state as feeding the whole buffer at once. A PBT library (\`proptest\` across 14 blocks in 10 Rust test modules, and \`fast-check\` across 26 TypeScript suites) generates hundreds of randomized inputs: empty slices, four-byte emoji, terminal control codes, \`u16::MAX\` cursor coordinates, and 400-row SQL batches. When a generated input breaks an assertion, the library runs a **shrinker** that deletes bytes and lowers integers until it isolates the smallest counterexample.

### Byte-chunk invariance and false-swap resistance in vapor-vt

When an agent runs inside a PTY, the OS kernel delivers output in unpredictable \`read()\` chunks. A three-byte UTF-8 box glyph (\`■\`), a curly apostrophe (\`’\`), a \`CSI\` sequence (\`Control Sequence Introducer\` cursor and color codes like \`\\x1b[12;34H\`), or an \`OSC 7501\` frame (\`Operating System Command\` escapes reporting structured agent status) can split across two \`read()\` calls.

In \`vapor/crates/vapor-vt/tests/proptest_vt.rs\`, \`proptest\` generates composite streams mixing raw bytes, CJK text, prompt glyphs, \`CSI\` commands, and \`OSC 7501\` frames. Each stream feeds into two \`VtScreen\` instances, one whole and one sliced into cycling \`1..=16\` byte chunks:

\`\`\`rust
${CODE_PROPTEST_VT}
\`\`\`

A second suite in \`proptest_readers.rs\` prevents false account swaps. When a coding agent debugs a test or reads logs, it frequently prints quoted text containing \`Usage limit reached\`. Grepping the screen buffer for rate-limit text would rotate your account whenever an agent quoted an error log. The property suite proves two paired rules. First, every rate-limit banner fixture **is** detected when drawn at the active bottom of the terminal, confirming the generator produces real limit screens. Second, placing up to 40 rate-limit and folder-trust lines **above** a live prompt composer (\`❯ \`) never classifies the session as rate-limited.

Property generators also catch injection bugs that code reviewers overlook. In [vapor commit 45ae6cc8](https://github.com/vaportown/vapor/commit/45ae6cc8607d0825bb4bf8fbfcf3c0be127d4f17), \`proptest\` generated \`C0\` and \`C1\` control bytes (non-printing terminal control codes such as \`ESC\` \`\\x1b\`, \`BEL\` \`\\x07\`, and string terminator \`\\u{009c}\`) inside account labels rendered as clickable \`OSC 8\` terminal hyperlinks. Those bytes broke out of the hyperlink escape sequence in \`vapor-tui\`, prompting \`sanitize_osc8_field\`.

### Catching Cloudflare D1's 100-parameter ceiling

Example tests miss database limits because hand-written fixtures are small. A unit test inserting three rows with ten columns binds 30 SQL parameters and passes. Production traffic inserting twelve rows with ten columns binds 120 parameters and crashes against Cloudflare D1's 100-bound-parameter ceiling.

In \`vaportown/tests/pbt/boundaries-pbt.test.ts\`, \`fast-check\` checks \`chunkRowsForD1\` across 300 random batch shapes from \`0\` to \`400\` rows and \`1\` to \`100\` columns per row:

\`\`\`ts
${CODE_FASTCHECK_D1}
\`\`\`

Generator distributions matter whenever floating-point math enters a test. Default IEEE-754 \`fc.double()\` generators sample uniformly across 64-bit bit patterns rather than uniformly across the number line. Because half of all IEEE-754 floats carry negative binary exponents between \`-1022\` and \`-1\`, naive bit sampling packs roughly half of all test inputs into tiny fractions clustered near \`0\`. In \`seascape-sim-pbt.test.ts\`, we map integer draws uniformly across \`[0, 1]\` so every hour of the 24-hour solar and tidal cycle receives equal testing. Companion suites in \`sync-hlc-quota-pbt.test.ts\` verify that Hybrid Logical Clocks (\`HLCs\`, timestamps pairing wall-clock milliseconds with a monotonic counter so skewed devices preserve causal order) and Conflict-Free Replicated Data Types (\`CRDTs\`, state containers whose concurrent edits merge to the same result regardless of arrival order) converge across forward, reversed, Fisher-Yates shuffled, and duplicated batches while rejecting stale fencing tokens (\`fence < highFence\`, a strictly increasing integer lease counter that blocks delayed writes from superseded workers).

## Collapsing multi-machine chaos into one integer seed

Property tests exercise single-process parsers and reducers, while distributed bugs hide in message **interleavings** across machines. Picture three workstations sharing eight accounts while packets drop, a laptop wakes from sleep with an expired 120-second lease, a backup account hits a quota wall during boot, and you type into the terminal mid-swap.

Testing those races with real containers and \`sleep(500)\` timers yields ten-minute test suites that fail non-deterministically once a week. Deterministic Simulation Testing (DST), popularized by FoundationDB and TigerBeetle, replaces wall-clock sleeps, OS sockets, and system entropy with virtual clocks and seeded pseudo-random number generators (PRNGs).

Each language runtime in Vapor uses an explicit deterministic PRNG and virtual clock: Rust's \`vapor-sim\` pairs \`ChaCha8Rng\` with an atomic \`SimClock\` (\`AtomicU64\`), Swift's simulation suites (\`vapor-mac\`, \`vapor-browser\`, and \`vapor-plugin-claude-reset\`) use \`SplitMix64\`, and TypeScript's \`vaportown/tests/dst/\` suites use a seeded 32-bit linear congruential generator (\`sync-multi-device-dst.test.ts\`) and \`Mulberry32\` (\`auth-dst.test.ts\`). Driving every scheduling choice, packet drop, clock jump, and byte read from one integer seed buys three properties:

1. **Zero idle waiting:** Advancing a virtual clock by 31 days is one integer addition (\`clock_ms += 2_678_400_000\`). Twenty thousand multi-host ticks execute in memory in under two seconds.
2. **Omniscient invariant checks:** All simulated hosts step inside one single-threaded process, so the runner checks global invariants across every node, lease table, and terminal buffer after every tick.
3. **Single-seed replay:** When CI shard 3 fails on seed \`171\`, running \`DST_SEED=171 npm run test:dst\` locally replays the exact failure step for step in milliseconds.

In \`vapor-sim\`, \`FaultConfig::aggressive()\` models a three-host Rex mesh (\`mac-laptop\`, \`mac-mini\`, and \`linux-dev\`) competing over eight accounts under simultaneous faults ([vapor commit 55df16db](https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131)): \`18%\` RPC drops, \`15%\` \`1..180s\` clock jumps that expire 120-second leases mid-flight, \`22%\` replacement boot limits, \`25%\` mid-swap typing, and \`85%\` \`1..7\` byte stream fragmentation. Running \`100 seeds × 200 ticks\` (\`20,000\` mesh ticks) finishes in under two seconds in release builds. On \`vapor-mac\`, \`VaporMacCore\` runs a companion \`500 seeds × 50 steps = 25,000\` reducer simulation directly on Linux CI.

In \`vaportown/tests/dst/sync-multi-device-dst.test.ts\`, a multi-device simulation runs Mac (\`0ms\`), Linux (\`-1200ms\` skew), and iPhone (\`+950ms\` skew) clients against real SQLite tables and \`UserPoolDO\` (each account's single-threaded Cloudflare Durable Object state coordinator). Mid-run, the Linux client floods \`520\` \`plugin:runaway\` operations, tripping the \`500\`-op per-namespace quota while proving the Mac's \`core\` workspace edit commits unimpeded. The iPhone then disconnects for \`+31 days\` past the garbage-collection watermark, reconnects via snapshot fallback, and satisfies \`assert.deepEqual(iphoneState, macState)\`. Across \`vaportown\`, \`250\` multi-fault seeds run across four parallel Linux CI shards in \`17\` to \`21\` seconds.

## Exhausting protocol races with TLA+ and trace checks

Deterministic simulation samples thousands of paths quickly, yet random walks remain probabilistic. When a state corruption bug requires four low-probability events to fire in one exact order, \`20,000\` random ticks can miss the sequence.

TLA+ (Temporal Logic of Actions) and its model checker, TLC, work like a chess endgame tablebase for concurrent state machines. You declare the protocol's state variables, its atomic transitions, **safety invariants** (conditions that must hold in every reachable state, such as "no two sessions hold the same lease"), and **temporal step properties** (rules governing allowed transitions from current state \`x\` to next state \`x'\`, such as "swap epoch only increments by 1"). Within small finite bounds (\`2\` queued prompts, \`3\` swap epochs, and \`4\` lease tokens), TLC searches **every reachable state and interleaving** by breadth-first search and outputs the shortest counterexample trace if an invariant fails.

Across the Vapor suite, six TLA+ specifications and one finite-state depth-first explorer run in \`50ms\` to \`4s\`:

1. **\`vapor/specs/InPlaceRotation.tla\`:** Checks in-place PTY account rotation across seven phases (\`running\` through \`swapping_in_place\` and \`withdrawing\`).
2. **\`vapor/specs/PoolLease.tla\`:** Checks \`NoDoubleLease\` and \`FencingMonotonic\` so a laptop waking from sleep with stale \`token = 1\` cannot overwrite or decrement a session owned by \`token = 2\`.
3. **\`vaportown/specs/tla/AuthProtocol.tla\` and \`vaportown/specs/protocols/relay-admission.mjs\`:** Checks \`SingleUseMagicLinks\`, \`RevokedSessionNeverRotates\`, \`PasskeyCounterMonotonic\`, and \`63\` reachable Durable Object relay states in \`<50ms\` (\`38\` out-of-order Stripe billing states proving \`captured >= stored\`, \`4\` device-pairing states, and \`21\` R2/D1 sync reservation states).
4. **\`vapor-browser/specs/BrowserSession.tla\`:** Checks \`NoStaleRefAction\` (an agent click targeting \`@e1 --epoch 2\` fails closed after navigation advances the tab to \`epoch 3\`) and \`ProfileIsolation\`.
5. **\`vapor-browser/specs/EngramExecution.tla\`:** Checks \`ConfirmedWriteSafety\` and \`NoRepeatDispatch\` (\`sends <= 1\`), holding an \`"indeterminate"\` crash fence until DOM or API \`ReadBack\` verifies whether an interrupted write landed.
6. **\`vapor-plugin-claude-reset/specs/ResetClaim.tla\`:** Checks \`JournalBeforeClick\` (\`clicked \\subseteq journal\`) and \`AtMostOncePerWindow\`.

### Anatomy of NoStaleOriginalStop and KeepTypedReplacement

Consider the race window during an in-place terminal swap. Child A hits a provider usage limit, so \`vapord\` leases Account B and boots Shadow Child B in a hidden PTY. Booting Child B and waiting for its prompt composer takes roughly two seconds. At \`1.9\` seconds, Child A's rolling quota window can reset or emit delayed tool output, or you can start typing into Shadow Child B an instant before the swap aborts.

\`InPlaceRotation.tla\` interposes a mandatory \`confirming_original\` re-check phase immediately before stopping Child A ([vapor commit 65a41845](https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31)). To read the TLA+ excerpt below: \`/\\\` means logical AND, \`~\` means NOT, \`#\` means not-equal, \`=>\` means implies, \`\\cup\` means set union, primed names like \`phase'\` denote the next state, and \`UNCHANGED\` lists variables held constant during that step.

\`\`\`text
${CODE_TLA_ROTATION}
\`\`\`

### Closing the disconnected-spec gap with validate_trace.py

The classic failure mode of TLA+ in production engineering is the **disconnected spec**: an author checks a \`.tla\` model in January, TLC passes, and in March a refactor changes the Rust \`match\` arms without updating the spec. Both CI jobs stay green while live sessions break.

We close that gap with trace validation. Production Rust (\`InPlaceRotation::step\` in \`vapor-core\`) and production Swift (\`BrowserSessionLedger\` in \`vapor-browser\`) emit structured JSONL \`TraceEvent\` records (\`step\`, \`phase_before\`, \`phase_after\`, \`swap_epoch\`, \`active_lease\`, \`pending_lease\`, \`queued_count\`, and \`input\`) during simulation runs. Inside \`cargo test\` and \`swift test\`, \`specs/validate_trace.py\` replays every emitted JSONL step against the TLA+ transition guards and safety invariants. Skipping \`confirming_original\` or retiring a typed replacement in Rust fails \`validate_trace.py\` before the PR can merge.

## Proving unbounded laws in Lean 4 without Mathlib

Model checkers like TLC verify every state inside small finite horizons (\`MaxLeaseToken = 4\`), leaving open arithmetic edge cases or tie-breaker bugs that only surface at \`token = 50,000\` or \`9,999\` basis points.

Interactive theorem provers like **Lean 4** close that horizon by proving laws across **unbounded** types: every natural number \`Nat\`, every list length, and every basis-point tuple simultaneously. Rather than enumerating states, you write a pure functional specification and construct a mathematical proof by induction and case analysis that Lean's small kernel checks from axioms.

Across \`vapor\` and \`vaportown\`, **25 Lean 4 theorems** compile with zero \`sorry\` placeholders (Lean's keyword for an unproven assumption):

- **\`vapor/proofs/VaporProofs/Ranking.lean\` (13 theorems):** Proves that \`rankLt\` forms a **strict order** (\`irrefl\`, \`trans\`, and \`asymm\`) and \`rankLe\` forms a **non-strict total order** (\`refl\`, \`trans\`, \`antisymm\`, and \`total\`) on \`RankKey\`. Passing a non-transitive comparator into Rust's \`slice::sort_by\` can panic or produce input-order-dependent rankings. Lean also proves \`demoted_always_after_healthy\` (\`< 9,000\` basis points, or \`< 90%\` 5-hour usage, strictly outranks \`>= 9,000\` bp) and \`spare_beats_short\`.
- **\`vapor/proofs/VaporProofs/Lease.lean\` (6 theorems):** Proves \`acquire_preserves_tokensUnique\`, \`release_conserves_count\` (releasing a live token decrements active sessions by \`1\`, while releasing an expired or duplicate token is a no-op), and \`frontier_cap_preserved\`.
- **\`vaportown/specs/lean/VaporTown/Auth.lean\` (6 theorems):** Proves single-use magic links, monotonic session rotation, and passkey replay rejection across unbounded command sequences.

### Differential testing against vaportown-oracle

Where \`validate_trace.py\` connects TLA+ to Rust, a **differential oracle** (an independent reference binary fed identical inputs so any output mismatch flags a bug) connects Lean 4 to TypeScript. Because Lean 4 is also a compiled functional language, \`lake build\` (Lean's package builder and kernel proof checker) compiles the proven \`VaporTown.Auth.step\` function into a native binary named \`vaportown-oracle\` (\`specs/lean/Main.lean\`).

In \`vaportown/tests/pbt/auth-pbt.test.ts\`, \`fast-check\` generates 40 random command histories (up to 30 magic-link, passkey, rotation, and revocation steps each), steps production TypeScript \`stepAuthMachine\`, pipes the same tab-separated history to \`vaportown-oracle\` over \`stdin\`/\`stdout\`, and asserts identical outcomes:

\`\`\`ts
${CODE_LEAN_ORACLE}
\`\`\`

### Why we ban Mathlib

Lean 4 CI jobs that take ten minutes almost always spend that time fetching or compiling \`Mathlib\`, Lean's sprawling mathematics archive covering topology and Galois theory. Protocol invariants need \`Nat\`, \`Int\`, \`List\`, \`Option\`, \`simp\` (equational rewriting), and \`omega\` (Lean's built-in solver for linear integer inequalities), all of which ship in the standard toolchain. Banning \`Mathlib\` keeps cold builds around ten seconds and cached CI runs at **3 seconds** ([vaportown #45](https://github.com/vaportown/vaportown/actions/runs/47447096335)).

## Proving byte bounds in Kani and banning UI proofs

Specifications and differential oracles guard state transitions, while low-level Rust parsers face memory and arithmetic hazards inside the implementation itself: \`usize\` underflows, out-of-bounds slice indexing, and integer overflows.

**Kani** is a bit-precise symbolic model checker for Rust. Kani lowers Rust \`MIR\` (Mid-level Intermediate Representation, the compiler's typed control-flow graph) into \`CBMC\` (C Bounded Model Checker), which **bit-blasts** every integer and slice operation into a circuit of Boolean logic gates solved by a \`SAT\` solver. Writing \`let p0: u16 = kani::any();\` introduces a symbolic 16-bit vector representing all \`65,536\` values at once. Two attributes bound the search: \`#[kani::unwind(5)]\` caps loop unrolling depth, and \`kani::assume(final_idx < 13)\` restricts symbolic indices to the 13 valid \`CSI\` final bytes under test.

In \`vapor/crates/vapor-vt/src/screen.rs\`, three \`#[kani::proof]\` harnesses verify \`VtScreen\` on \`2×2\` and \`2×3\` grids:

\`\`\`rust
${CODE_KANI_VT}
\`\`\`

Together with \`proof_scrollback_cap_under_repeated_line_feeds\`, Kani proves across all \`65,536\` two-byte feeds and all \`65,536 × 65,536 × 13\` \`CSI\` parameter combinations (\`55.8 billion\` symbolic inputs) that \`VtScreen\` never panics, cursor coordinates remain inside \`(rows, cols)\`, scrollback stays within \`max_scrollback\`, and \`screen_epoch\` never decreases.

### Why formal tools are banned on vapor-tui

Seeing Kani verify 55 billion inputs in seconds tempts teams to mandate \`#[kani::proof]\` everywhere. Yielding to that temptation turns verification into theater.

In \`vapor/AGENTS.md\`, Kani, Lean 4, and TLA+ are **explicitly banned** on \`vapor-tui\` and UI glue. \`vapor-tui\` renders smooth capacity gauges and sparklines via \`tiny-skia\` (IEEE-754 \`f32\` cubic Bezier math) and pulls in transitive PNG \`DEFLATE\` encoders (\`png\` and \`flate2\`). Bit-blasting 32-bit floating-point multipliers and Huffman tables into Boolean SAT clauses exhausts solver memory without catching layout regressions. Restricting formal proofs to the \`~5%\` protocol and parser core keeps CI fast ([vapor commit b0be31a5](https://github.com/vaportown/vapor/commit/b0be31a5b94c6c5af4f860c9d2db4f1956910b96)).

## Where these five layers stop

Formal models and deterministic simulations do not prove a program free of all defects. Three explicit boundaries remain:

- **External vendor TUI changes:** \`vapor-vt\` proves chunk invariance and false-swap resistance against current Claude Code, Codex, and Antigravity terminal layouts. When a provider redesigns its rate-limit banner or trust prompt, screen classifiers require updated fixture captures.
- **Bounded model-checking horizons:** TLC checks \`InPlaceRotation.tla\` at small constants (\`MaxLeaseToken = 4\`) and Kani verifies \`VtScreen\` on \`2×2\` and \`2×3\` grids. Bugs that trigger only at larger buffer dimensions outside Lean-proven laws rely on randomized \`proptest\` and \`fast-check\` shrinking rather than exhaustive proof.
- **Adapter SQL and runtime seams:** Proving a pure state machine in \`@vaportown/domain\` or \`vapor-core\` does not prove that a SQL query in \`@vaportown/db\` binds columns in the right order. Layer 4 exists specifically to test real \`workerd\` (Cloudflare's open-source Workers runtime) and \`node:sqlite\` migrations without mocks.

## Ratcheting CI clocks and rendered visual journeys

Passing every state invariant leaves open visual and performance regressions: unreadable muted text on warm paper, colliding icons on a \`320px\` phone, or a client bundle creeping from \`112 kB\` to \`350 kB\`.

Layer 4 and repository-wide \`budgets.json\` manifests close that loop:

- **Rendered visual journeys with \`ra\`:** \`ra check\` and \`ra walk\` boot real browser viewports from \`1440px\` desktop down to \`320px\` mobile screens, open menus and dialogs, and measure computed WCAG contrast and horizontal overflow (\`scrollWidth <= innerWidth\`). In [vaportown commit dbeecddf](https://github.com/vaportown/vaportown/commit/dbeecddf8869b6dff5c255c53eada06a60041cad), \`ra check\` caught narrow-screen glyph overlap and low-contrast code comments after unit and property tests passed ([vapor-mac commit c540614f](https://github.com/vaportown/vapor-mac/commit/c540614f5ed7d567da78522bf82fb76533d0dd94) pairs \`vapor doctor --json\` with offscreen native scenarios). CI also runs a negative-control meta-test (\`--legacy-menu-buttons\`) asserting that \`ra\` fails when injected with a known low-contrast button.
- **Parallel CI clocks under 40 seconds:** On [vaportown #45](https://github.com/vaportown/vaportown/actions/runs/47447096335), ten Linux x86_64 jobs run in parallel: scope detection (\`5s\`), TLA+ (\`2s\`), Lean 4 (\`3s\`), four DST shards (\`17s\` to \`21s\`), D1 integration (\`17s\`), 26 PBT suites (\`23s\`), and static/unit/build (\`36s\`), finishing in \`40s\` wall-clock (\`28s\` on [vaportown #40](https://github.com/vaportown/vaportown/actions/runs/47438293082), and \`4s\` job runtime path-gated on [vapor-browser #20](https://github.com/vaportown/vapor-browser/actions/runs/47450894611)).
- **Enforced \`budgets.json\` ratchets:** Latency, throughput, and binary limits fail CI on regression (\`<= 130 kB\` gzip web bundle; \`<= 6 µs\` \`route_dispatch\` p99 across \`100\` Rex sessions, ratcheted down three times across \`50 -> 25 -> 10 -> 6 µs\` in [vapor commit b6d2dabc](https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57); \`>= 130 MB/s\` \`vapor-vt\` throughput floor; and \`<= 35 µs\` \`VaporMacCore\` reducer p99 in [vapor-mac commit 2fc84676](https://github.com/vaportown/vapor-mac/commit/2fc846769d7a69f321737716b8e20523f93ccafa)). When an optimization leaves more than \`20%\` headroom, the budget runner prints a ratchet hint so the bound tightens; raising any ceiling when a new subsystem lands requires an explicit, reviewed diff to \`budgets.json\`.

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
  title: "Formal verification and testing under a 40-second CI clock",
  dek: "How Vapor combines property tests, seeded simulation, TLA+, Lean 4, and Kani across eight repositories while keeping local Rust tests under five seconds.",
  category: "Verification & systems",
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
        During the recorded 32-hour build captured in{" "}
        <a href="/buildlog">/buildlog</a>, parallel coding agents landed 233
        commits across eight Vapor repositories (<code>323,155</code> insertions
        and <code>54,448</code> deletions, or <code>7.2</code> commits per
        hour). At seven merges an hour across Rust, Swift, TypeScript, and
        SQLite, manual pull-request QA fails as a safety net. Code reviewers
        cannot spot a 1-in-10,000 session-swap race, a split UTF-8 byte
        boundary, or an off-by-one lease counter by reading diffs faster.
      </p>
      <p>
        Skepticism toward formal methods in systems software is well earned.
        Teams adopt a heavy theorem prover, spend weeks encoding trivial
        getters, watch CI balloon from two minutes to forty, and abandon the
        specs six months later when production code drifts away from the math.
      </p>
      <p>
        Vapor treats verification as a strict wall-clock budget. Every check
        must pay for its runtime. Local Rust workspace tests finish in under
        five seconds, and full ten-job Linux CI pipelines finish in 28 to 40
        seconds (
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
        ). Unrelated pull requests skip formal and macOS runners via path gating
        in four to seven seconds (
        <a
          href="https://github.com/vaportown/vapor-browser/actions/runs/47450894611"
          target="_blank"
          rel="noreferrer"
        >
          vapor-browser #20
        </a>
        ).
      </p>
      <p>
        Below, we walk through all five verification layers from first
        principles, assuming zero prior familiarity with property-based testing,
        deterministic simulation, TLA+, Lean 4, or Kani. Each section pairs the
        core mental model with the production failure it blocks and the crates
        where we explicitly ban it.
      </p>

      <SectionHeading id="why-velocity-breaks-manual-qa">
        Why agent velocity breaks example-based testing
      </SectionHeading>
      <p>
        A traditional unit test checks one scenario its author pictured while
        writing the function. You pass <code>"alice@example.com"</code> into an
        email parser, assert it returns <code>Ok</code>, pass <code>""</code> to
        check the error branch, and move on. When the same engineer or coding
        agent writes both the code and the three example tests, both share the
        same blind spots.
      </p>
      <p>
        Across Vapor's 30 build targets (8 Rust crates, 12 TypeScript packages
        and apps, and 10 Swift/C targets across eight repositories), blind spots
        compound across process and machine boundaries:
      </p>
      <ul>
        <li>
          <strong>Terminal byte streams (<code>vapor-vt</code>):</strong>{" "}
          Inside a pseudo-terminal (<code>PTY</code>, the virtual device pair
          connecting a terminal window to a CLI process), kernel{" "}
          <code>read()</code> syscalls slice escape sequences and four-byte
          UTF-8 glyphs at arbitrary byte offsets while <code>vapord</code>{" "}
          classifies whether Claude Code, Codex, or Antigravity hit a quota
          limit.
        </li>
        <li>
          <strong>In-place session rotation (<code>vapor-core</code>):</strong>{" "}
          When an account hits a rate limit inside <code>Rex</code> (Vapor's
          built-in terminal multiplexer), <code>vapord</code> boots a backup
          account in a hidden shadow PTY while keeping your original session
          open. Quota windows can reset, transcripts can advance, and you can
          type keystrokes mid-handoff.
        </li>
        <li>
          <strong>
            Multi-device sync and leases (<code>vaportown</code> and{" "}
            <code>vapor-mac</code>):
          </strong>{" "}
          Laptops sleep while holding active lease tokens, phones stay offline
          for weeks past the server's garbage-collection watermark (the oldest
          sync sequence number retained before history compaction), and plugins
          emit bursts of edits under skewed clocks.
        </li>
      </ul>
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
        state machines driven by value structs and injectable <code>Clock</code>,{" "}
        <code>Rng</code>, and <code>Crypto</code> traits. In <code>vapor</code>,{" "}
        <code>scripts/verify-repo.sh</code> inspects the Cargo dependency graph
        on every run and fails the build if <code>tokio</code>,{" "}
        <code>axum</code>, <code>reqwest</code>, or <code>portable-pty</code>{" "}
        appear anywhere inside <code>vapor-proto</code>,{" "}
        <code>vapor-core</code>, or <code>vapor-vt</code> (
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
        Within those pure cores, we encode domain rules in stable Rust types
        rather than nightly verification dialects:
      </p>
      <ul>
        <li>
          <strong>Domain newtypes:</strong> Identifiers and units use distinct
          single-field structs: <code>LeaseToken(u64)</code>,{" "}
          <code>SwapEpoch(u64)</code>, and <code>BasisPoints(u16)</code>{" "}
          (hundredths of a percent, where <code>1</code> basis point is{" "}
          <code>0.01%</code> and <code>10,000</code> is <code>100.00%</code>).
          Passing a swap epoch where a lease token is expected fails at compile
          time.
        </li>
        <li>
          <strong>Fixed-point integer scoring:</strong> Account pool ranking
          uses <code>u128</code> and <code>i128</code> fixed-point arithmetic
          scaled by <code>SCORE_SCALE = 10^12</code>. Avoiding IEEE-754 floats
          eliminates <code>NaN</code> values and rounding non-transitivity
          (where rounding error lets <code>A</code> beat <code>B</code> and{" "}
          <code>B</code> beat <code>C</code>, while <code>C</code> ties or beats{" "}
          <code>A</code>).
        </li>
        <li>
          <strong>Strict compiler gates:</strong> Every target builds under{" "}
          <code>tsc -b</code> with strict null checks,{" "}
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
        </li>
      </ul>

      <TufteNote label="Why stable Rust">
        <p>
          We avoid nightly-only Rust proof compilers such as Verus, Flux, and
          Creusot. Those tools pin nightly <code>rustc</code> versions and
          thread ghost variables (proof-only bookkeeping values erased at
          compile time) through borrow-checked structs. Keeping production
          crates on stable Rust lets agents refactor at full speed while keeping
          proofs in standalone Lean 4, TLA+, and bounded Kani suites.
        </p>
      </TufteNote>

      <SectionHeading id="property-based-testing">
        Shrinking adversarial inputs with property tests
      </SectionHeading>
      <p>
        Property-Based Testing (PBT) replaces hand-picked input examples with
        universal laws paired with an automated adversary.
      </p>
      <p>
        Instead of asserting <code>parse("hello") == "hello"</code>, you write a
        rule that must hold for <strong>every</strong> valid input. For a
        terminal parser, that rule is chunk invariance: chopping a byte stream
        into arbitrary slices must produce the exact same screen state as
        feeding the whole buffer at once. A PBT library (<code>proptest</code>{" "}
        across 14 blocks in 10 Rust test modules, and <code>fast-check</code>{" "}
        across 26 TypeScript suites) generates hundreds of randomized inputs:
        empty slices, four-byte emoji, terminal control codes,{" "}
        <code>u16::MAX</code> cursor coordinates, and 400-row SQL batches. When
        a generated input breaks an assertion, the library runs a{" "}
        <strong>shrinker</strong> that deletes bytes and lowers integers until
        it isolates the smallest counterexample.
      </p>

      <h3>Byte-chunk invariance and false-swap resistance in vapor-vt</h3>
      <p>
        When an agent runs inside a PTY, the OS kernel delivers output in
        unpredictable <code>read()</code> chunks. A three-byte UTF-8 box glyph (
        <code>■</code>), a curly apostrophe (<code>’</code>), a{" "}
        <code>CSI</code> sequence (<code>Control Sequence Introducer</code>{" "}
        cursor and color codes like <code>\x1b[12;34H</code>), or an{" "}
        <code>OSC 7501</code> frame (<code>Operating System Command</code>{" "}
        escapes reporting structured agent status) can split across two{" "}
        <code>read()</code> calls.
      </p>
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
        , <code>proptest</code> generated <code>C0</code> and <code>C1</code>{" "}
        control bytes (non-printing terminal control codes such as{" "}
        <code>ESC</code> <code>\x1b</code>, <code>BEL</code> <code>\x07</code>,
        and string terminator <code>\u&#123;009c&#125;</code>) inside account
        labels rendered as clickable <code>OSC 8</code> terminal hyperlinks.
        Those bytes broke out of the hyperlink escape sequence in{" "}
        <code>vapor-tui</code>, prompting <code>sanitize_osc8_field</code>.
      </p>

      <h3>Catching Cloudflare D1's 100-parameter ceiling</h3>
      <p>
        Example tests miss database limits because hand-written fixtures are
        small. A unit test inserting three rows with ten columns binds 30 SQL
        parameters and passes. Production traffic inserting twelve rows with ten
        columns binds 120 parameters and crashes against Cloudflare D1's
        100-bound-parameter ceiling.
      </p>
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
        uniformly across 64-bit bit patterns rather than uniformly across the
        number line. Because half of all IEEE-754 floats carry negative binary
        exponents between <code>-1022</code> and <code>-1</code>, naive bit
        sampling packs roughly half of all test inputs into tiny fractions
        clustered near <code>0</code>. In <code>seascape-sim-pbt.test.ts</code>,
        we map integer draws uniformly across <code>[0, 1]</code> so every hour
        of the 24-hour solar and tidal cycle receives equal testing.
      </p>
      <p>
        Companion suites in <code>sync-hlc-quota-pbt.test.ts</code> verify that
        Hybrid Logical Clocks (<code>HLCs</code>, timestamps pairing wall-clock
        milliseconds with a monotonic counter so skewed devices preserve causal
        order) and Conflict-Free Replicated Data Types (<code>CRDTs</code>,
        state containers whose concurrent edits merge to the same result
        regardless of arrival order) converge across forward, reversed,
        Fisher-Yates shuffled, and duplicated batches while rejecting stale
        fencing tokens (<code>fence &lt; highFence</code>, a strictly increasing
        integer lease counter that blocks delayed writes from superseded
        workers).
      </p>

      <SectionHeading id="deterministic-simulation">
        Collapsing multi-machine chaos into one integer seed
      </SectionHeading>
      <p>
        Property tests exercise single-process parsers and reducers, while
        distributed bugs hide in message <strong>interleavings</strong> across
        machines. Picture three workstations sharing eight accounts while
        packets drop, a laptop wakes from sleep with an expired 120-second
        lease, a backup account hits a quota wall during boot, and you type into
        the terminal mid-swap.
      </p>
      <p>
        Testing those races with real containers and <code>sleep(500)</code>{" "}
        timers yields ten-minute test suites that fail non-deterministically
        once a week. Deterministic Simulation Testing (DST), popularized by
        FoundationDB and TigerBeetle, replaces wall-clock sleeps, OS sockets,
        and system entropy with virtual clocks and seeded pseudo-random number
        generators (PRNGs).
      </p>
      <p>
        Each language runtime in Vapor uses an explicit deterministic PRNG and
        virtual clock: Rust's <code>vapor-sim</code> pairs{" "}
        <code>ChaCha8Rng</code> with an atomic <code>SimClock</code> (
        <code>AtomicU64</code>), Swift's simulation suites (
        <code>vapor-mac</code>, <code>vapor-browser</code>, and{" "}
        <code>vapor-plugin-claude-reset</code>) use <code>SplitMix64</code>, and
        TypeScript's <code>vaportown/tests/dst/</code> suites use a seeded
        32-bit linear congruential generator (
        <code>sync-multi-device-dst.test.ts</code>) and <code>Mulberry32</code>{" "}
        (<code>auth-dst.test.ts</code>). Driving every scheduling choice, packet
        drop, clock jump, and byte read from one integer seed buys three
        properties:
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
        a three-host Rex mesh (<code>mac-laptop</code>, <code>mac-mini</code>,
        and <code>linux-dev</code>) competing over eight accounts under
        simultaneous faults (
        <a
          href="https://github.com/vaportown/vapor/commit/55df16dbf27df521f2bb5e7ec7708a40b474f131"
          target="_blank"
          rel="noreferrer"
        >
          vapor commit 55df16db
        </a>
        ): <code>18%</code> RPC drops, <code>15%</code> <code>1..180s</code>{" "}
        clock jumps that expire 120-second leases mid-flight, <code>22%</code>{" "}
        replacement boot limits, <code>25%</code> mid-swap typing, and{" "}
        <code>85%</code> <code>1..7</code> byte stream fragmentation. Running{" "}
        <code>100 seeds × 200 ticks</code> (<code>20,000</code> mesh ticks)
        finishes in under two seconds in release builds. On{" "}
        <code>vapor-mac</code>, <code>VaporMacCore</code> runs a companion{" "}
        <code>500 seeds × 50 steps = 25,000</code> reducer simulation directly
        on Linux CI.
      </p>
      <p>
        In <code>vaportown/tests/dst/sync-multi-device-dst.test.ts</code>, a
        multi-device simulation runs Mac (<code>0ms</code>), Linux (
        <code>-1200ms</code> skew), and iPhone (<code>+950ms</code> skew)
        clients against real SQLite tables and <code>UserPoolDO</code> (each
        account's single-threaded Cloudflare Durable Object state coordinator).
        Mid-run, the Linux client floods <code>520</code>{" "}
        <code>plugin:runaway</code> operations, tripping the <code>500</code>-op
        per-namespace quota while proving the Mac's <code>core</code> workspace
        edit commits unimpeded. The iPhone then disconnects for{" "}
        <code>+31 days</code> past the garbage-collection watermark, reconnects
        via snapshot fallback, and satisfies{" "}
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
        chess endgame tablebase for concurrent state machines. You declare the
        protocol's state variables, its atomic transitions,{" "}
        <strong>safety invariants</strong> (conditions that must hold in every
        reachable state, such as "no two sessions hold the same lease"), and{" "}
        <strong>temporal step properties</strong> (rules governing allowed
        transitions from current state <code>x</code> to next state{" "}
        <code>x'</code>, such as "swap epoch only increments by 1"). Within
        small finite bounds (<code>2</code> queued prompts, <code>3</code> swap
        epochs, and <code>4</code> lease tokens), TLC searches{" "}
        <strong>every reachable state and interleaving</strong> by breadth-first
        search and outputs the shortest counterexample trace if an invariant
        fails.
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
          <code>RevokedSessionNeverRotates</code>,{" "}
          <code>PasskeyCounterMonotonic</code>, and <code>63</code> reachable
          Durable Object relay states in <code>&lt;50ms</code> (<code>38</code>{" "}
          out-of-order Stripe billing states proving{" "}
          <code>captured &gt;= stored</code>, <code>4</code> device-pairing
          states, and <code>21</code> R2/D1 sync reservation states).
        </li>
        <li>
          <strong><code>vapor-browser/specs/BrowserSession.tla</code>:</strong>{" "}
          Checks <code>NoStaleRefAction</code> (an agent click targeting{" "}
          <code>@e1 --epoch 2</code> fails closed after navigation advances the
          tab to <code>epoch 3</code>) and <code>ProfileIsolation</code>.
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
          Checks <code>JournalBeforeClick</code> (
          <code>clicked \subseteq journal</code>) and{" "}
          <code>AtMostOncePerWindow</code>.
        </li>
      </ol>

      <h3>Anatomy of NoStaleOriginalStop and KeepTypedReplacement</h3>
      <p>
        Consider the race window during an in-place terminal swap. Child A hits
        a provider usage limit, so <code>vapord</code> leases Account B and
        boots Shadow Child B in a hidden PTY. Booting Child B and waiting for
        its prompt composer takes roughly two seconds. At <code>1.9</code>{" "}
        seconds, Child A's rolling quota window can reset or emit delayed tool
        output, or you can start typing into Shadow Child B an instant before
        the swap aborts.
      </p>
      <p>
        <code>InPlaceRotation.tla</code> interposes a mandatory{" "}
        <code>confirming_original</code> re-check phase immediately before
        stopping Child A (
        <a
          href="https://github.com/vaportown/vapor/commit/65a41845e04e227029c91999a4b7b5d0b4922e31"
          target="_blank"
          rel="noreferrer"
        >
          vapor commit 65a41845
        </a>
        ). To read the TLA+ excerpt below: <code>/\</code> means logical AND,{" "}
        <code>~</code> means NOT, <code>#</code> means not-equal,{" "}
        <code>=&gt;</code> means implies, <code>\cup</code> means set union,
        primed names like <code>phase'</code> denote the next state, and{" "}
        <code>UNCHANGED</code> lists variables held constant during that step.
      </p>

      <CodeBlock
        lang="text"
        title="vapor/specs/InPlaceRotation.tla"
        code={CODE_TLA_ROTATION}
      />

      <RotationStateBridgeFigure />

      <h3>Closing the disconnected-spec gap with validate_trace.py</h3>
      <p>
        The classic failure mode of TLA+ in production engineering is the{" "}
        <strong>disconnected spec</strong>: an author checks a <code>.tla</code>{" "}
        model in January, TLC passes, and in March a refactor changes the Rust{" "}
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
        Model checkers like TLC verify every state inside small finite horizons
        (<code>MaxLeaseToken = 4</code>), leaving open arithmetic edge cases or
        tie-breaker bugs that only surface at <code>token = 50,000</code> or{" "}
        <code>9,999</code> basis points.
      </p>
      <p>
        Interactive theorem provers like <strong>Lean 4</strong> close that
        horizon by proving laws across <strong>unbounded</strong> types: every
        natural number <code>Nat</code>, every list length, and every
        basis-point tuple simultaneously. Rather than enumerating states, you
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
          Proves that <code>rankLt</code> forms a <strong>strict order</strong>{" "}
          (<code>irrefl</code>, <code>trans</code>, and <code>asymm</code>) and{" "}
          <code>rankLe</code> forms a <strong>non-strict total order</strong> (
          <code>refl</code>, <code>trans</code>, <code>antisymm</code>, and{" "}
          <code>total</code>) on <code>RankKey</code>. Passing a non-transitive
          comparator into Rust's <code>slice::sort_by</code> can panic or
          produce input-order-dependent rankings. Lean also proves{" "}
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
      <p>
        Where <code>validate_trace.py</code> connects TLA+ to Rust, a{" "}
        <strong>differential oracle</strong> (an independent reference binary
        fed identical inputs so any output mismatch flags a bug) connects Lean 4
        to TypeScript. Because Lean 4 is also a compiled functional language,{" "}
        <code>lake build</code> (Lean's package builder and kernel proof
        checker) compiles the proven <code>VaporTown.Auth.step</code> function
        into a native binary named <code>vaportown-oracle</code> (
        <code>specs/lean/Main.lean</code>).
      </p>
      <p>
        In <code>vaportown/tests/pbt/auth-pbt.test.ts</code>,{" "}
        <code>fast-check</code> generates 40 random command histories (up to 30
        magic-link, passkey, rotation, and revocation steps each), steps
        production TypeScript <code>stepAuthMachine</code>, pipes the same
        tab-separated history to <code>vaportown-oracle</code> over{" "}
        <code>stdin</code>/<code>stdout</code>, and asserts identical outcomes:
      </p>

      <CodeBlock
        lang="ts"
        title="vaportown/tests/pbt/auth-pbt.test.ts"
        code={CODE_LEAN_ORACLE}
      />

      <TufteNote label="Why we ban Mathlib">
        <p>
          Lean 4 CI jobs that take ten minutes almost always spend that time
          fetching or compiling <code>Mathlib</code>, Lean's sprawling
          mathematics archive covering topology and Galois theory. Protocol
          invariants need <code>Nat</code>, <code>Int</code>, <code>List</code>,{" "}
          <code>Option</code>, <code>simp</code> (equational rewriting), and{" "}
          <code>omega</code> (Lean's built-in solver for linear integer
          inequalities), all of which ship in the standard toolchain. Banning{" "}
          <code>Mathlib</code> keeps cold builds around ten seconds and cached
          CI runs at <strong>3 seconds</strong>.
        </p>
      </TufteNote>

      <SectionHeading id="kani-and-scope-bans">
        Proving byte bounds in Kani and banning UI proofs
      </SectionHeading>
      <p>
        Specifications and differential oracles guard state transitions, while
        low-level Rust parsers face memory and arithmetic hazards inside the
        implementation itself: <code>usize</code> underflows, out-of-bounds
        slice indexing, and integer overflows.
      </p>
      <p>
        <strong>Kani</strong> is a bit-precise symbolic model checker for Rust.
        Kani lowers Rust <code>MIR</code> (Mid-level Intermediate
        Representation, the compiler's typed control-flow graph) into{" "}
        <code>CBMC</code> (C Bounded Model Checker), which{" "}
        <strong>bit-blasts</strong> every integer and slice operation into a
        circuit of Boolean logic gates solved by a <code>SAT</code> solver.
        Writing <code>let p0: u16 = kani::any();</code> introduces a symbolic
        16-bit vector representing all <code>65,536</code> values at once. Two
        attributes bound the search: <code>#[kani::unwind(5)]</code> caps loop
        unrolling depth, and <code>kani::assume(final_idx &lt; 13)</code>{" "}
        restricts symbolic indices to the 13 valid <code>CSI</code> final bytes
        under test.
      </p>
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
        , Kani proves across all <code>65,536</code> two-byte feeds and all{" "}
        <code>65,536 × 65,536 × 13</code> <code>CSI</code> parameter
        combinations (<code>55.8 billion</code> symbolic inputs) that{" "}
        <code>VtScreen</code> never panics, cursor coordinates remain inside{" "}
        <code>(rows, cols)</code>, scrollback stays within{" "}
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
        glue. <code>vapor-tui</code> renders smooth capacity gauges and
        sparklines via <code>tiny-skia</code> (IEEE-754 <code>f32</code> cubic
        Bezier math) and pulls in transitive PNG <code>DEFLATE</code> encoders (
        <code>png</code> and <code>flate2</code>). Bit-blasting 32-bit
        floating-point multipliers and Huffman tables into Boolean SAT clauses
        exhausts solver memory without catching layout regressions. Restricting
        formal proofs to the <code>~5%</code> protocol and parser core keeps CI
        fast (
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
          <code>fast-check</code> shrinking rather than exhaustive proof.
        </li>
        <li>
          <strong>Adapter SQL and runtime seams:</strong> Proving a pure state
          machine in <code>@vaportown/domain</code> or <code>vapor-core</code>{" "}
          does not prove that a SQL query in <code>@vaportown/db</code> binds
          columns in the right order. Layer 4 exists specifically to test real{" "}
          <code>workerd</code> (Cloudflare's open-source Workers runtime) and{" "}
          <code>node:sqlite</code> migrations without mocks.
        </li>
      </ul>

      <SectionHeading id="ratchets-and-visual-journeys">
        Ratcheting CI clocks and rendered visual journeys
      </SectionHeading>
      <p>
        Passing every state invariant leaves open visual and performance
        regressions: unreadable muted text on warm paper, colliding icons on a{" "}
        <code>320px</code> phone, or a client bundle creeping from{" "}
        <code>112 kB</code> to <code>350 kB</code>.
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
          <code>ra check</code> and <code>ra walk</code> boot real browser
          viewports from <code>1440px</code> desktop down to <code>320px</code>{" "}
          mobile screens, open menus and dialogs, and measure computed WCAG
          contrast and horizontal overflow (
          <code>scrollWidth &lt;= innerWidth</code>). In{" "}
          <a
            href="https://github.com/vaportown/vaportown/commit/dbeecddf8869b6dff5c255c53eada06a60041cad"
            target="_blank"
            rel="noreferrer"
          >
            vaportown commit dbeecddf
          </a>
          , <code>ra check</code> caught narrow-screen glyph overlap and
          low-contrast code comments after unit and property tests passed (
          <a
            href="https://github.com/vaportown/vapor-mac/commit/c540614f5ed7d567da78522bf82fb76533d0dd94"
            target="_blank"
            rel="noreferrer"
          >
            vapor-mac commit c540614f
          </a>{" "}
          pairs <code>vapor doctor --json</code> with offscreen native
          scenarios). CI also runs a negative-control meta-test (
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
          , ten Linux x86_64 jobs run in parallel: scope detection (
          <code>5s</code>), TLA+ (<code>2s</code>), Lean 4 (<code>3s</code>),
          four DST shards (<code>17s</code> to <code>21s</code>), D1 integration
          (<code>17s</code>), 26 PBT suites (<code>23s</code>), and
          static/unit/build (<code>36s</code>), finishing in <code>40s</code>{" "}
          wall-clock (<code>28s</code> on{" "}
          <a
            href="https://github.com/vaportown/vaportown/actions/runs/47438293082"
            target="_blank"
            rel="noreferrer"
          >
            vaportown #40
          </a>
          , and <code>4s</code> job runtime path-gated on{" "}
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
          Latency, throughput, and binary limits fail CI on regression (
          <code>&lt;= 130 kB</code> gzip web bundle; <code>&lt;= 6 µs</code>{" "}
          <code>route_dispatch</code> p99 across <code>100</code> Rex sessions,
          ratcheted down three times across{" "}
          <code>50 -&gt; 25 -&gt; 10 -&gt; 6 µs</code> in{" "}
          <a
            href="https://github.com/vaportown/vapor/commit/b6d2dabc8f5a07959c0beb0eaf1c84ee5104bf57"
            target="_blank"
            rel="noreferrer"
          >
            vapor commit b6d2dabc
          </a>
          ; <code>&gt;= 130 MB/s</code> <code>vapor-vt</code> throughput floor;
          and <code>&lt;= 35 µs</code> <code>VaporMacCore</code> reducer p99 in{" "}
          <a
            href="https://github.com/vaportown/vapor-mac/commit/2fc846769d7a69f321737716b8e20523f93ccafa"
            target="_blank"
            rel="noreferrer"
          >
            vapor-mac commit 2fc84676
          </a>
          ). When an optimization leaves more than <code>20%</code> headroom,
          the budget runner prints a ratchet hint so the bound tightens; raising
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
