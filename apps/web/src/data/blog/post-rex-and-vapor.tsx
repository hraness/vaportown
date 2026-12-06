import { CodeBlock } from "../../components/CodeBlock";
import {
  RexEcosystemMapFigure,
  RexHourglassStackFigure,
  RexSwapTimelineFigure,
} from "../../components/blog/RexFigures";
import type { BlogPostDocument } from "./types";

const OSC_WIRE_FRAME_CODE = `ESC ] 7501 ; state=<idle|working|blocked|done|error> : app=<name>
             [: id=<id>] [: kind=<permission|question|auth>] [: progress=<0-100>]
             [: title=<base64>] [: msg=<base64>] BEL`;

const REX_CLIENT_CODE = `pub trait RexClient: Send + Sync {
    fn list_sessions(&self) -> Result<Vec<RexSessionInfo>, String>;
    fn create_session(
        &self, label: &str, cwd: &str, window_label: &str,
        pane_label: &str, task_id: &str, provider: ProviderKind,
    ) -> Result<RexSpawnResult, String>;
    fn create_window(
        &self, session_id: &str, cwd: &str, window_label: &str,
        pane_label: &str, task_id: &str, provider: ProviderKind,
    ) -> Result<RexSpawnResult, String>;
    #[allow(clippy::too_many_arguments)]
    fn split_block(
        &self, session_id: &str, window_id: &str, anchor_block_id: &str,
        direction: SplitDirection, cwd: &str, pane_label: &str,
        task_id: &str, provider: ProviderKind,
    ) -> Result<RexSpawnResult, String>;
    fn focus_block(
        &self, rex_session: &str, rex_window: Option<&str>, rex_block: Option<&str>,
    ) -> Result<FocusTaskResponse, String>;
    fn block_process(
        &self, _session_id: &str, _block_id: &str,
    ) -> Result<Option<BlockProcess>, String> {
        Ok(None)
    }
    fn rename_block(&self, _session_id: &str, _block_id: &str, _label: &str) -> Result<(), String> {
        Ok(())
    }
    fn close_block(&self, _session_id: &str, _block_id: &str) -> Result<(), String> {
        Ok(())
    }
}

pub fn rex_binary_candidates(path_var: Option<&std::ffi::OsStr>) -> Vec<PathBuf> {
    let mut candidates: Vec<PathBuf> = path_var
        .map(|paths| env::split_paths(paths).map(|dir| dir.join("rex")).collect())
        .unwrap_or_default();
    candidates.push(PathBuf::from(MACOS_REX_APP_BINARY));
    candidates
}

fn pane_command(
    task_id: &str, provider: ProviderKind, vapor_bin: &str, daemon_url: Option<&str>,
) -> Vec<String> {
    let mut command = vec![
        "--".to_string(),
        "/usr/bin/env".to_string(),
        format!("VAPOR_TASK_ID={task_id}"),
    ];
    if let Some(url) = daemon_url.map(str::trim).filter(|u| !u.is_empty()) {
        command.push(format!("VAPOR_DAEMON_URL={url}"));
    }
    command.extend([
        vapor_bin.to_string(),
        provider_cli_subcommand(provider).to_string(),
        "--task".to_string(),
        task_id.to_string(),
    ]);
    command
}`;

const ROUTING_TOML_CODE = `max_panes_per_window = 4
default_provider = "claude"

[buckets]
ci = ["ci", "test", "build", "release", "lint"]
ui = ["ui", "swift", "popover", "css", "svg"]
auth = ["auth", "login", "account", "oauth", "reset"]

[[rules]]
project = "vaportown"
prompt_contains = ["auth", "oauth", "session"]
set_window = "auth"
set_provider = "codex"`;

const OSC_SPOOF_CODE = `pub const CAPABILITY_REPLY: &str =
    "\\x1b]7501;?:states=idle,working,done,blocked,error:kinds=permission,question,auth\\x07";

fn absorb(&mut self, chunk: &[u8], answer_query: bool) {
    self.last_output = Instant::now();
    self.modes.feed(chunk);
    self.screen.feed(chunk);
    for frame in self.screen.take_status_frames() {
        match frame {
            StatusFrame::Query => {
                if answer_query {
                    let _ = self.write_bytes(CAPABILITY_REPLY.as_bytes());
                }
            }
            StatusFrame::Report(report) => {
                self.native_status = true;
                self.reported = Some(Status::from_report(&report));
            }
            StatusFrame::Clear { .. } => {
                self.native_status = true;
                self.reported = Some(Status::idle());
            }
        }
    }
}`;

const TERMINAL_REPORT_CODE = `fn forward(&self, bytes: &[u8]) {
    if !is_terminal_report(bytes) {
        let elapsed = u64::try_from(self.started.elapsed().as_millis()).unwrap_or(u64::MAX);
        self.last_typed_ms.store(elapsed.max(1), Ordering::Relaxed);
    }
    let Ok(target) = self.target.lock().map(|t| Arc::clone(&t)) else {
        return;
    };
    if let Ok(mut writer) = target.lock() {
        let _ = writer.write_all(bytes);
        let _ = writer.flush();
    };
}`;

const VT_SETTLED_SERVO_CODE = `fn settled(screen: &VtScreen) -> bool {
    screen.frame_complete() && screen.drawn_since_resize()
}

pub fn classify_claude_code(screen: &VtScreen) -> ClaudeCodeState {
    if !settled(screen) {
        return ClaudeCodeState::Unknown;
    }
    claude_code_state(
        &screen.visible_lines(),
        Some(screen.cols()),
        Some(screen.cursor()),
    )
}

impl FolderQuestion {
    #[must_use]
    pub fn next_step(&self) -> FolderStep {
        match self.selected.cmp(&self.accept) {
            std::cmp::Ordering::Equal => FolderStep::Confirm,
            std::cmp::Ordering::Less => FolderStep::MoveDown,
            std::cmp::Ordering::Greater => FolderStep::MoveUp,
        }
    }
}`;

const CLAUDE_PROBE_FLAGS_CODE = `pub const CLAUDE_USAGE_FLAGS: [&str; 15] = [
    "--setting-sources", "",
    "--safe-mode",
    "--restricted",
    "--tools", "",
    "--disallowedTools", "mcp__*",
    "--strict-mcp-config",
    "--mcp-config", r#"{"mcpServers":{}}"#,
    "--settings", r#"{"disableAllHooks":true}"#,
    "--prompt-suggestions", "false",
];

pub const CLAUDE_USAGE_ARGS: [&str; 7] = [
    "--no-session-persistence",
    "--output-format", "json",
    "--max-turns", "0",
    "-p", "/usage",
];`;

const SWAP_COMMIT_CODE = `RotationEffect::CheckOriginalBeforeStop => {
    while let Ok(PtyEvent::Output(chunk)) = active.rx.try_recv() {
        let _ = host_out.write_all(&chunk);
        let _ = host_out.flush();
        active.absorb(&chunk, false);
    }
    let still_limited =
        is_limit_state(classify(to_vt_provider(active.provider), &active.screen)).is_some();
    let transcript_advanced = rotation
        .watermark()
        .map(|wm| !stage::watermark_unchanged(wm).unwrap_or(true))
        .unwrap_or(false);

    let (next, _) = rotation.step(RotationInput::OriginalCheckResult {
        now_secs: now_secs(),
        still_limited,
        transcript_advanced,
        quota_renewed: false,
    });
    queue.extend(next);
}

RotationEffect::CommitInPlaceSwap { deliver_prompts, .. } => {
    active.kill_and_reap();
    let replacement = pending_pty
        .take()
        .ok_or_else(|| "missing replacement PTY during commit".to_string())?;
    *active = replacement;
    router.retarget(Arc::clone(&active.writer));
    let banner_line = format!("\\r\\n── Continued on {} ──\\r\\n", active.account.label);
    host_out.write_all(banner_line.as_bytes()).and_then(|()| host_out.flush())?;
    // ... emit swap notice and drain deliver_prompts into Child B
}`;

const RECEIPT_COMMANDS = `vapor pool status
vapor rex status
vapor dispatch "@vaportown tighten the PTY resize_epoch property tests"
vapor claude`;

const MARKDOWN_BODY = `## Thursday night and the end of waiting badges

Thursday evening is where single-account agent setups break. One Claude Max seat sits at 96 percent of its weekly quota window. Three active sessions across your laptop and a build host each have a good reason to spend the remaining 4 percent. A second paid Claude subscription sits idle in a separate configuration folder on the same machine, while a Codex Pro login has an untouched five-hour window.

None of the running panes can cross that credential boundary on their own. When the active window reaches 100 percent, the CLI prints a reset notice and halts mid-refactor. You have to kill the process, switch directories or environment variables, launch a fresh session, and re-explain twenty turns of architectural context by hand.

Across 2026, more than 300 open-source and commercial wrappers appeared on \`awesome-agent-orchestrators\` trying to tame terminal coding agents. Building on the "harness engineering" vocabulary popularized by Mitchell Hashimoto and OpenAI in February 2026, Birgitta Böckeler on \`martinfowler.com\` named this category the **outer harness**: everything wrapped around a vendor's inner CLI loop to manage sessions, attention, branches, and credentials.

For most of the year, outer harnesses differentiated themselves by drawing sidebar waiting badges or mirroring terminal prompts to a phone. By autumn, both features stopped being a product moat. On October 27, 2026, Mitchell Hashimoto shipped \`OSC 7501\` ("Program Status") in Ghostty 1.4 alongside Superlogical's **Rex** (announced July 29, 2026). Any CLI inside a terminal could emit structured lifecycle frames (\`idle\`, \`working\`, \`blocked\`, \`done\`, and \`error\`) through standard stdout escape sequences:

\`\`\`text
${OSC_WIRE_FRAME_CODE}
\`\`\`

Over the same stretch, Anthropic shipped \`claude agents\` and Remote Control, while OpenAI shipped \`codex app-server\` and \`/rc\`. Attention rings and phone approval relays became standard capabilities of the terminal multiplexer and the first-party CLI.

Other wrapper strategies hit structural trade-offs of their own:

1. **Dedicated outer-harness workspaces and relays** solved real branch and mobility problems while stopping short of subscription continuity. Native macOS Swift tools like \`Conductor\` and WebSocket workspaces like \`T3 Code\` (\`npx t3\`) deliver sharp Git-worktree isolation and PR diff views. \`cmux\` embeds \`libghostty\` inside a native Swift/AppKit shell with Unix-socket JSON-RPC, and \`Paseo\` pairs local inner CLIs with an open-source E2EE relay to mobile, web, and \`@getpaseo/cli\`. Yet each spawned agent subprocess remains bound to a single signed-in account.
2. **Metered API gateways and consumer OAuth proxies** split along a sharp compliance line. Gateways like \`LiteLLM\` and \`OpenRouter\` route across ToS-compliant API keys at per-token API prices, forfeiting flat-rate CLI subscription economics. Meanwhile, proxies like \`Auto\` that extracted consumer OAuth tokens into server-held stores ran into Anthropic's January 9 and spring 2026 enforcement waves, while hosted wrappers like Terragon shut down and others froze into read-only archives.

## Five layers where agent state can live

Every first-party vendor tool stops at two hard seams: its own binary and one signed-in subscription per running session. \`claude agents\` coordinates \`claude\` subprocesses under one Anthropic login. \`codex app-server\` exposes JSON-RPC state for one \`CODEX_HOME\`. \`agy usage --json\` inspects one Google profile. None of them will pool flat-rate seats across accounts, hand a stalled Claude turn to a backup Claude login inside your active pane, or fall back to Codex when every Anthropic window is saturated.

Asking where session state executes and who holds the model credential divides the 2026 ecosystem into five architectural layers:

| Layer | Representative tools | State owner | Execution locus | Credential path | Behavior at 100% quota |
| --- | --- | --- | --- | --- | --- |
| L1 · Terminals & muxes | Superlogical Rex, Ghostty 1.4, tmux, Kitty, Zellij 0.46, tuios | PTY server + JSON or tmux layout tree | Local or SSH host | Host OS environment | Renders \`OSC 7501\` state; no quota visibility |
| L2 · Inner CLIs | Claude Code, Codex CLI, Antigravity (\`agy\`), OpenCode | Vendor CLI loop + \`.jsonl\` rollouts | Local PTY process | 1 native keychain/dir (OpenCode: API keys, Copilot, ChatGPT Plus/Pro, local models) | Halts composer until 5h or weekly window resets |
| L3 · GUIs & relays | Conductor, T3 Code, Paseo, Happy, cmux | App DB, worktree UI, socket RPC, or E2EE relay | Local CLI subprocess | Single-login local vendor CLI child | Displays blocked badge; manual restart |
| L4 · Cloud & HTTP | Devin, Factory, Cursor Cloud, LiteLLM, OpenRouter, Auto | Remote Linux VM or HTTP proxy | Cloud container or proxy | Metered API keys (LiteLLM/OpenRouter) or extracted OAuth (Auto) | Per-token overage billing or OAuth ban exposure |
| L5 · Vapor | \`vapor\` CLI, \`vapord\`, \`Vapor.app\` | Loopback \`PoolLedger\` + \`PtySessionRunner\` | Local PTY (Rex or POSIX) | Isolated native CLI dirs (0 proxied bytes) | Ranks pool, boots shadow PTY, swaps inside pane |

Plotting execution locus against multi-subscription continuity exposes an unoccupied upper-left zone. Rex sits at \`(0.90, 1.55)\`: local, persistent, and programmable, with zero entanglement in model credentials. \`Paseo\` stays inside the local credential boundary at \`(1.95, 1.10)\`, while Claude Code, Codex, and Antigravity sit between \`(1.25, 2.35)\` and \`(1.55, 4.05)\`. \`OpenCode\` sits at \`(3.35, 4.55)\`, supporting API keys, GitHub Copilot, ChatGPT Plus/Pro, and local models, without official Claude Max consumer OAuth. **Vapor** occupies \`(0.90, 8.85)\`, directly above Rex and the inner CLIs, pooling flat-rate seats and rotating live sessions without intercepting a byte of HTTPS model traffic.

## Building on Superlogical Rex without tight coupling

Superlogical's **Rex** (built by Mitchell Hashimoto, Jack Pearkes, Alasdair Monk, and Hector Simpson) is formidable on its own. It pairs \`libghostty\` GPU terminal rendering with a persistent \`Rex Server\` daemon that survives GUI restarts and SSH drops. Out of the box, Rex ships port forwarding via \`rex forward\` (\`com.superlogical.tunnel\`), remote filesystem mounts via \`rex mount\` (\`com.superlogical.fs\`), a native iOS client, \`OSC 7501\` status badges, and an explicit JSON layout tree: \`Server -> Session -> Window -> Layers[tiled] -> Split Tree -> Block\`.

Vapor treats Rex as a peer workspace layer when present and steps out of the way when absent. Inside \`vapord\`, every Rex interaction passes through the eight-method \`trait RexClient\` (\`crates/vapord/src/rex_client.rs\` at \`vapor@c5f2c86\`). \`vapord\` calls \`RexClient\` only for workspace layout, session discovery, focus, and block relabeling (\`dispatch\`, \`focus\`, \`projects\`, \`hosts\`, and \`rename\`), never on the hot path of PTY byte monitoring or account rotation.

\`\`\`rust
${REX_CLIENT_CODE}
\`\`\`

Making that boundary dependable on real workstations meant solving four operational edge cases between \`vapord\`, \`Rex.app\`, and long-lived \`Rex Server\` daemons:

### 1. Defending against Rex's two-binary version skew

On macOS, Rex places two \`rex\` executables on disk: one injected onto \`PATH\` by the running \`Rex Server\` when spawning child shells, and a second bundled inside \`/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/rex\`. When Sparkle updates \`Rex.app\` in the background before you restart your persistent \`Rex Server\`, the app-bundle binary speaks a newer wire protocol than the live socket. \`rex_binary_candidates\` scans \`PATH\` directories first and falls back to \`MACOS_REX_APP_BINARY\` only when \`PATH\` lacks an executable \`rex\`.

### 2. Avoiding silent flag drops, argv leaks, and phantom server boots

Across Rex releases, older CLIs reject \`--env\` and older servers accept and discard \`--env\` flags without reporting an error. \`pane_command\` avoids \`--env\` altogether by placing \`-- /usr/bin/env VAPOR_TASK_ID=<id> vapor <provider> --task <id>\` after \`--\`, which every Rex server executes verbatim. Passing only the opaque \`task_id\` keeps your prompts and repository context out of \`ps aux\` listings. Once the block boots, \`vapor\` fetches its prompt over loopback \`GET /v1/tasks/<id>\` and reports its \`PID\` plus \`REX_BLOCK\`. Every inspection query appends \`--autostart=false --timeout=2s\` so \`vapord\` never hangs on a wedged socket or boots an unexpected \`Rex Server\` when you work in another terminal.

### 3. Self-organizing 2x2 tiled splits and tracked dead-pane reclamation

\`route_dispatch\` (\`crates/vapor-core/src/dispatch.rs\`) is a pure, zero-I/O planner. Given a prompt and live \`RexSessionInfo\` snapshots, it resolves the target project (\`--project\`, \`@project\` prefix, longest known-project or Rex session match, or \`"scratch"\`), classifies the window bucket (\`ci\`, \`ui\`, \`auth\`, or \`main\`), and enforces \`DEFAULT_MAX_PANES_PER_WINDOW = 4\`.

Four panes tile into a readable 2x2 grid using normalized \`[x, y, w, h]\` slot coordinates in thousandths of window width and height, splitting \`Right\` first and then \`Below\`. Before spilling a fifth task into \`<bucket>-2\`, \`mark_reusable_slots\` (\`crates/vapord/src/state.rs\`) inspects up to \`MAX_REUSE_CHECKS = 8\` tracked \`TaskOrigin::Dispatch\` tasks already in \`TaskState::Exited\`. Only after \`rex block call -s <sess> -b <blk> process\` confirms \`BlockProcess::Exited\` does \`RoutePlacement::SplitBlock\` set \`replaces_anchor = true\`, split beside the finished pane, and close the dead block. Untracked shells you opened by hand are never touched or closed.

\`\`\`toml
${ROUTING_TOML_CODE}
\`\`\`

Declarative \`RoutingRule\` entries in \`~/.config/vapor/routing.toml\` use \`#[serde(deny_unknown_fields)]\`, matching \`project\`, \`cwd_prefix\`, \`prompt_contains\`, and \`provider\` to override \`set_window\` or \`set_provider\`. For custom logic, hook plugins live in \`$VAPOR_HOME/plugins/<name>/plugin.toml\` (\`mode = "hook"\`, \`capabilities = ["route_dispatch"]\`). \`vapord\` pipes \`RouteDispatchPluginRequest\` on stdin and parses \`RouteOverride\` from stdout under a 1.5-second timeout. Internally, \`ResolvedDispatch\` separates logical \`RouteIntent\` (the base bucket before spill numbering) from \`RoutePlan\`, so a spilled \`ui-2\` window in one session never leaks \`ui-2\` as the bucket name into another project.

### 4. GUI-filtered click-to-focus and OSC 7501 capability spoofing

Clicking a blocked task in \`Vapor.app\` runs \`focus_block\`. It locates the live \`block_id\` across renamed sessions or moved tabs, runs \`rex focus\`, filters \`rex client ls --json\` for \`kind == "app"\` (ignoring transient CLI peers), and executes \`rex -C <gui_client_id> do session.select\`.

Outside Rex, nothing breaks. Running \`vapor claude\`, \`vapor codex\`, or \`vapor agy\` in Ghostty, iTerm2, Kitty, Alacritty, \`tmux\`, or a Linux SSH shell auto-adopts the session into \`vapord\` via \`POST /v1/sessions/adopt\`. If \`vapord\` is stopped, \`VaporClient\` falls back to \`LocalPoolStore\`, writing atomic state snapshots via an in-memory mutex and sibling temp-file rename to \`~/.vapor/pool.json\`. Better yet, when \`!rex_env.is_inside_rex()\` holds, \`PtySessionRunner\` answers the child CLI's startup \`OSC 7501 ; ?\` capability query on the terminal's behalf:

\`\`\`rust
${OSC_SPOOF_CODE}
\`\`\`

Because the child CLI receives a valid capability reply on its PTY stdin, Claude Code, Codex, and Antigravity emit structured \`working\`, \`idle\`, and \`blocked\` frames inside iTerm2, Alacritty, Kitty, \`tmux\`, and Linux SSH shells.

## Seven PTY problems between bytes and state

Sitting between your terminal and a full-screen TUI means every misread escape sequence corrupts rendering, drops keystrokes, or misfires an automated action. Seven specific systems problems shaped \`vapor-vt\`, \`vapor-providers\`, and \`vapor\`.

### 1. Raw-mode staircase newlines and terminal report chatter on stdin

\`RawModeGuard\` (\`crates/vapor/src/host_tty.rs\`) switches host \`STDIN_FD\` into \`cfmakeraw\` and installs async-signal-safe \`SIGTERM\`, \`SIGHUP\`, and \`SIGQUIT\` handlers guarded by \`try_lock\`. Without signal-safe termios restoration, a killed wrapper strands your shell in raw mode with staircase \`\\n\` newlines and disabled echo.

Once raw mode is active, terminals write automatic query replies onto \`stdin\` whenever a child TUI probes capabilities. A Primary Device Attributes reply like \`\\x1b[?62;22c\` (\`DA1\`), \`XTVERSION\`, Kitty keyboard flags (\`CSI ? flags u\`), \`DECRPM\`, cursor position reports, focus events (\`CSI I\` and \`CSI O\`), SGR mouse packets, and \`OSC 4/10-19/52/7501\` responses all arrive on \`stdin\` alongside your typing. \`is_terminal_report(bytes)\` forwards those replies to the child PTY without bumping \`InputRouter.last_typed_ms\`, so terminal chatter never fools autopilot continuation into thinking you pressed a key:

\`\`\`rust
${TERMINAL_REPORT_CODE}
\`\`\`

In the outbound direction, \`TermModes\` tracks DEC Private Mode 1 (\`DECCKM\`, \`\\x1b[?1h\`) and Mode 2004 (bracketed paste, \`\\x1b[?2004h\`). When \`DECCKM\` is active, automated arrow keys switch from CSI \`\\x1b[B\` to SS3 \`\\x1bOB\`. When bracketed paste is active, multi-line continuation prompts wrap inside \`\\x1b[200~...\\x1b[201~\` so embedded newlines never submit a half-pasted prompt early.

### 2. 2D structural screen geometry and column-2 cursor disambiguation

Line-oriented regex scrapers false-fire the moment an agent quotes \`"5-hour limit"\` in a commit message or reads its own test suite. \`VtScreen\` maintains a bounded 256-line scrollback buffer and Kani-verified 2D character grid (\`crates/vapor-vt/src/screen.rs\`), classifying screens strictly by row geometry. A live \`FolderTrustDialog\` must be the bottom-most block under a full-width \`─\` rule, and a live Claude Code composer sits framed between two horizontal rules above \`STATUS_ROWS\`.

Even idle composer placeholders require cursor coordinates. When Claude Code displays \`❯ Try "fix lint errors"\`, it parks the terminal cursor on **column 2** (directly on the \`T\` of \`Try\`, right after \`❯ \`). If you type those exact characters yourself, the cursor sits past the closing quote. \`classify_claude_code\` inspects \`screen.cursor()\` so a user draft is never mistaken for an \`EmptyInputBox\`.

### 3. Synchronized frames, chunk splitting, and 100-to-44-column SIGWINCH tears

Kernel PTY reads split multi-byte UTF-8 glyphs and \`CSI\` or \`OSC\` sequences at arbitrary byte offsets; \`vapor-vt\` verifies chunk-split invariance with \`proptest\` across randomized slice boundaries. Even with a byte-exact parser, resizing a pane from 100 columns down to 44 columns during a drag leaves clipped pre-resize lines in the buffer until the child TUI redraws for the narrower width. \`settled(screen)\` gates classification on four invariants: \`!synchronized\` (outside DEC Private Mode 2026 \`\\x1b[?2026h\` ... \`\\x1b[?2026l\`), \`ParserState::Ground\`, \`utf8_len == 0\`, and \`drawn_since_resize()\` via \`resize_epoch\`, while ignoring SGR-only spinner color ticks.

\`\`\`rust
${VT_SETTLED_SERVO_CODE}
\`\`\`

### 4. Closed-loop 1-key visual servoing across incompatible defaults

Startup workspace-trust dialogs differ across vendors in a hazardous way. Claude Code opens with its pointer \`❯\` on row 0 (\`1. No, exit\`), whereas Codex and Antigravity open with \`❯\` on row 0 (\`Yes\`). A macro that blindly sends \`\\r\` exits Claude Code; a macro that blindly sends \`Down + Enter\` declines Codex.

\`FolderQuestion::names_only\` checks every displayed path against canonicalized \`allowed_folders\` (resolving macOS \`/tmp\` versus \`/private/tmp\` symlinks and Codex middle-ellipsis shortening). \`FolderAnswerer\` then servos one keystroke per distinct settled \`FolderQuestion\` reading: under \`Pace::default()\`, it waits 250ms on \`❯ 1. No, exit\`, sends \`\\x1b[B\`, waits 550ms (\`settle + settle_per_move\`) after observing \`❯ 2. Yes, I trust this folder\`, and only then sends \`\\r\`.

### 5. Single-candidate JSONL pairing and TurnFailure hashing

Neither Claude Code nor Codex exposes an API naming which \`.jsonl\` rollout file belongs to a child PID. \`session_conversation\` (\`crates/vapor-providers/src/conversation.rs\`) scans regular \`.jsonl\` files modified since \`started - 2s\` under \`CLAUDE_CONFIG_DIR/projects/<slug>\` or \`CODEX_HOME/sessions/\` and returns \`None\` whenever \`candidates.len() != 1\`. When two sessions share a folder under the same account, refusing ambiguity guarantees Vapor never acts on a sibling pane's conversation.

On uniquely paired files, \`claude_turn_failure\` and \`codex_turn_failure\` (\`crates/vapor-providers/src/interrupted.rs\`) parse the trailing 512 KiB into a \`TurnFailure\` struct tagged with \`FailureKind::Transient\` or \`FailureKind::UsageLimit\`. \`failure_id\` hashes \`(provider, timestamp, extra)\` with SHA-256 (falling back to \`(provider, line)\` only when a record carries no RFC 3339 timestamp), retrying transient HTTP 529 overloads or sleep disconnects via \`15s * 2^k\` exponential backoff while routing \`FailureKind::UsageLimit\` to account rotation.

### 6. Zero-turn, hook-isolated background usage probes

Accurate pre-dispatch ranking requires fresh quota readings without spending tokens or firing repository hooks. \`vapord\` polls enrolled accounts concurrently in a Tokio \`JoinSet\` capped at 8 seconds (\`crates/vapord/src/probe.rs\`): \`agy usage --json\` (with \`AGY_CLI_DISABLE_AUTO_UPDATE=true\`), \`codex app-server\` \`account/rateLimits/read\` over stdio JSON-RPC, and \`claude -p /usage --max-turns 0\` locked down with 15 isolation arguments:

\`\`\`rust
${CLAUDE_PROBE_FLAGS_CODE}
\`\`\`

### 7. Off-screen shadow admission and NoStaleOriginalStop

Killing Child A the moment a limit notice appears flashes a blank pane, strands you if Child B is also exhausted, and risks killing an original session whose quota renewed mid-boot. Vapor eliminates all three failure modes by qualifying Child B off-screen inside \`pending_pty\`.

## Rotating accounts off-screen inside one pane

When \`PtySessionRunner\` observes a settled limit state inside Rex block \`b9\`, it drives the state machine formalized in \`specs/InPlaceRotation.tla\` (\`NoStaleOriginalStop\`, \`KeepTypedReplacement\`, \`NoLostQueuedPrompts\`, and \`MonotonicSwapEpoch\`). For Codex seats with a banked reset offer, \`on_claim_reset\` attempts inline redemption over \`codex app-server\` JSON-RPC first so the session continues without spawning a second process.

When rotation moves to a backup seat, \`PoolLedger\` orders candidates by a deterministic six-field \`RankKey\` (\`crates/vapor-core/src/ranking.rs\`): \`demoted_5h\` (5-hour usage at or above 90 percent demoted), \`bucket\` (\`Spare < Unknown < Even < Short\`), \`spare_score: Reverse<i128>\` scaled by \`SCORE_SCALE = 10^12\`, \`active_sessions\`, \`remaining_bps\`, and \`account_id\`. Strict total ordering, 5-hour demotion (\`demoted_always_after_healthy\`), and bucket priority (\`spare_beats_short\`) are machine-checked in Lean 4 (\`proofs/VaporProofs/Ranking.lean\`). Whenever \`ctx.has_queued_images && !account.supports_images\` holds because \`[Image #1]\` is queued, the allocator skips fallback adapters that lack image-attachment handoff.

Under \`Pace::default()\`, an illustrative swap from \`claude:personal\` to \`claude:work\` completes in 1.65 seconds inside Rex block \`b9\`:

| Timestamp | Track | Runtime action and verified guard |
| --- | --- | --- |
| \`t = 0.00s\` | Child A + \`vapor-vt\` | \`classify_claude_code\` reads \`ClientResetWait\` on a settled grid; Codex sessions try inline \`app-server\` reset redemption first. |
| \`t = 0.08s\` | \`vapord\` \`PoolLedger\` | Ranks eligible seats with the six-field \`RankKey\` (\`SCORE_SCALE = 10^12\`) and issues a fenced \`LeaseToken\` for \`claude:work\`. |
| \`t = 0.18s\` | Disk staging | Captures \`TranscriptWatermark { path, inode, byte_len }\` on Child A's JSONL file and writes \`0600\` \`handoff.json\` (20 turns + 80-line VT tail). |
| \`t = 0.22s\` | Shadow Child B | Spawns \`claude\` (\`CLAUDE_CONFIG_DIR\` set to \`claude:work\`) off-screen in \`pending_pty\` at exact \`TermSize(rows, cols)\`; Child A stays visible. |
| \`t = 0.56s..1.46s\` | Off-screen \`FolderAnswerer\` | Waits 250ms on \`❯ 1. No, exit\`, sends \`\\x1b[B\`, waits 550ms on \`❯ 2. Yes, I trust this folder\`, sends \`\\r\`, and reaches \`AdmissionResult::Admitted\`. |
| \`t = 1.52s\` | \`CheckOriginalBeforeStop\` | Drains \`active.rx\` and verifies \`still_limited && watermark_unchanged\` (\`NoStaleOriginalStop\`); retires \`pending_pty\` without side effects if Child A wrote new bytes. |
| \`t = 1.65s..2.00s\` | \`CommitInPlaceSwap\` | Reaps Child A, promotes \`pending_pty\` to \`*active\`, retargets \`InputRouter\`, prints \`── Continued on claude:work ──\` (\`1.65s..1.78s\`), increments \`SwapEpoch\`, and drains \`deliver_prompts\`. |

\`\`\`rust
${SWAP_COMMIT_CODE}
\`\`\`

If \`claude:work\` also reports a quota cap during \`wait_for_replacement_admission\`, \`RotationInput::ReplacementLimited\` retires \`pending_pty\` off-screen and advances to the next candidate (including cross-provider fallback between Claude Code and Codex when \`allow_cross_provider\` is enabled), without blanking Rex block \`b9\`.

## What Vapor leaves to your terminal and editor

Outer harnesses bloat when they try to become your IDE, your Git client, your terminal emulator, and your cloud billing middleman at once. Vapor refuses four jobs by design:

- **Not a code editor or diff viewer.** Write code and inspect diffs in Zed, Cursor, Neovim, or GitHub pull requests where language servers and review tools belong.
- **Not a Git-worktree GUI.** If you like visual worktree diff panels in \`Conductor\` or \`T3 Code\`, set their agent command to \`vapor claude\` or \`vapor codex\` so each worktree inherits pooled continuity; if you prefer tiled panes, dispatch directly into Rex.
- **Not a forked terminal binary.** Vapor pairs with Superlogical Rex when you want \`libghostty\` GPU rendering, persistent remote sessions, \`rex forward\`, and 2x2 task splits, while running with identical continuity guarantees inside Ghostty, iTerm2, Kitty, Alacritty, \`tmux\`, and SSH.
- **Not an HTTP model proxy.** Prompts, tool outputs, and OAuth credentials travel directly from unmodified \`claude\`, \`codex\`, and \`agy\` binaries to Anthropic, OpenAI, and Google over TLS.

Inspect your enrolled subscription pool, verify Rex session detection, route a task into a self-organizing Rex 2x2 split, or wrap an interactive session in any POSIX terminal:

\`\`\`sh
${RECEIPT_COMMANDS}
\`\`\``;

export const POST_REX_AND_VAPOR: BlogPostDocument = {
  slug: "rex-and-the-layer-above-the-harness",
  title: "Rex, PTY monitoring, and the layer above the outer harness",
  dek: "Three hundred agent wrappers shipped in 2026, yet every vendor CLI stops at one account per pane. Vapor pools subscriptions and rotates live sessions inside Rex or any PTY.",
  category: "Systems engineering",
  publishedAt: "2026-12-06",
  readingMinutes: 16,
  indexable: true,
  headings: [
    {
      id: "thursday-night-scar",
      label: "Thursday night and the end of waiting badges",
    },
    {
      id: "five-layers",
      label: "Five layers where agent state can live",
    },
    {
      id: "rex-loose-coupling",
      label: "Building on Superlogical Rex without tight coupling",
    },
    {
      id: "seven-pty-problems",
      label: "Seven PTY problems between bytes and state",
    },
    {
      id: "shadow-pty-rotation",
      label: "Rotating accounts off-screen inside one pane",
    },
    {
      id: "non-goals",
      label: "What Vapor leaves to your terminal and editor",
    },
  ],
  highlights: [
    "13 agent tools mapped across 5 architectural state layers",
    "8-method trait RexClient seam with zero hard Rex dependency",
    "7 PTY guards from raw-mode DA1 filtering to DEC 2026 gates",
    "Off-screen shadow-PTY rotation with 6-field Lean-proven ranking",
  ],
  review: {
    author: "Vapor Engineering",
    reviewer: "Gemini 4 Carbon adversarial systems review",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-06",
  },
  markdownBody: MARKDOWN_BODY,
  renderBody: () => (
    <div className="vb-prose">
      <h2 id="thursday-night-scar">
        Thursday night and the end of waiting badges
      </h2>

      <p>
        Thursday evening is where single-account agent setups break. One Claude
        Max seat sits at 96 percent of its weekly quota window. Three active
        sessions across your laptop and a build host each have a good reason to
        spend the remaining 4 percent. A second paid Claude subscription sits
        idle in a separate configuration folder on the same machine, while a
        Codex Pro login has an untouched five-hour window.
      </p>

      <p>
        None of the running panes can cross that credential boundary on their
        own. When the active window reaches 100 percent, the CLI prints a reset
        notice and halts mid-refactor. You have to kill the process, switch
        directories or environment variables, launch a fresh session, and
        re-explain twenty turns of architectural context by hand.
      </p>

      <p>
        Across 2026, more than 300 open-source and commercial wrappers appeared
        on <code>awesome-agent-orchestrators</code> trying to tame terminal
        coding agents. Building on the &ldquo;harness engineering&rdquo;
        vocabulary popularized by Mitchell Hashimoto and OpenAI in February
        2026, Birgitta Böckeler on <code>martinfowler.com</code> named this
        category the <strong>outer harness</strong>: everything wrapped around a
        vendor&rsquo;s inner CLI loop to manage sessions, attention, branches,
        and credentials.
      </p>

      <p>
        For most of the year, outer harnesses differentiated themselves by
        drawing sidebar waiting badges or mirroring terminal prompts to a phone.
        By autumn, both features stopped being a product moat. On October 27,
        2026, Mitchell Hashimoto shipped <code>OSC 7501</code> (&ldquo;Program
        Status&rdquo;) in Ghostty 1.4 alongside Superlogical&rsquo;s{" "}
        <strong>Rex</strong> (announced July 29, 2026). Any CLI inside a
        terminal could emit structured lifecycle frames (<code>idle</code>,{" "}
        <code>working</code>, <code>blocked</code>, <code>done</code>, and{" "}
        <code>error</code>) through standard stdout escape sequences:
      </p>

      <CodeBlock
        lang="text"
        title="OSC 7501 wire frame · vapor@c5f2c86 · crates/vapor-vt/src/osc7501.rs"
        code={OSC_WIRE_FRAME_CODE}
      />

      <p>
        Over the same stretch, Anthropic shipped <code>claude agents</code> and
        Remote Control, while OpenAI shipped <code>codex app-server</code> and{" "}
        <code>/rc</code>. Attention rings and phone approval relays became
        standard capabilities of the terminal multiplexer and the first-party
        CLI.
      </p>

      <p>
        Other wrapper strategies hit structural trade-offs of their own.
        Dedicated outer-harness GUIs and relays solved branch review and remote
        reachability while stopping short of subscription continuity: native
        macOS Swift tools like <code>Conductor</code> and WebSocket workspaces
        like <code>T3 Code</code> (<code>npx t3</code>) offer dedicated
        Git-worktree diff panels, <code>cmux</code> embeds{" "}
        <code>libghostty</code> inside a native Swift/AppKit app with
        Unix-socket JSON-RPC, and <code>Paseo</code> pairs local inner CLIs with
        an open-source E2EE relay to mobile, web, and{" "}
        <code>@getpaseo/cli</code>. Yet every spawned agent process remains tied
        to one signed-in account. Meanwhile, ToS-compliant API gateways (
        <code>LiteLLM</code>, <code>OpenRouter</code>) bill per token rather
        than pooling flat-rate CLI seats, whereas proxies like <code>Auto</code>{" "}
        that extracted consumer OAuth tokens into server stores ran into
        Anthropic&rsquo;s January 9 and spring 2026 enforcement waves, alongside
        hosted shutdowns like Terragon.
      </p>

      <h2 id="five-layers">Five layers where agent state can live</h2>

      <p>
        Every first-party vendor tool stops at two hard seams: its own binary
        and one signed-in subscription per running session.{" "}
        <code>claude agents</code> coordinates <code>claude</code> subprocesses
        under one Anthropic login. <code>codex app-server</code> exposes
        JSON-RPC state for one <code>CODEX_HOME</code>.{" "}
        <code>agy usage --json</code> inspects one Google profile. None of them
        will pool flat-rate seats across accounts, hand a stalled Claude turn to
        a backup Claude login inside your active pane, or fall back to Codex
        when every Anthropic window is saturated.
      </p>

      <p>
        Asking where session state executes and who holds the model credential
        divides the 2026 ecosystem into five architectural layers:
      </p>

      <ol>
        <li>
          <strong>
            L1 · Terminals and multiplexers (Superlogical Rex, Ghostty 1.4,
            tmux, Kitty, Zellij 0.46, tuios):
          </strong>{" "}
          Owns PTY file descriptors, GPU-rendered character grids, split trees,
          Tailscale or SSH persistence, and <code>OSC 7501</code> tab badges.
          Unaware of model quotas or conversation transcripts.
        </li>
        <li>
          <strong>
            L2 · Vendor inner harnesses (Claude Code, Codex CLI, Antigravity,
            OpenCode):
          </strong>{" "}
          Owns the tool loop, local file edits, and <code>.jsonl</code> session
          rollouts. First-party CLIs bind one credential directory per PID;{" "}
          <code>OpenCode</code> connects via API keys, GitHub Copilot, ChatGPT
          Plus/Pro, and local models (without official Claude Max consumer
          OAuth).
        </li>
        <li>
          <strong>
            L3 · Worktree GUIs and mobile relays (Conductor, T3 Code, Paseo,
            Happy, cmux):
          </strong>{" "}
          Adds Git-worktree diff UIs (<code>Conductor</code>,{" "}
          <code>T3 Code</code>), scriptable macOS terminal chrome (
          <code>cmux</code>), or E2EE mobile/web relays (<code>Paseo</code>)
          around local inner CLIs, keeping one login per agent process.
        </li>
        <li>
          <strong>
            L4 · Cloud VM sandboxes and HTTP gateways (Devin, Factory, Cursor
            Cloud, LiteLLM, OpenRouter, Auto):
          </strong>{" "}
          Moves execution into remote containers (giving up local macOS
          toolchains, <code>Simulator.app</code>, hardware keys, and local CLI
          seats) or routes HTTP traffic through metered API gateways (
          <code>LiteLLM</code>, <code>OpenRouter</code>) or consumer OAuth
          extractors (<code>Auto</code>).
        </li>
        <li>
          <strong>
            L5 · Loosely coupled continuity and subscription control plane
            (Vapor):
          </strong>{" "}
          Sits above Rex (or any POSIX terminal) and unmodified vendor CLIs.
          Pools flat-rate seats via isolated native config directories (
          <code>CLAUDE_CONFIG_DIR</code>, <code>CODEX_HOME</code>, and{" "}
          <code>~/.gemini/antigravity-cli</code>), tiles tasks into panes, and
          rotates exhausted sessions in place with zero HTTP proxying.
        </li>
      </ol>

      <RexEcosystemMapFigure />

      <figure className="vb-figure" id="fig-layer-matrix">
        <div className="vb-fig-head">
          <div className="vb-fig-head-main">
            <p className="vb-fig-kicker">
              Table 1 · State ownership and failure modes across the five layers
            </p>
            <h3 className="vb-fig-title">
              Where credentials, layouts, and quota transitions terminate
            </h3>
          </div>
        </div>
        <div className="vb-fig-body">
          <div className="vb-scroll">
            <table className="vb-table" style={{ minWidth: "620px" }}>
              <thead>
                <tr>
                  <th scope="col">Layer</th>
                  <th scope="col">Representative tools</th>
                  <th scope="col">State owner</th>
                  <th scope="col">Execution locus</th>
                  <th scope="col">Credential path</th>
                  <th scope="col">Behavior at 100% quota</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>L1 · Terminals</strong>
                  </td>
                  <td>Rex, Ghostty 1.4, tmux, Kitty, Zellij 0.46</td>
                  <td>PTY server + JSON or tmux layout tree</td>
                  <td>Local or SSH host</td>
                  <td>Host OS environment</td>
                  <td>Renders OSC 7501 state; no quota visibility</td>
                </tr>
                <tr>
                  <td>
                    <strong>L2 · Inner CLIs</strong>
                  </td>
                  <td>Claude Code, Codex CLI, Antigravity, OpenCode</td>
                  <td>CLI process + local .jsonl transcript</td>
                  <td>Local PTY process</td>
                  <td>1 native keychain/dir or API/Copilot key</td>
                  <td>Halts composer until 5h or weekly window resets</td>
                </tr>
                <tr>
                  <td>
                    <strong>L3 · GUIs &amp; relays</strong>
                  </td>
                  <td>Conductor, T3 Code, Paseo, Happy, cmux</td>
                  <td>Worktree UI, socket RPC, or E2EE relay</td>
                  <td>Local CLI child</td>
                  <td>Single-login vendor CLI subprocess</td>
                  <td>Displays blocked badge; manual session restart</td>
                </tr>
                <tr>
                  <td>
                    <strong>L4 · Cloud &amp; HTTP</strong>
                  </td>
                  <td>Devin, Factory, LiteLLM, OpenRouter, Auto</td>
                  <td>Remote Linux VM or HTTP proxy</td>
                  <td>Cloud VM / proxy</td>
                  <td>Metered API key or extracted OAuth grant</td>
                  <td>Per-token overage billing or OAuth ban exposure</td>
                </tr>
                <tr>
                  <td>
                    <strong>L5 · Vapor</strong>
                  </td>
                  <td>vapor CLI, vapord, Vapor.app</td>
                  <td>Loopback PoolLedger + PtySessionRunner</td>
                  <td>Local PTY (Rex/POSIX)</td>
                  <td>Isolated native CLI dirs (0 proxied bytes)</td>
                  <td>Ranks pool, boots shadow PTY, swaps inside pane</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </figure>

      <h2 id="rex-loose-coupling">
        Building on Superlogical Rex without tight coupling
      </h2>

      <p>
        Superlogical&rsquo;s <strong>Rex</strong> (built by Mitchell Hashimoto,
        Jack Pearkes, Alasdair Monk, and Hector Simpson) stands on its own as a
        workstation and remote terminal multiplexer. It combines{" "}
        <code>libghostty</code> GPU rendering with a persistent{" "}
        <code>Rex Server</code> daemon that keeps sessions alive across app
        restarts, SSH drops, and Tailscale roam events. Out of the box, Rex
        provides port tunneling via <code>rex forward</code> (
        <code>com.superlogical.tunnel</code>), remote filesystem mounts via{" "}
        <code>rex mount</code> (<code>com.superlogical.fs</code>), a native iOS
        client, <code>OSC 7501</code> tab badges, and an explicit JSON hierarchy
        (
        <code>
          Server -&gt; Session -&gt; Window -&gt; Layers[tiled] -&gt; Split Tree
          -&gt; Block
        </code>
        ).
      </p>

      <p>
        Vapor treats Rex as a programmable workspace layer when present and
        steps out of the way when absent. Inside <code>vapord</code>, every Rex
        call passes through the eight-method <code>trait RexClient</code>.{" "}
        <code>vapord</code> invokes <code>RexClient</code> only for workspace
        layout, session discovery, focus, and block relabeling (
        <code>dispatch</code>, <code>focus</code>, <code>projects</code>,{" "}
        <code>hosts</code>, and <code>rename</code>), never on the hot path of
        PTY byte monitoring or account rotation.
      </p>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapord/src/rex_client.rs"
        code={REX_CLIENT_CODE}
      />

      <p>
        Making that boundary dependable across real developer machines meant
        solving four operational edge cases between <code>vapord</code>,{" "}
        <code>Rex.app</code>, and long-lived <code>Rex Server</code> daemons:
      </p>

      <h3 id="rex-version-skew">
        1. Defending against Rex&rsquo;s two-binary version skew
      </h3>

      <p>
        On macOS, Rex places two <code>rex</code> executables on disk: one
        injected onto <code>PATH</code> by the running <code>Rex Server</code>{" "}
        when spawning child shells, and a second bundled inside{" "}
        <code>
          /Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/rex
        </code>
        . When Sparkle updates <code>Rex.app</code> in the background before you
        restart your persistent <code>Rex Server</code>, calling the bundle path
        first triggers wire-version mismatches.{" "}
        <code>rex_binary_candidates</code> scans <code>PATH</code> directories
        in order before falling back to <code>MACOS_REX_APP_BINARY</code>,
        matching the live server&rsquo;s protocol whenever <code>vapor</code> or{" "}
        <code>vapord</code> inherits a Rex environment.
      </p>

      <h3 id="rex-argv-safety">
        2. Avoiding silent flag drops, argv leaks, and phantom server boots
      </h3>

      <p>
        Across Rex versions, older CLI binaries reject <code>--env</code> and
        older servers accept and discard <code>--env</code> flags without
        returning an error. <code>pane_command</code> avoids <code>--env</code>{" "}
        altogether by passing{" "}
        <code>
          -- /usr/bin/env VAPOR_TASK_ID=&lt;id&gt; vapor &lt;provider&gt; --task
          &lt;id&gt;
        </code>{" "}
        after <code>--</code>, which every Rex server executes verbatim. Passing
        only the opaque <code>task_id</code> keeps your prompts and repository
        context out of <code>ps aux</code>; once the block boots,{" "}
        <code>vapor</code> fetches its prompt over loopback{" "}
        <code>GET /v1/tasks/&lt;id&gt;</code> and reports its <code>PID</code>{" "}
        plus <code>REX_BLOCK</code>. Every inspection query appends{" "}
        <code>--autostart=false --timeout=2s</code> so <code>vapord</code> never
        blocks on a hung socket or boots an unwanted <code>Rex Server</code>{" "}
        when you work in another terminal.
      </p>

      <h3 id="rex-2x2-splits">
        3. Self-organizing 2x2 tiled splits and tracked dead-pane reclamation
      </h3>

      <p>
        Task routing lives in <code>route_dispatch</code> (
        <code>crates/vapor-core/src/dispatch.rs</code>), a pure, zero-I/O
        planner. It resolves the target project (explicit{" "}
        <code>--project</code>, <code>@project</code> prompt prefix, longest
        known-project or Rex session match, or <code>&quot;scratch&quot;</code>
        ), assigns a window bucket (<code>ci</code>, <code>ui</code>,{" "}
        <code>auth</code>, or <code>main</code>), and caps density at{" "}
        <code>DEFAULT_MAX_PANES_PER_WINDOW = 4</code>.
      </p>

      <p>
        Using Rex&rsquo;s normalized <code>[x, y, w, h]</code> slot rectangles
        in thousandths of window width and height, Vapor splits{" "}
        <code>SplitDirection::Right</code> and then{" "}
        <code>SplitDirection::Below</code> into a balanced 2x2 grid. Before
        spilling a fifth task into <code>&lt;bucket&gt;-2</code>,{" "}
        <code>mark_reusable_slots</code> (
        <code>crates/vapord/src/state.rs</code>) inspects up to{" "}
        <code>MAX_REUSE_CHECKS = 8</code> tracked{" "}
        <code>TaskOrigin::Dispatch</code> tasks already in{" "}
        <code>TaskState::Exited</code>. Only after{" "}
        <code>rex block call -s &lt;sess&gt; -b &lt;blk&gt; process</code>{" "}
        confirms <code>BlockProcess::Exited</code> does{" "}
        <code>RoutePlacement::SplitBlock</code> set{" "}
        <code>replaces_anchor = true</code>, split beside the finished block,
        and close the exited pane. Untracked shells you opened by hand are left
        untouched.
      </p>

      <CodeBlock
        lang="toml"
        title="vapor@c5f2c86 · ~/.config/vapor/routing.toml (crates/vapor-core/src/routing_config.rs)"
        code={ROUTING_TOML_CODE}
      />

      <p>
        Declarative <code>RoutingRule</code> entries enforce{" "}
        <code>#[serde(deny_unknown_fields)]</code>, matching{" "}
        <code>project</code>, <code>cwd_prefix</code>,{" "}
        <code>prompt_contains</code>, and <code>provider</code> to override{" "}
        <code>set_window</code> or <code>set_provider</code>. For custom policy,
        hook plugins live in{" "}
        <code>$VAPOR_HOME/plugins/&lt;name&gt;/plugin.toml</code> (
        <code>mode = &quot;hook&quot;</code>,{" "}
        <code>capabilities = [&quot;route_dispatch&quot;]</code>), where{" "}
        <code>vapord</code> pipes <code>RouteDispatchPluginRequest</code> on
        stdin and parses <code>RouteOverride</code> from stdout under a
        1.5-second timeout. Internally, <code>ResolvedDispatch</code> separates
        logical <code>RouteIntent</code> (the base bucket before spill
        numbering) from <code>RoutePlan</code>, so a spilled <code>ui-2</code>{" "}
        window in one session never leaks <code>ui-2</code> as the bucket name
        into a second repository.
      </p>

      <h3 id="rex-focus-and-posix">
        4. GUI-filtered click-to-focus and OSC 7501 capability spoofing
      </h3>

      <p>
        Clicking a blocked task in <code>Vapor.app</code> calls{" "}
        <code>focus_block</code>, which matches the live <code>block_id</code>{" "}
        even if you renamed the session or moved tabs, invokes{" "}
        <code>rex focus</code>, filters <code>rex client ls --json</code> for{" "}
        <code>kind == &quot;app&quot;</code> (skipping transient CLI peers), and
        runs <code>rex -C &lt;gui_client_id&gt; do session.select</code>.
      </p>

      <p>
        When you run <code>vapor claude</code>, <code>vapor codex</code>, or{" "}
        <code>vapor agy</code> outside Rex (in Ghostty, iTerm2, Kitty,
        Alacritty, <code>tmux</code>, or an SSH session to a Linux host),{" "}
        <code>PtySessionRunner</code> auto-adopts the session into{" "}
        <code>vapord</code> via <code>POST /v1/sessions/adopt</code>. If{" "}
        <code>vapord</code> is stopped, <code>VaporClient</code> falls back to{" "}
        <code>LocalPoolStore</code>, writing atomic state snapshots via an
        in-memory mutex and temp-file rename to <code>~/.vapor/pool.json</code>.
        When <code>!rex_env.is_inside_rex()</code> holds, Vapor also answers the
        child CLI&rsquo;s startup <code>OSC 7501 ; ?</code> capability query on
        the terminal&rsquo;s behalf:
      </p>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor-vt/src/osc7501.rs & crates/vapor/src/swap.rs"
        code={OSC_SPOOF_CODE}
      />

      <aside className="vb-note">
        <div className="vb-note-label">Protocol handshake</div>
        <div className="vb-note-body">
          <p>
            Inner harnesses silence <code>OSC 7501</code> output unless the host
            terminal answers <code>ESC ] 7501 ; ? BEL</code> at launch. By
            writing <code>CAPABILITY_REPLY</code> back into the child PTY master
            whenever <code>!rex_env.is_inside_rex()</code>,{" "}
            <code>PtySessionRunner</code> enables structured{" "}
            <code>working</code>, <code>idle</code>, and <code>blocked</code>{" "}
            frames inside iTerm2, Alacritty, Kitty, <code>tmux</code>, and
            standard Linux SSH shells.
          </p>
        </div>
      </aside>

      <RexHourglassStackFigure />

      <h2 id="seven-pty-problems">
        Seven PTY problems between bytes and state
      </h2>

      <p>
        Sitting between your terminal and a full-screen TUI means every misread
        escape byte corrupts rendering, drops keystrokes, or misfires an
        automated action. Seven specific systems problems shaped{" "}
        <code>vapor-vt</code>, <code>vapor-providers</code>, and{" "}
        <code>vapor</code>.
      </p>

      <h3 id="pty-1-raw-stdin">
        1. Raw-mode staircase newlines and terminal chatter on stdin
      </h3>

      <p>
        <code>RawModeGuard</code> (<code>crates/vapor/src/host_tty.rs</code>)
        places <code>STDIN_FD</code> into <code>cfmakeraw</code> and installs
        async-signal-safe <code>SIGTERM</code>, <code>SIGHUP</code>, and{" "}
        <code>SIGQUIT</code> handlers backed by <code>try_lock</code>. Without
        signal-safe restoration, a killed wrapper leaves your shell in raw mode
        with staircase <code>\n</code> newlines and disabled local echo.
      </p>

      <p>
        Once raw mode is active, terminal emulators inject automatic query
        replies onto <code>stdin</code> whenever a child CLI probes
        capabilities. Primary Device Attributes replies such as{" "}
        <code>\x1b[?62;22c</code> (<code>DA1</code>), <code>XTVERSION</code>,
        Kitty keyboard flags (<code>CSI ? flags u</code>), <code>DECRPM</code>,
        cursor position reports, focus events (<code>CSI I</code> and{" "}
        <code>CSI O</code>), SGR mouse packets, and{" "}
        <code>OSC 4/10-19/52/7501</code> replies all arrive on{" "}
        <code>stdin</code> interleaved with your keystrokes.{" "}
        <code>is_terminal_report(bytes)</code> forwards those packets to the
        child PTY without bumping <code>InputRouter.last_typed_ms</code>, so
        terminal handshakes never masquerade as typing and stall autopilot
        continuation:
      </p>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor/src/swap.rs (InputRouter::forward)"
        code={TERMINAL_REPORT_CODE}
      />

      <p>
        In the outbound direction, <code>TermModes</code> tracks DEC Private
        Mode 1 (<code>DECCKM</code>, <code>\x1b[?1h</code>) and Mode 2004
        (bracketed paste, <code>\x1b[?2004h</code>) on child output. When{" "}
        <code>DECCKM</code> is enabled, automated arrow keys emit SS3{" "}
        <code>\x1bOB</code> instead of CSI <code>\x1b[B</code>. When bracketed
        paste is enabled, multi-line continuation prompts wrap inside{" "}
        <code>\x1b[200~...\x1b[201~</code> so embedded newlines never submit a
        half-pasted prompt early.
      </p>

      <h3 id="pty-2-geometry">
        2. 2D structural screen geometry and column-2 cursor disambiguation
      </h3>

      <p>
        A substring regex watching stdout for{" "}
        <code>&quot;5-hour limit&quot;</code> or{" "}
        <code>&quot;trust this folder&quot;</code> false-fires the moment an
        agent quotes an error in a commit message or reads its own test suite.{" "}
        <code>VtScreen</code> maintains a bounded 256-line scrollback buffer and
        a Kani-verified 2D character grid (
        <code>crates/vapor-vt/src/screen.rs</code>), classifying screens by row
        geometry: a live dialog must be the bottom-most block under a full-width{" "}
        <code>─</code> rule, and a live Claude Code composer sits between two
        horizontal rules above <code>STATUS_ROWS</code>.
      </p>

      <p>
        Idle input boxes also require cursor coordinates. When Claude Code
        renders <code>❯ Try &quot;fix lint errors&quot;</code>, it parks the
        cursor at <strong>column 2</strong> (on the <code>T</code> of{" "}
        <code>Try</code>, immediately after <code>❯ </code>). If you type those
        exact words yourself, the cursor rests past the closing quote.{" "}
        <code>classify_claude_code</code> inspects <code>screen.cursor()</code>{" "}
        so a typed draft never classifies as <code>EmptyInputBox</code>.
      </p>

      <h3 id="pty-3-settled">
        3. Synchronized frames, chunk splitting, and 100-to-44-column SIGWINCH
        tears
      </h3>

      <p>
        POSIX <code>read()</code> calls split multi-byte UTF-8 glyphs and{" "}
        <code>CSI</code> or <code>OSC</code> sequences across arbitrary byte
        slices; <code>vapor-vt</code> verifies chunk-split invariance with{" "}
        <code>proptest</code> across randomized slice sizes. Resizing a pane
        from 100 columns down to 44 columns during a split drag creates a second
        hazard: rows in the grid stay clipped to 44 columns until the child TUI
        redraws for the new width. <code>settled(screen)</code> enforces four
        gates before any screen read: <code>!synchronized</code> (outside DEC
        Private Mode 2026 <code>\x1b[?2026h</code> ... <code>\x1b[?2026l</code>
        ), <code>ParserState::Ground</code>, <code>utf8_len == 0</code>, and{" "}
        <code>drawn_since_resize()</code> via <code>resize_epoch</code>, while
        ignoring SGR-only spinner color ticks.
      </p>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor-vt/src/classify.rs & crates/vapor-vt/src/folder_question.rs"
        code={VT_SETTLED_SERVO_CODE}
      />

      <h3 id="pty-4-servo">
        4. Closed-loop 1-key visual servoing across DECCKM
      </h3>

      <p>
        Startup workspace-trust dialogs differ across vendors in a hazardous
        way. Claude Code opens with its pointer <code>❯</code> on row 0 (
        <code>1. No, exit</code>), whereas Codex and Antigravity open with{" "}
        <code>❯</code> on row 0 (<code>Yes</code>). Sending a blind{" "}
        <code>\r</code> exits Claude Code; sending a blind{" "}
        <code>Down + Enter</code> macro declines Codex.{" "}
        <code>FolderQuestion::names_only</code> checks every displayed path
        against canonicalized <code>allowed_folders</code> (handling macOS{" "}
        <code>/tmp</code> versus <code>/private/tmp</code> symlinks and Codex
        middle-ellipsis shortening). Under <code>Pace::default()</code>,{" "}
        <code>FolderAnswerer</code> waits 250ms on a settled{" "}
        <code>❯ 1. No, exit</code> reading before sending <code>\x1b[B</code>,
        then waits 550ms (<code>settle + settle_per_move</code>) after observing{" "}
        <code>❯ 2. Yes, I trust this folder</code> before sending{" "}
        <code>\r</code>.
      </p>

      <h3 id="pty-5-jsonl">
        5. Single-candidate JSONL pairing and TurnFailure hashing
      </h3>

      <p>
        Neither Claude Code nor Codex provides a flag returning the path of the{" "}
        <code>.jsonl</code> rollout file owned by a child PID.{" "}
        <code>session_conversation</code> (
        <code>crates/vapor-providers/src/conversation.rs</code>) scans regular{" "}
        <code>.jsonl</code> files modified at or after <code>started - 2s</code>{" "}
        under <code>CLAUDE_CONFIG_DIR/projects/&lt;slug&gt;</code> or{" "}
        <code>CODEX_HOME/sessions/</code> and returns <code>None</code> whenever{" "}
        <code>candidates.len() != 1</code>. When two panes share a repository
        under the same account, refusing ambiguity guarantees Vapor never acts
        on a neighbor&rsquo;s conversation.
      </p>

      <p>
        On uniquely paired transcripts, <code>claude_turn_failure</code> and{" "}
        <code>codex_turn_failure</code> (
        <code>crates/vapor-providers/src/interrupted.rs</code>) read the
        trailing 512 KiB into a <code>TurnFailure</code> struct carrying{" "}
        <code>FailureKind::Transient</code> or{" "}
        <code>FailureKind::UsageLimit</code>. <code>failure_id</code> hashes{" "}
        <code>(provider, timestamp, extra)</code> with SHA-256 (falling back to{" "}
        <code>(provider, line)</code> only when a record lacks an RFC 3339
        timestamp), retrying HTTP 529 overloads or sleep disconnects via{" "}
        <code>15s * 2^k</code> backoff while routing{" "}
        <code>FailureKind::UsageLimit</code> to account rotation.
      </p>

      <h3 id="pty-6-probes">
        6. Zero-turn, hook-isolated background usage probes
      </h3>

      <p>
        Accurate pre-dispatch ranking requires fresh quota headroom without
        spending tokens or firing repository side effects. <code>vapord</code>{" "}
        polls enrolled accounts concurrently in a Tokio <code>JoinSet</code>{" "}
        bounded by an 8-second timeout: <code>agy usage --json</code> (with{" "}
        <code>AGY_CLI_DISABLE_AUTO_UPDATE=true</code>),{" "}
        <code>codex app-server</code> <code>account/rateLimits/read</code> over
        stdio JSON-RPC, and <code>claude -p /usage --max-turns 0</code> locked
        down with 15 isolation arguments that disable user settings, hooks,
        tools, session persistence, and MCP servers:
      </p>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor-providers/src/claude_usage.rs"
        code={CLAUDE_PROBE_FLAGS_CODE}
      />

      <h3 id="pty-7-shadow">
        7. Off-screen shadow admission and NoStaleOriginalStop
      </h3>

      <p>
        Killing Child A the instant a limit banner appears flashes a blank pane,
        strands you if Child B is also out of quota, and risks destroying a
        healthy session if the window renewed mid-boot. Vapor solves all three
        by keeping Child A live on screen while booting and qualifying Child B
        off-screen inside <code>pending_pty</code>.
      </p>

      <h2 id="shadow-pty-rotation">
        Rotating accounts off-screen inside one pane
      </h2>

      <p>
        When a session inside Rex block <code>b9</code> hits a usage limit,{" "}
        <code>PtySessionRunner</code> drives the state machine specified in{" "}
        <code>specs/InPlaceRotation.tla</code> (<code>NoStaleOriginalStop</code>
        , <code>KeepTypedReplacement</code>, <code>NoLostQueuedPrompts</code>,
        and <code>MonotonicSwapEpoch</code>). For Codex accounts with a banked
        reset offer, <code>on_claim_reset</code> attempts inline redemption over{" "}
        <code>codex app-server</code> JSON-RPC first so the session continues
        without spawning a second process.
      </p>

      <p>
        When rotation moves to a backup seat, <code>PoolLedger</code> orders
        eligible accounts by a six-field lexicographic <code>RankKey</code> (
        <code>crates/vapor-core/src/ranking.rs</code>): <code>demoted_5h</code>{" "}
        (5-hour usage at or above 90 percent demoted), <code>bucket</code> (
        <code>Spare &lt; Unknown &lt; Even &lt; Short</code>),{" "}
        <code>spare_score: Reverse&lt;i128&gt;</code> using 128-bit fixed-point
        math (<code>SCORE_SCALE = 10^12</code>), <code>active_sessions</code>,{" "}
        <code>remaining_bps</code>, and <code>account_id</code>. Strict total
        ordering, 5-hour demotion (<code>demoted_always_after_healthy</code>),
        and bucket priority (<code>spare_beats_short</code>) are proven in Lean
        4 (<code>proofs/VaporProofs/Ranking.lean</code>). When{" "}
        <code>ctx.has_queued_images &amp;&amp; !account.supports_images</code>{" "}
        holds because <code>[Image #1]</code> is queued, the allocator skips
        CLI adapters that lack image-attachment handoff.
      </p>

      <RexSwapTimelineFigure />

      <p>
        Vapor captures{" "}
        <code>TranscriptWatermark &#123; path, inode, byte_len &#125;</code> on
        Child A&rsquo;s rollout file, writes <code>handoff.json</code> with{" "}
        <code>0600</code> permissions (20 structured turns plus an 80-line{" "}
        <code>VtScreen</code> tail), and spawns Child B inside{" "}
        <code>pending_pty</code> at exact <code>TermSize(rows, cols)</code>.{" "}
        <code>wait_for_replacement_admission</code> servos Child B&rsquo;s
        startup prompt across two settled epochs (<code>0.56s..1.46s</code>{" "}
        under <code>Pace::default()</code>) until Child B reaches{" "}
        <code>EmptyInputBox</code>. Right before commit at{" "}
        <code>t = 1.65s</code>, <code>CheckOriginalBeforeStop</code> enforces{" "}
        <code>NoStaleOriginalStop</code>:
      </p>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor/src/swap.rs (CheckOriginalBeforeStop & CommitInPlaceSwap)"
        code={SWAP_COMMIT_CODE}
      />

      <p>
        If Child A&rsquo;s transcript grew or changed inode while Child B was
        booting, Vapor retires <code>pending_pty</code>, removes the staged{" "}
        <code>handoff.json</code>, releases the backup lease, and leaves Child A
        running. Otherwise, Child A is reaped, <code>pending_pty</code> moves
        into <code>*active</code>, <code>InputRouter::retarget</code> flips the{" "}
        <code>SharedPtyWriter</code> mutex, <code>host_out</code> prints{" "}
        <code>── Continued on claude:work ──</code>, <code>SwapEpoch</code>{" "}
        increments, and every prompt you typed during the 1.65-second window
        drains into Child B (<code>NoLostQueuedPrompts</code>). If{" "}
        <code>claude:work</code> also reports a limit during{" "}
        <code>wait_for_replacement_admission</code>,{" "}
        <code>RotationInput::ReplacementLimited</code> retires{" "}
        <code>pending_pty</code> off-screen and advances to the next ranked
        account without blanking Rex block <code>b9</code>.
      </p>

      <h2 id="non-goals">What Vapor leaves to your terminal and editor</h2>

      <p>
        Outer harnesses bloat when they try to become your IDE, your Git client,
        your terminal emulator, and your cloud billing middleman at once. Vapor
        refuses four jobs by design:
      </p>

      <ul>
        <li>
          <strong>Not a code editor or diff viewer.</strong> Write code and
          inspect diffs in Zed, Cursor, Neovim, or GitHub pull requests where
          language servers and review tools belong.
        </li>
        <li>
          <strong>Not a Git-worktree GUI.</strong> If you want visual branch
          cards and diff panels in <code>Conductor</code> or{" "}
          <code>T3 Code</code>, set their agent command to{" "}
          <code>vapor claude</code> or <code>vapor codex</code> so each worktree
          gains pooled rotation; if you prefer tiled terminal splits, dispatch
          directly into Rex.
        </li>
        <li>
          <strong>Not a forked terminal binary.</strong> Vapor pairs with
          Superlogical Rex for <code>libghostty</code> GPU rendering, persistent
          remote muxing, <code>rex forward</code>, and 2x2 task splits, while
          running with identical continuity guarantees inside Ghostty, iTerm2,
          Kitty, Alacritty, <code>tmux</code>, and SSH.
        </li>
        <li>
          <strong>Not an HTTP model proxy.</strong> Prompts, tool outputs, and
          OAuth credentials travel directly from unmodified <code>claude</code>,{" "}
          <code>codex</code>, and <code>agy</code> binaries to Anthropic,
          OpenAI, and Google over TLS.
        </li>
      </ul>

      <p>
        Check pool headroom across enrolled subscriptions, inspect Rex
        integration state, route a task into a self-organizing Rex 2x2 split, or
        supervise an interactive session in any POSIX terminal:
      </p>

      <CodeBlock
        lang="sh"
        title="Quickstart · vapor@c5f2c86"
        code={RECEIPT_COMMANDS}
      />
    </div>
  ),
};
