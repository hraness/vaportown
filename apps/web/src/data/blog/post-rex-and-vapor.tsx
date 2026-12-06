import { CodeBlock } from "../../components/CodeBlock";
import {
  RexEcosystemMapFigure,
  RexHourglassStackFigure,
  RexSwapTimelineFigure,
} from "../../components/blog/RexFigures";
import {
  MarginNote,
  MarginTerm,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
} from "../../components/blog/TuftePrimitives";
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

export const REX_VAPOR_MARKDOWN_BODY = `Thursday evening is where single-account coding agent setups break. Your primary Claude Max login sits at 96 percent of its weekly quota while three active tasks across your Mac and a build host compete for the final 4 percent. Meanwhile, a second paid Claude Team seat and an untouched five-hour Codex Pro window sit idle in separate configuration folders on the same machine.

Hitting 100 percent stops your active pane mid-edit. Each vendor CLI binds one login per terminal process. You have to kill the stalled agent, switch folders or environment variables, start a fresh session, and re-explain twenty turns of repository context by hand.

Both common workarounds trade one problem for another. Routing through a third-party HTTP API proxy abandons your flat-rate $20 to $200 monthly CLI plans for metered per-token bills, or exposes extracted consumer OAuth tokens to account bans. Wrapping the terminal in a naive output-grep script misfires whenever an agent quotes a rate-limit error from a log file. Worse, a crashed wrapper leaves your terminal stuck in unbuffered input mode.

Running \`vapor claude\`, \`vapor codex\`, or \`vapor agy\` inside **Superlogical Rex** or any Mac or Linux terminal keeps your unmodified vendor CLIs and native logins intact. When an account hits a quota ceiling, Vapor boots your healthiest backup login off-screen and answers its startup folder prompt automatically. It swaps the new session into the same pane in 1.65 seconds with a 20-turn handoff file.

> **Note (Superlogical Rex):** Rex is a programmable terminal app and persistent session server built on \`libghostty\` for macOS, Linux, and iOS. Vapor tiles dispatched tasks into \`2x2\` Rex panes when present, and runs identically inside Ghostty, iTerm2, Kitty, \`tmux\`, and SSH.

> **Why this matters if you ship with AI:** Keep your flat-rate CLI plans, editor, and terminal without single-account quota stalls.
> - Pool Claude Code, Codex, and Antigravity logins locally with zero HTTP proxy or token extraction.
> - Swap stalled sessions in the same pane in 1.65s, carrying 20 turns and buffered keystrokes.
> - Tile 2x2 task splits in Superlogical Rex, or run inside Ghostty, iTerm2, Kitty, \`tmux\`, and SSH.

## Why waiting badges stopped being a product moat

Across 2026, more than 300 open-source and commercial wrappers appeared on \`awesome-agent-orchestrators\` trying to tame terminal coding agents. Mitchell Hashimoto and OpenAI popularized the "harness engineering" vocabulary in February 2026. Birgitta Böckeler on \`martinfowler.com\` then named this wrapper category the **outer harness**: everything around a vendor's inner CLI loop managing sessions, attention, branches, and credentials.

> **Note (Inner vs. outer harness):** An inner harness is the vendor's coding CLI loop (\`claude\`, \`codex\`, or \`agy\`) that reads files, runs tools, and edits code. An outer harness is any wrapper around that CLI managing panes, branches, alerts, or account pools.

For most of the year, outer harnesses differentiated themselves by scraping terminal spinners to draw sidebar waiting badges or forward phone alerts. Over the same stretch, Anthropic shipped \`claude agents\` and Remote Control, while OpenAI shipped \`codex app-server\` and \`/rc\`, turning mobile approval relays into built-in vendor features.

On October 27, 2026, Mitchell Hashimoto closed the terminal-badge gap as well, shipping \`OSC 7501\` ("Program Status") in Ghostty 1.4 alongside Superlogical's **Rex** (announced July 29, 2026). Any CLI inside a terminal could report structured lifecycle frames (\`idle\`, \`working\`, \`blocked\`, \`done\`, and \`error\`) through standard stdout escape sequences:

> **Note (OSC 7501 status frames):** Shipped in Ghostty 1.4 and Rex, \`OSC 7501\` is a terminal escape sequence reporting \`working\`, \`blocked\`, or \`idle\` states without spinner scraping. Outside Rex, Vapor answers the startup capability query itself so every POSIX terminal receives status frames.

\`\`\`text
${OSC_WIRE_FRAME_CODE}
\`\`\`

Other wrapper strategies hit structural trade-offs of their own:

1. **Dedicated outer-harness workspaces and relays** solved branch review and remote reachability while stopping short of subscription continuity. Native macOS Swift tools like \`Conductor\` and WebSocket workspaces like \`T3 Code\` (\`npx t3\`) deliver dedicated Git-worktree isolation and PR diff views. \`cmux\` embeds \`libghostty\` inside a native Swift/AppKit shell with Unix-socket JSON-RPC. \`Paseo\` pairs local inner CLIs with an open-source end-to-end encrypted (E2EE) relay to mobile, web, and \`@getpaseo/cli\`. Yet each spawned agent subprocess remains bound to a single signed-in account.
2. **Metered API gateways and consumer OAuth proxies** split along a sharp compliance line. Gateways like \`LiteLLM\` and \`OpenRouter\` route across ToS-compliant API keys at per-token API prices, forfeiting flat-rate CLI subscription economics. Meanwhile, proxies like \`Auto\` extracted consumer OAuth tokens into server-held stores. Those proxies ran into Anthropic's January 9 and spring 2026 enforcement waves, while hosted wrappers like Terragon shut down.

## Five layers where agent state can live

Every first-party vendor tool stops at two hard seams: its own binary and one signed-in subscription per running session. \`claude agents\` coordinates \`claude\` subprocesses under one Anthropic login. \`codex app-server\` exposes JSON-RPC state for one \`CODEX_HOME\`, and \`agy usage --json\` inspects one Google profile. None of them pools flat-rate seats across accounts or hands a stalled Claude turn to a backup login inside your active pane. Nor can they fall back to Codex when every Anthropic window is saturated.

Asking where session state executes and who holds the model credential divides the 2026 agent stack into five architectural layers:

| Layer | Representative tools | State owner | Execution locus | Credential path | Behavior at 100% quota |
| --- | --- | --- | --- | --- | --- |
| L1 · Terminals & muxes | Superlogical Rex, Ghostty 1.4, tmux, Kitty, Zellij 0.46, tuios | PTY server + JSON or tmux layout tree | Local or SSH host | Host OS environment | Renders \`OSC 7501\` state; no quota visibility |
| L2 · Inner CLIs | Claude Code, Codex CLI, Antigravity (\`agy\`), OpenCode | Vendor CLI loop + \`.jsonl\` rollouts | Local PTY process | 1 native keychain/dir (OpenCode: API keys, Copilot, ChatGPT Plus/Pro, local models) | Halts composer until 5h or weekly window resets |
| L3 · GUIs & relays | Conductor, T3 Code, Paseo, Happy, cmux | App DB, worktree UI, socket RPC, or E2EE relay | Local CLI subprocess | Single-login local vendor CLI child | Displays blocked badge; manual restart |
| L4 · Cloud & HTTP | Devin, Factory, Cursor Cloud, LiteLLM, OpenRouter, Auto | Remote Linux VM or HTTP proxy | Cloud container or proxy | Metered API keys (LiteLLM/OpenRouter) or extracted OAuth (Auto) | Per-token overage billing or OAuth ban exposure |
| L5 · Vapor | \`vapor\` CLI, \`vapord\`, \`Vapor.app\` | Loopback \`PoolLedger\` + \`PtySessionRunner\` | Local PTY (Rex or POSIX) | Isolated native CLI dirs (0 proxied bytes) | Ranks pool, boots shadow PTY, swaps inside pane |

Figure 1 plots execution and credential locus horizontally (\`0\` = local PTY and keychain; \`10\` = cloud VM or proxy). Multi-subscription continuity runs vertically (\`0\` = single-login, quota-blind; \`10\` = pooled cross-vendor live swap). Rex sits at local PTY execution locus \`0.90\` and single-session continuity \`1.55\` (\`(0.90, 1.55)\`), with zero entanglement in model credentials. \`Paseo\` stays inside the local credential boundary at \`(1.95, 1.10)\`, while Claude Code, Codex, and Antigravity sit between \`(1.25, 2.35)\` and \`(1.55, 4.05)\`. \`OpenCode\` sits at \`(3.35, 4.55)\`, supporting API keys, GitHub Copilot, ChatGPT Plus/Pro, and local models, without official Claude Max consumer OAuth. **Vapor** occupies \`(0.90, 8.85)\`: local PTY execution (\`0.90\`) paired with pooled multi-subscription continuity (\`8.85\`), with zero proxied HTTPS traffic.

## Building on Superlogical Rex without tight coupling

Superlogical's **Rex** (built by Mitchell Hashimoto, Jack Pearkes, Alasdair Monk, and Hector Simpson) stands on its own as a workstation and remote terminal multiplexer. It pairs \`libghostty\` GPU terminal rendering with a persistent \`Rex Server\` daemon that survives GUI restarts and SSH drops. Out of the box, Rex ships port forwarding via \`rex forward\` (\`com.superlogical.tunnel\`), remote filesystem mounts via \`rex mount\` (\`com.superlogical.fs\`), a native iOS client, and \`OSC 7501\` tab badges. It exposes every workspace as a JSON layout tree: \`Server -> Session -> Window -> Layers[tiled] -> Split Tree -> Block\`.

Vapor treats Rex as a peer workspace layer when present and steps out of the way when absent. Inside \`vapord\`, every Rex interaction passes through the eight-method \`trait RexClient\` (\`crates/vapord/src/rex_client.rs\` at \`vapor@c5f2c86\`). \`vapord\` calls \`RexClient\` only for workspace layout, session discovery, focus, and block relabeling (\`dispatch\`, \`focus\`, \`projects\`, \`hosts\`, and \`rename\`). It never calls \`RexClient\` on the hot path of PTY byte monitoring or account rotation.

\`\`\`rust
${REX_CLIENT_CODE}
\`\`\`

Making that boundary dependable across developer workstations meant solving four operational edge cases between \`vapord\`, \`Rex.app\`, and long-lived \`Rex Server\` daemons:

### 1. Defending against Rex's two-binary version skew

On macOS, Rex places two \`rex\` executables on disk: one injected onto \`PATH\` by the running \`Rex Server\` when spawning child shells, and a second bundled inside \`/Applications/Rex.app/Contents/Helpers/Rex Server.rex/Contents/MacOS/rex\`. When \`Rex.app\`'s Sparkle auto-updater installs a new build in the background before you restart your persistent \`Rex Server\`, the bundle binary speaks a newer wire protocol than the live socket. \`rex_binary_candidates\` scans \`PATH\` directories first and falls back to \`MACOS_REX_APP_BINARY\` only when \`PATH\` lacks an executable \`rex\`.

### 2. Avoiding silent flag drops, argv leaks, and phantom server boots

Across Rex releases, older CLIs reject \`--env\` and older servers accept and discard \`--env\` flags without reporting an error. \`pane_command\` avoids \`--env\` by placing \`-- /usr/bin/env VAPOR_TASK_ID=<id> vapor <provider> --task <id>\` after \`--\`, which every Rex server executes verbatim. Passing only the opaque \`task_id\` keeps your prompts and repository context out of \`ps aux\` listings. Once the block boots, \`vapor\` fetches its prompt over loopback \`GET /v1/tasks/<id>\` and reports its \`PID\` plus \`REX_BLOCK\`. Every inspection query appends \`--autostart=false --timeout=2s\` so \`vapord\` never hangs on a wedged socket or boots an unwanted \`Rex Server\`.

### 3. Self-organizing 2x2 tiled splits and tracked dead-pane reclamation

\`route_dispatch\` (\`crates/vapor-core/src/dispatch.rs\`) is a pure, zero-I/O planner. From a prompt and live \`RexSessionInfo\` snapshots, it resolves the target project (\`--project\`, \`@project\` prefix, session match, or \`"scratch"\`). It then assigns a window bucket (\`ci\`, \`ui\`, \`auth\`, or \`main\`) and enforces \`DEFAULT_MAX_PANES_PER_WINDOW = 4\`.

Four panes tile into a readable 2x2 grid using normalized \`[x, y, w, h]\` slot coordinates in thousandths of window width and height, splitting \`Right\` first and then \`Below\`. Before spilling a fifth task into \`<bucket>-2\`, \`mark_reusable_slots\` (\`crates/vapord/src/state.rs\`) inspects up to \`MAX_REUSE_CHECKS = 8\` tracked \`TaskOrigin::Dispatch\` tasks already in \`TaskState::Exited\`. Only after \`rex block call -s <sess> -b <blk> process\` confirms \`BlockProcess::Exited\` does \`RoutePlacement::SplitBlock\` set \`replaces_anchor = true\`, split beside the finished pane, and close the dead block. Untracked shells you opened by hand are never touched or closed.

\`\`\`toml
${ROUTING_TOML_CODE}
\`\`\`

Declarative \`RoutingRule\` entries in \`~/.config/vapor/routing.toml\` use \`#[serde(deny_unknown_fields)]\`, matching \`project\`, \`cwd_prefix\`, \`prompt_contains\`, and \`provider\` to override \`set_window\` or \`set_provider\`. For custom logic, hook plugins live in \`$VAPOR_HOME/plugins/<name>/plugin.toml\` (\`mode = "hook"\`, \`capabilities = ["route_dispatch"]\`). \`vapord\` pipes \`RouteDispatchPluginRequest\` on stdin and parses \`RouteOverride\` from stdout under a 1.5-second timeout. \`ResolvedDispatch\` keeps logical \`RouteIntent\` separate from \`RoutePlan\`, so a spilled \`ui-2\` window never leaks \`ui-2\` as the bucket name into another project.

### 4. GUI-filtered click-to-focus and OSC 7501 capability spoofing

Clicking a blocked task in \`Vapor.app\` runs \`focus_block\` to locate the live \`block_id\` across renamed sessions or moved tabs. It then calls \`rex focus\`, filters \`rex client ls --json\` for \`kind == "app"\` (ignoring CLI peers), and runs \`rex -C <gui_client_id> do session.select\`.

Outside Rex, nothing breaks. Running \`vapor claude\`, \`vapor codex\`, or \`vapor agy\` in Ghostty, iTerm2, Kitty, Alacritty, \`tmux\`, or a Linux SSH shell auto-adopts the session into \`vapord\` via \`POST /v1/sessions/adopt\`. If \`vapord\` is stopped, \`VaporClient\` falls back to \`LocalPoolStore\`, writing atomic state snapshots via an in-memory mutex and sibling temp-file rename to \`~/.vapor/pool.json\`. Inner CLIs silence \`OSC 7501\` output unless the host terminal answers \`ESC ] 7501 ; ? BEL\` at launch. Whenever \`!rex_env.is_inside_rex()\` holds, \`PtySessionRunner\` writes \`CAPABILITY_REPLY\` back into the child PTY master on the terminal's behalf:

\`\`\`rust
${OSC_SPOOF_CODE}
\`\`\`

With that reply delivered on PTY stdin, Claude Code, Codex, and Antigravity emit \`working\`, \`idle\`, and \`blocked\` frames inside iTerm2, Alacritty, Kitty, \`tmux\`, and Linux SSH shells.

## Seven PTY problems between bytes and state

Wrapping an interactive coding agent inside a pseudo-terminal (\`PTY\`) connects your terminal window and the child CLI through a virtual terminal pair. That single byte pipe mixes visible text, cursor movement, window resizes, and hidden capability handshakes. Every misread escape sequence corrupts rendering, drops keystrokes, or misfires an automated action. Seven specific systems problems shaped \`vapor-vt\`, \`vapor-providers\`, and \`vapor\`.

### 1. Raw-mode staircase newlines and terminal report chatter on stdin

Ordinary shell commands wait until you press Enter before reading a line, and convert each newline into a carriage return plus line feed. Full-screen coding agents turn off that buffering by switching your terminal into **raw mode**. \`RawModeGuard\` (\`crates/vapor/src/host_tty.rs\`) calls \`cfmakeraw\` on standard input (\`STDIN_FD\`). It also installs async-signal-safe handlers for termination (\`SIGTERM\`), terminal hangup (\`SIGHUP\`), and quit (\`SIGQUIT\`) guarded by \`try_lock\` so a killed wrapper always restores your shell settings.

> **Note (Terminal raw mode):** Interactive CLIs disable kernel \`termios\` line buffering and automatic carriage returns so single keystrokes arrive immediately. If a wrapper crashes without restoring normal mode, shell output steps diagonally down the screen in staircase newlines with invisible typing.

Raw mode exposes a second hazard on \`stdin\`. At startup, a child agent asks your terminal emulator what colors, mouse protocols, and keyboard extensions the window supports. Your terminal writes its answers onto the same \`stdin\` pipe as your typing.

Automatic replies include **Primary Device Attributes (\`DA1\`)** (\`\\x1b[?62;22c\`), \`XTVERSION\`, Kitty keyboard flags (\`CSI ? flags u\`), and \`DECRPM\`. Terminals also inject cursor position reports, focus events (\`CSI I\` and \`CSI O\`), SGR mouse packets, and \`OSC 4/10-19/52/7501\` responses. All of them arrive on \`stdin\` interleaved with your keystrokes. \`is_terminal_report(bytes)\` forwards those replies to the child PTY without bumping \`InputRouter.last_typed_ms\`, so terminal handshakes never masquerade as typing and stall autopilot continuation:

> **Note (DA1 & capability chatter):** At startup, a CLI sends query escapes asking what features the terminal supports. The emulator writes response bytes like \`\\x1b[?62;22c\` (Primary Device Attributes, or \`DA1\`) onto \`stdin\` automatically, mixed directly alongside user keystrokes.

\`\`\`rust
${TERMINAL_REPORT_CODE}
\`\`\`

Outbound bytes carry input-mode switches that must follow the active child across swaps. \`TermModes\` watches child output for **\`DECCKM\` and bracketed paste** (\`\\x1b[?1h\` and \`\\x1b[?2004h\`). When \`DECCKM\` is active, automated arrow keys switch from CSI \`\\x1b[B\` to SS3 \`\\x1bOB\`. When bracketed paste is active, multi-line continuation prompts wrap inside \`\\x1b[200~...\\x1b[201~\` so embedded newlines never submit a half-pasted prompt early.

> **Note (DECCKM & bracketed paste):** Application Cursor Keys (\`DECCKM\`) switches the escape bytes sent by arrow keys. Bracketed paste wraps multi-line text in start and end markers so embedded newlines do not press Enter early. Vapor tracks both modes across swaps.

### 2. 2D structural screen geometry and column-2 cursor disambiguation

Line-oriented regex scrapers false-fire the moment an agent quotes \`"5-hour limit"\` in a commit message or reads its own test suite. \`VtScreen\` (\`crates/vapor-vt/src/screen.rs\`) keeps a fixed 256-line scrollback ring and a 2D character grid verified for panic and bounds safety with Kani. It classifies screens by row geometry. A live \`FolderTrustDialog\` must be the bottom-most block under a full-width \`─\` rule, and a live Claude Code composer sits between two horizontal rules above \`STATUS_ROWS\`.

Idle composer placeholders also require cursor coordinates. When Claude Code displays \`❯ Try "fix lint errors"\`, it parks the terminal cursor on **column 2** (directly on the \`T\` of \`Try\`, right after \`❯ \`). If you type those exact characters yourself, the cursor sits past the closing quote. \`classify_claude_code\` inspects \`screen.cursor()\` so a user draft is never mistaken for an \`EmptyInputBox\`.

### 3. Synchronized frames, chunk splitting, and 100-to-44-column SIGWINCH tears

Dragging a split divider narrower while an agent is drawing scrambles line wrapping before the program can re-layout its borders. Kernel PTY reads also split multi-byte UTF-8 glyphs and \`CSI\` or \`OSC\` sequences at arbitrary byte offsets, verified in \`vapor-vt\` with \`proptest\` across randomized slice sizes. Narrowing a pane from 100 columns to 44 columns sends an OS **\`SIGWINCH\` resize**, leaving clipped 44-column remnants in the grid until the child TUI redraws. \`VtScreen\` records \`resize_epoch\` on resize and suspends classification until fresh glyphs arrive.

> **Note (SIGWINCH & resize tears):** \`SIGWINCH\` is the Unix signal delivered when a terminal pane changes rows or columns. Until the CLI finishes redrawing for the new width, the screen buffer holds old lines clipped or wrapped mid-word.

\`\`\`rust
${VT_SETTLED_SERVO_CODE}
\`\`\`

Even when pane dimensions stay fixed, reading a terminal grid mid-repaint catches half of an erased menu beside half of a new composer. Modern TUIs bracket each screen repaint inside **DEC Private Mode 2026** (\`\\x1b[?2026h\` to begin a frame and \`\\x1b[?2026l\` to end it). \`settled(screen)\` enforces \`!synchronized\`, \`ParserState::Ground\`, \`utf8_len == 0\`, and \`drawn_since_resize()\`, while ignoring SGR-only spinner color ticks.

> **Note (DEC Mode 2026):** DEC Private Mode 2026 works like game double-buffering for terminals. A CLI sends begin-frame before erasing and redrawing rows, then end-frame when finished, letting Vapor skip half-drawn screens.

### 4. Closed-loop 1-key visual servoing across incompatible defaults

Startup workspace-trust dialogs differ across vendors in a hazardous way. Claude Code opens with its pointer \`❯\` on row 0 (\`1. No, exit\`), whereas Codex and Antigravity open with \`❯\` on row 0 (\`Yes\`). A macro that blindly sends \`\\r\` exits Claude Code; a macro that blindly sends \`Down + Enter\` declines Codex.

\`FolderQuestion::names_only\` checks displayed paths against canonicalized \`allowed_folders\`, resolving macOS \`/tmp\` versus \`/private/tmp\` symlinks and Codex middle-ellipsis shortening. \`FolderAnswerer\` then servos one keystroke per distinct settled \`FolderQuestion\` reading. Under \`Pace::default()\`, it waits 250ms on \`❯ 1. No, exit\`, sends \`\\x1b[B\`, waits 550ms (\`settle + settle_per_move\`) on \`❯ 2. Yes, I trust this folder\`, and sends \`\\r\`.

### 5. Single-candidate JSONL pairing and TurnFailure hashing

Neither Claude Code nor Codex exposes an API naming which on-disk **\`.jsonl\` rollout file** belongs to a child PID. \`session_conversation\` (\`crates/vapor-providers/src/conversation.rs\`) scans regular \`.jsonl\` files modified since \`started - 2s\` under \`CLAUDE_CONFIG_DIR/projects/<slug>\` or \`CODEX_HOME/sessions/\`. It returns \`None\` whenever \`candidates.len() != 1\`. When two sessions share a folder under one login, refusing ambiguity guarantees Vapor never acts on a sibling pane's conversation.

> **Note (JSONL rollouts & inodes):** Claude Code and Codex append each conversation turn as one JSON line inside a local \`.jsonl\` rollout file. Vapor records the file's Unix inode number and byte length before starting a swap to detect late writes.

On uniquely paired files, \`claude_turn_failure\` and \`codex_turn_failure\` (\`crates/vapor-providers/src/interrupted.rs\`) parse the trailing 512 KiB into a \`TurnFailure\` struct tagged with \`FailureKind::Transient\` or \`FailureKind::UsageLimit\`. \`failure_id\` hashes \`(provider, timestamp, extra)\` with SHA-256, falling back to \`(provider, line)\` only when a record lacks an RFC 3339 timestamp. Transient HTTP 529 overloads or sleep disconnects retry via \`15s * 2^k\` exponential backoff, whereas \`FailureKind::UsageLimit\` triggers account rotation.

### 6. Zero-turn, hook-isolated background usage probes

Accurate pre-dispatch ranking requires fresh quota readings without spending tokens or firing repository hooks. \`vapord\` polls enrolled accounts concurrently inside a Tokio \`JoinSet\` capped at an 8-second timeout (\`crates/vapord/src/probe.rs\`). It runs \`agy usage --json\` (with \`AGY_CLI_DISABLE_AUTO_UPDATE=true\`), queries \`codex app-server\` \`account/rateLimits/read\` over stdio JSON-RPC, and invokes \`claude -p /usage --max-turns 0\` with 15 isolation flags:

\`\`\`rust
${CLAUDE_PROBE_FLAGS_CODE}
\`\`\`

### 7. Off-screen shadow admission and NoStaleOriginalStop

Killing Child A when a limit notice appears flashes a blank pane, strands you if Child B is exhausted, and risks stopping a renewed session. Vapor eliminates all three failure modes by qualifying Child B off-screen inside \`pending_pty\`.

## Rotating accounts off-screen inside one pane

When \`PtySessionRunner\` observes a settled limit state inside Rex block \`b9\`, it drives the TLA+ state-machine specification \`specs/InPlaceRotation.tla\` (\`NoStaleOriginalStop\`, \`KeepTypedReplacement\`, \`NoLostQueuedPrompts\`, and \`MonotonicSwapEpoch\`). For Codex seats with a banked reset offer, \`on_claim_reset\` attempts inline redemption over \`codex app-server\` JSON-RPC first so the session continues without spawning a second process.

When rotation moves to a backup seat, \`PoolLedger\` orders candidates by a deterministic **six-field \`RankKey\`** (\`crates/vapor-core/src/ranking.rs\`). Its first three fields are \`demoted_5h\` (5-hour usage >= 90 percent), \`bucket\` (\`Spare < Unknown < Even < Short\`), and \`spare_score: Reverse<i128>\` (\`SCORE_SCALE = 10^12\`). Ties break on \`active_sessions\`, \`remaining_bps\`, and \`account_id\`. Strict total ordering, 5-hour demotion (\`demoted_always_after_healthy\`), and bucket priority (\`spare_beats_short\`) are proven in Lean 4 (\`proofs/VaporProofs/Ranking.lean\`). Whenever \`ctx.has_queued_images && !account.supports_images\` holds because \`[Image #1]\` is queued, the allocator skips CLI adapters that lack image-attachment handoff.

> **Note (Six-field RankKey):** \`RankKey\` sorts accounts with 128-bit integers instead of floats. It demotes seats at or above 90% five-hour usage, prefers spare quota expiring soonest per active lease, and breaks ties by remaining basis points and account ID.

Under \`Pace::default()\`, an illustrative swap from \`claude:personal\` to \`claude:work\` completes in 1.65 seconds inside Rex block \`b9\`:

| Timestamp | Track | Runtime action and verified guard |
| --- | --- | --- |
| \`t = 0.00s\` | Child A + \`vapor-vt\` | \`classify_claude_code\` reads \`ClientResetWait\` on a settled grid; Codex sessions try inline \`app-server\` reset redemption first. |
| \`t = 0.08s\` | \`vapord\` \`PoolLedger\` | Ranks eligible seats with the six-field \`RankKey\` (\`SCORE_SCALE = 10^12\`) and issues a fenced \`LeaseToken\` for \`claude:work\`. |
| \`t = 0.18s\` | Disk staging | Captures \`TranscriptWatermark { path, inode, byte_len }\` on Child A's JSONL file and writes \`handoff-<id>.json\` with owner-only (\`0600\`) permissions (20 turns + 80-line VT tail). |
| \`t = 0.22s\` | Shadow Child B | Spawns \`claude\` (\`CLAUDE_CONFIG_DIR\` set to \`claude:work\`) off-screen in \`pending_pty\` at exact \`TermSize(rows, cols)\`; Child A stays visible. |
| \`t = 0.56s..1.46s\` | Off-screen \`FolderAnswerer\` | Waits 250ms on \`❯ 1. No, exit\`, sends \`\\x1b[B\`, waits 550ms on \`❯ 2. Yes, I trust this folder\`, sends \`\\r\`, and reaches \`AdmissionResult::Admitted\`. |
| \`t = 1.52s\` | \`CheckOriginalBeforeStop\` | Drains \`active.rx\` and verifies \`still_limited && watermark_unchanged\` (\`NoStaleOriginalStop\`); retires \`pending_pty\` without side effects if Child A wrote new bytes. |
| \`t = 1.65s..2.00s\` | \`CommitInPlaceSwap\` | Reaps Child A, promotes \`pending_pty\` to \`*active\`, retargets \`InputRouter\`, prints \`── Continued on claude:work ──\` (\`1.65s..1.78s\`), increments \`SwapEpoch\`, and drains \`deliver_prompts\`. |

Vapor captures \`TranscriptWatermark { path, inode, byte_len }\` on Child A's rollout file and writes \`handoff-<id>.json\` with owner-only (\`0600\`) permissions (20 turns plus an 80-line \`VtScreen\` tail). It then spawns Child B inside \`pending_pty\` at exact \`TermSize(rows, cols)\`, while \`wait_for_replacement_admission\` servos Child B's startup prompt across two settled epochs (\`0.56s..1.46s\` under \`Pace::default()\`) to \`EmptyInputBox\`. Right before commit at \`t = 1.65s\`, \`CheckOriginalBeforeStop\` enforces **\`NoStaleOriginalStop\`**:

> **Note (NoStaleOriginalStop):** Verified with TLC in \`specs/InPlaceRotation.tla\`, \`NoStaleOriginalStop\` re-checks the original session right before swap commit. Vapor stops that process only when its screen stays rate-limited and its transcript watermark has not advanced.

\`\`\`rust
${SWAP_COMMIT_CODE}
\`\`\`

If draining \`active.rx\` clears \`still_limited\` (or if a tracked transcript watermark advanced while Child B was booting), Vapor aborts the swap. It retires \`pending_pty\`, removes the staged \`handoff-<id>.json\`, releases the backup lease, and leaves Child A running. Otherwise, Child A is reaped, \`pending_pty\` moves into \`*active\`, \`InputRouter::retarget\` flips the \`SharedPtyWriter\` mutex, and \`host_out\` prints \`── Continued on claude:work ──\`. \`SwapEpoch\` increments, and every prompt you typed during the 1.65-second window drains into Child B (\`NoLostQueuedPrompts\`). If \`claude:work\` also reports a quota cap during \`wait_for_replacement_admission\`, \`RotationInput::ReplacementLimited\` retires \`pending_pty\` off-screen and advances to the next candidate without blanking Rex block \`b9\`.

## What Vapor leaves to your terminal and editor

Outer harnesses bloat when they try to become your IDE, your Git client, your terminal emulator, and your cloud billing middleman at once. Vapor refuses four jobs by design:

- **Not a code editor or diff viewer.** Write code and inspect diffs in Zed, Cursor, Neovim, or GitHub pull requests where language servers and review tools belong.
- **Not a Git-worktree GUI.** If you want visual branch cards and diff panels in \`Conductor\` or \`T3 Code\`, set their agent command to \`vapor claude\` or \`vapor codex\` for pooled rotation. If you prefer tiled terminal splits, dispatch directly into Rex.
- **Not a forked terminal binary.** Vapor pairs with Superlogical Rex for \`libghostty\` GPU rendering, persistent remote sessions, \`rex forward\`, and 2x2 task splits. It runs with identical continuity guarantees inside Ghostty, iTerm2, Kitty, Alacritty, \`tmux\`, and SSH.
- **Not an HTTP model proxy.** Prompts, tool outputs, and OAuth credentials travel directly from unmodified \`claude\`, \`codex\`, and \`agy\` binaries to Anthropic, OpenAI, and Google over TLS.

Inspect your enrolled subscription pool, verify Rex session detection, route a task into a self-organizing Rex 2x2 split, or wrap an interactive session in any Mac or Linux terminal:

\`\`\`sh
${RECEIPT_COMMANDS}
\`\`\``;

export const POST_REX_AND_VAPOR: BlogPostDocument = {
  slug: "rex-and-the-layer-above-the-harness",
  title: "Swapping rate-limited coding agents live in the same terminal pane",
  dek: "Terminals like Ghostty and Rex made agent status badges native, yet vendor CLIs stop at one login per pane. Vapor pools accounts and swaps stalled sessions in place.",
  category: "Systems",
  publishedAt: "2026-12-06",
  readingMinutes: 16,
  indexable: true,
  headings: [
    {
      id: "thursday-night-scar",
      label: "Why waiting badges stopped being a product moat",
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
  markdownBody: REX_VAPOR_MARKDOWN_BODY,
  renderBody: () => (
    <>
      <p>
        Thursday evening is where single-account coding agent setups break. Your
        primary Claude Max login sits at 96 percent of its weekly quota while
        three active tasks across your Mac and a build host compete for the
        final 4 percent. Meanwhile, a second paid Claude Team seat and an
        untouched five-hour Codex Pro window sit idle in separate configuration
        folders on the same machine.
      </p>

      <p>
        Hitting 100 percent stops your active pane mid-edit. Each vendor CLI
        binds one login per terminal process. You have to kill the stalled
        agent, switch folders or environment variables, start a fresh session,
        and re-explain twenty turns of repository context by hand.
      </p>

      <p>
        Both common workarounds trade one problem for another. Routing through a
        third-party HTTP API proxy abandons your flat-rate $20 to $200 monthly
        CLI plans for metered per-token bills, or exposes extracted consumer
        OAuth tokens to account bans. Wrapping the terminal in a naive
        output-grep script misfires whenever an agent quotes a rate-limit error
        from a log file. Worse, a crashed wrapper leaves your terminal stuck in
        unbuffered input mode.
      </p>

      <ProseWithNote
        note={
          <MarginNote id="mn-rex" term="Superlogical Rex" number={1}>
            Rex is a programmable terminal app and persistent session server
            built on <code>libghostty</code> for macOS, Linux, and iOS. Vapor
            tiles dispatched tasks into <code>2x2</code> Rex panes when present,
            and runs identically inside Ghostty, iTerm2, Kitty,{" "}
            <code>tmux</code>, and SSH.
          </MarginNote>
        }
      >
        <p>
          Running <code>vapor claude</code>, <code>vapor codex</code>, or{" "}
          <code>vapor agy</code> inside{" "}
          <MarginTerm noteId="mn-rex" number={1}>
            Superlogical Rex
          </MarginTerm>{" "}
          or any Mac or Linux terminal keeps your unmodified vendor CLIs and
          native logins intact. When an account hits a quota ceiling, Vapor
          boots your healthiest backup login off-screen and answers its startup
          folder prompt automatically. It swaps the new session into the same
          pane in 1.65 seconds with a 20-turn handoff file.
        </p>
      </ProseWithNote>

      <TakeawayCard
        id="rex-takeaway"
        title="Keep your flat-rate CLI plans, editor, and terminal without single-account quota stalls."
        items={[
          "Pool Claude Code, Codex, and Antigravity logins locally with zero HTTP proxy or token extraction.",
          "Swap stalled sessions in the same pane in 1.65s, carrying 20 turns and buffered keystrokes.",
          "Tile 2x2 task splits in Superlogical Rex, or run inside Ghostty, iTerm2, Kitty, tmux, and SSH.",
        ]}
      />

      <SectionHeading id="thursday-night-scar">
        Why waiting badges stopped being a product moat
      </SectionHeading>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-outer-harness"
            term="Inner vs. outer harness"
            number={2}
          >
            An inner harness is the vendor&rsquo;s coding CLI loop (
            <code>claude</code>, <code>codex</code>, or <code>agy</code>) that
            reads files, runs tools, and edits code. An outer harness is any
            wrapper around that CLI managing panes, branches, alerts, or account
            pools.
          </MarginNote>
        }
      >
        <p>
          Across 2026, more than 300 open-source and commercial wrappers
          appeared on <code>awesome-agent-orchestrators</code> trying to tame
          terminal coding agents. Mitchell Hashimoto and OpenAI popularized the
          &ldquo;harness engineering&rdquo; vocabulary in February 2026.
          Birgitta Böckeler on <code>martinfowler.com</code> then named this
          wrapper category the{" "}
          <MarginTerm noteId="mn-outer-harness" number={2}>
            <strong>outer harness</strong>
          </MarginTerm>
          : everything around a vendor&rsquo;s inner CLI loop managing sessions,
          attention, branches, and credentials.
        </p>
      </ProseWithNote>

      <p>
        For most of the year, outer harnesses differentiated themselves by
        scraping terminal spinners to draw sidebar waiting badges or forward
        phone alerts. Over the same stretch, Anthropic shipped{" "}
        <code>claude agents</code> and Remote Control, while OpenAI shipped{" "}
        <code>codex app-server</code> and <code>/rc</code>, turning mobile
        approval relays into built-in vendor features.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-osc-7501"
            term="OSC 7501 status frames"
            number={3}
          >
            Shipped in Ghostty 1.4 and Rex, <code>OSC 7501</code> is a terminal
            escape sequence reporting <code>working</code>, <code>blocked</code>
            , or <code>idle</code> states without spinner scraping. Outside Rex,
            Vapor answers the startup capability query itself so every POSIX
            terminal receives status frames.
          </MarginNote>
        }
      >
        <p>
          On October 27, 2026, Mitchell Hashimoto closed the terminal-badge gap
          as well, shipping{" "}
          <MarginTerm noteId="mn-osc-7501" number={3}>
            <code>OSC 7501</code>
          </MarginTerm>{" "}
          (&ldquo;Program Status&rdquo;) in Ghostty 1.4 alongside
          Superlogical&rsquo;s <strong>Rex</strong> (announced July 29, 2026).
          Any CLI inside a terminal could emit structured lifecycle frames (
          <code>idle</code>, <code>working</code>, <code>blocked</code>,{" "}
          <code>done</code>, and <code>error</code>) through standard stdout
          escape sequences:
        </p>
      </ProseWithNote>

      <CodeBlock
        lang="text"
        title="OSC 7501 wire frame · vapor@c5f2c86 · crates/vapor-vt/src/osc7501.rs"
        code={OSC_WIRE_FRAME_CODE}
      />

      <p>
        Other wrapper strategies hit structural trade-offs of their own.
        Dedicated outer-harness GUIs and relays solved branch review and remote
        reachability while stopping short of subscription continuity. Native
        macOS Swift tools like <code>Conductor</code> and WebSocket workspaces
        like <code>T3 Code</code> (<code>npx t3</code>) offer dedicated
        Git-worktree diff panels. <code>cmux</code> embeds{" "}
        <code>libghostty</code> inside a native Swift/AppKit app with
        Unix-socket JSON-RPC. <code>Paseo</code> pairs local inner CLIs with an
        open-source end-to-end encrypted (E2EE) relay to mobile, web, and{" "}
        <code>@getpaseo/cli</code>, yet every spawned agent process remains tied
        to one signed-in account. Meanwhile, ToS-compliant API gateways (
        <code>LiteLLM</code>, <code>OpenRouter</code>) bill per token instead of
        pooling flat-rate CLI seats. Proxies like <code>Auto</code> that
        extracted consumer OAuth tokens into server stores ran into
        Anthropic&rsquo;s January 9 and spring 2026 enforcement waves, alongside
        hosted shutdowns like Terragon.
      </p>

      <SectionHeading id="five-layers">
        Five layers where agent state can live
      </SectionHeading>

      <p>
        Every first-party vendor tool stops at two hard seams: its own binary
        and one signed-in subscription per running session.{" "}
        <code>claude agents</code> coordinates <code>claude</code> subprocesses
        under one Anthropic login. <code>codex app-server</code> exposes
        JSON-RPC state for one <code>CODEX_HOME</code>, and{" "}
        <code>agy usage --json</code> inspects one Google profile. None of them
        pools flat-rate seats across accounts or hands a stalled Claude turn to
        a backup login inside your active pane. Nor can they fall back to Codex
        when every Anthropic window is saturated.
      </p>

      <p>
        Asking where session state executes and who holds the model credential
        divides the 2026 agent stack into five architectural layers:
      </p>

      <ol>
        <li>
          <strong>
            L1 · Terminals and multiplexers (Superlogical Rex, Ghostty 1.4,
            tmux, Kitty, Zellij 0.46, tuios):
          </strong>{" "}
          Owns pseudo-terminal (<code>PTY</code>) file descriptors, GPU-rendered
          character grids, split trees, Tailscale or SSH persistence, and{" "}
          <code>OSC 7501</code> tab badges. Unaware of model quotas or
          conversation transcripts.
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
          around local inner CLIs. Each spawned agent process binds one login.
        </li>
        <li>
          <strong>
            L4 · Cloud VM sandboxes and HTTP gateways (Devin, Factory, Cursor
            Cloud, LiteLLM, OpenRouter, Auto):
          </strong>{" "}
          Moves execution into remote containers (giving up local macOS
          toolchains, <code>Simulator.app</code>, hardware keys, and local CLI
          seats). Or it routes HTTP traffic through metered API gateways (
          <code>LiteLLM</code>, <code>OpenRouter</code>) or consumer OAuth
          extractors (<code>Auto</code>).
        </li>
        <li>
          <strong>
            L5 · Loosely coupled continuity and subscription control plane
            (Vapor):
          </strong>{" "}
          Sits above Rex or any Mac or Linux terminal and unmodified vendor
          CLIs. Pools flat-rate seats via isolated native config directories (
          <code>CLAUDE_CONFIG_DIR</code>, <code>CODEX_HOME</code>, and{" "}
          <code>~/.gemini/antigravity-cli</code>), tiles tasks into panes, and
          rotates exhausted sessions in place with zero HTTP proxying.
        </li>
      </ol>

      <RexEcosystemMapFigure />

      <p>
        Figure 1 plots execution locus horizontally (<code>0</code> local PTY to{" "}
        <code>10</code> cloud proxy) against continuity vertically (
        <code>0</code> quota-blind to <code>10</code> pooled live swap). Rex
        sits at <code>(0.90, 1.55)</code> and first-party inner CLIs cluster
        between <code>(1.25, 2.35)</code> and <code>(1.55, 4.05)</code>.{" "}
        <strong>Vapor</strong> occupies <code>(0.90, 8.85)</code>: local PTY
        execution paired with multi-subscription continuity directly above Rex
        and the inner CLIs, with zero proxied HTTPS traffic.
      </p>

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

      <SectionHeading id="rex-loose-coupling">
        Building on Superlogical Rex without tight coupling
      </SectionHeading>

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
        client, and <code>OSC 7501</code> tab badges. It exposes every workspace
        as a JSON layout hierarchy:{" "}
        <code>
          Server -&gt; Session -&gt; Window -&gt; Layers[tiled] -&gt; Split Tree
          -&gt; Block
        </code>
        .
      </p>

      <p>
        Vapor treats Rex as a programmable workspace layer when present and
        steps out of the way when absent. Inside <code>vapord</code>, every Rex
        call passes through the eight-method <code>trait RexClient</code>.{" "}
        <code>vapord</code> invokes <code>RexClient</code> only for workspace
        layout, session discovery, focus, and block relabeling (
        <code>dispatch</code>, <code>focus</code>, <code>projects</code>,{" "}
        <code>hosts</code>, and <code>rename</code>). It never calls{" "}
        <code>RexClient</code> on the hot path of PTY byte monitoring or account
        rotation.
      </p>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapord/src/rex_client.rs"
        code={REX_CLIENT_CODE}
      />

      <p>
        Making that boundary dependable across developer workstations meant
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
        . When <code>Rex.app</code>&rsquo;s Sparkle auto-updater installs a new
        build in the background before you restart your persistent{" "}
        <code>Rex Server</code>, calling the bundle path first triggers
        wire-version mismatches. <code>rex_binary_candidates</code> scans{" "}
        <code>PATH</code> directories in order before falling back to{" "}
        <code>MACOS_REX_APP_BINARY</code>, matching the live server&rsquo;s
        protocol whenever <code>vapor</code> or <code>vapord</code> inherits a
        Rex environment.
      </p>

      <h3 id="rex-argv-safety">
        2. Avoiding silent flag drops, argv leaks, and phantom server boots
      </h3>

      <p>
        Across Rex versions, older CLI binaries reject <code>--env</code> and
        older servers accept and discard <code>--env</code> flags without
        returning an error. <code>pane_command</code> avoids <code>--env</code>{" "}
        by passing{" "}
        <code>
          -- /usr/bin/env VAPOR_TASK_ID=&lt;id&gt; vapor &lt;provider&gt; --task
          &lt;id&gt;
        </code>{" "}
        after <code>--</code>, which every Rex server executes verbatim. Passing
        only the opaque <code>task_id</code> keeps your prompts and repository
        context out of <code>ps aux</code>. Once the block boots,{" "}
        <code>vapor</code> fetches its prompt over loopback{" "}
        <code>GET /v1/tasks/&lt;id&gt;</code> and reports its <code>PID</code>{" "}
        plus <code>REX_BLOCK</code>. Every inspection query appends{" "}
        <code>--autostart=false --timeout=2s</code> so <code>vapord</code> never
        blocks on a hung socket or boots an unwanted <code>Rex Server</code>.
      </p>

      <h3 id="rex-2x2-splits">
        3. Self-organizing 2x2 tiled splits and tracked dead-pane reclamation
      </h3>

      <p>
        Task routing lives in <code>route_dispatch</code> (
        <code>crates/vapor-core/src/dispatch.rs</code>), a pure, zero-I/O
        planner. From a prompt and live <code>RexSessionInfo</code> snapshots,
        it resolves the target project (<code>--project</code>,{" "}
        <code>@project</code> prefix, session match, or{" "}
        <code>&quot;scratch&quot;</code>). It then assigns a window bucket (
        <code>ci</code>, <code>ui</code>, <code>auth</code>, or{" "}
        <code>main</code>) and enforces{" "}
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
        <code>capabilities = [&quot;route_dispatch&quot;]</code>).{" "}
        <code>vapord</code> pipes <code>RouteDispatchPluginRequest</code> on
        stdin and parses <code>RouteOverride</code> from stdout under a
        1.5-second timeout. <code>ResolvedDispatch</code> keeps logical{" "}
        <code>RouteIntent</code> separate from <code>RoutePlan</code>, so a
        spilled <code>ui-2</code> window never leaks <code>ui-2</code> as the
        bucket name into a second repository.
      </p>

      <h3 id="rex-focus-and-posix">
        4. GUI-filtered click-to-focus and OSC 7501 capability spoofing
      </h3>

      <p>
        Clicking a blocked task in <code>Vapor.app</code> calls{" "}
        <code>focus_block</code> to locate the live <code>block_id</code> across
        renamed sessions or moved tabs. It then invokes <code>rex focus</code>,
        filters <code>rex client ls --json</code> for{" "}
        <code>kind == &quot;app&quot;</code> (skipping CLI peers), and runs{" "}
        <code>rex -C &lt;gui_client_id&gt; do session.select</code>.
      </p>

      <p>
        Outside Rex, you can run <code>vapor claude</code>,{" "}
        <code>vapor codex</code>, or <code>vapor agy</code> in Ghostty, iTerm2,
        Kitty, Alacritty, <code>tmux</code>, or Linux SSH.{" "}
        <code>PtySessionRunner</code> auto-adopts the session into{" "}
        <code>vapord</code> via <code>POST /v1/sessions/adopt</code>. If{" "}
        <code>vapord</code> is stopped, <code>VaporClient</code> falls back to{" "}
        <code>LocalPoolStore</code>, writing atomic state snapshots via an
        in-memory mutex and temp-file rename to <code>~/.vapor/pool.json</code>.
        Inner CLIs silence <code>OSC 7501</code> output unless the host terminal
        answers <code>ESC ] 7501 ; ? BEL</code> at launch. Whenever{" "}
        <code>!rex_env.is_inside_rex()</code> holds,{" "}
        <code>PtySessionRunner</code> writes <code>CAPABILITY_REPLY</code> back
        into the child PTY master on the terminal&rsquo;s behalf:
      </p>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor-vt/src/osc7501.rs & crates/vapor/src/swap.rs"
        code={OSC_SPOOF_CODE}
      />

      <p>
        With that reply delivered over PTY stdin, Claude Code, Codex, and
        Antigravity emit <code>working</code>, <code>idle</code>, and{" "}
        <code>blocked</code> frames inside iTerm2, Alacritty, Kitty,{" "}
        <code>tmux</code>, and Linux SSH shells.
      </p>

      <RexHourglassStackFigure />

      <SectionHeading id="seven-pty-problems">
        Seven PTY problems between bytes and state
      </SectionHeading>

      <p>
        Wrapping an interactive coding agent inside a pseudo-terminal (
        <code>PTY</code>) connects your terminal window and the child CLI
        through a virtual terminal pair. That single byte pipe mixes visible
        text, cursor movement, window resizes, and hidden capability handshakes. Every
        misread escape byte corrupts rendering, drops keystrokes, or misfires an
        automated action. Seven specific systems problems shaped{" "}
        <code>vapor-vt</code>, <code>vapor-providers</code>, and{" "}
        <code>vapor</code>.
      </p>

      <h3 id="pty-1-raw-stdin">
        1. Raw-mode staircase newlines and terminal chatter on stdin
      </h3>

      <ProseWithNote
        note={
          <MarginNote id="mn-raw-mode" term="Terminal raw mode" number={4}>
            Interactive CLIs disable kernel <code>termios</code> line buffering
            and automatic carriage returns so single keystrokes arrive
            immediately. If a wrapper crashes without restoring normal mode,
            shell output steps diagonally down the screen in staircase newlines
            with invisible typing.
          </MarginNote>
        }
      >
        <p>
          Ordinary shell commands wait until you press Enter before reading a
          line, and convert each newline into a carriage return plus line feed.
          Full-screen coding agents turn off that buffering by switching your
          terminal into{" "}
          <MarginTerm noteId="mn-raw-mode" number={4}>
            raw mode
          </MarginTerm>
          . <code>RawModeGuard</code> (<code>crates/vapor/src/host_tty.rs</code>
          ) calls <code>cfmakeraw</code> on standard input (
          <code>STDIN_FD</code>). It also installs async-signal-safe handlers
          for termination (<code>SIGTERM</code>), terminal hangup (
          <code>SIGHUP</code>), and quit (<code>SIGQUIT</code>) guarded by{" "}
          <code>try_lock</code> so a killed wrapper always restores your shell
          settings.
        </p>
      </ProseWithNote>

      <p>
        Raw mode exposes a second hazard on <code>stdin</code>. At startup, a
        child agent asks your terminal emulator what colors, mouse protocols,
        and keyboard extensions the window supports. Your terminal writes its
        answers onto the same <code>stdin</code> pipe as your typing.
      </p>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-da1"
            term="DA1 & capability chatter"
            number={5}
          >
            At startup, a CLI sends query escapes asking what features the
            terminal supports. The emulator writes response bytes like{" "}
            <code>\x1b[?62;22c</code> (Primary Device Attributes, or{" "}
            <code>DA1</code>) onto <code>stdin</code> automatically, mixed
            directly alongside user keystrokes.
          </MarginNote>
        }
      >
        <p>
          Automatic replies include{" "}
          <MarginTerm noteId="mn-da1" number={5}>
            Primary Device Attributes (<code>DA1</code>)
          </MarginTerm>{" "}
          (<code>\x1b[?62;22c</code>), <code>XTVERSION</code>, Kitty keyboard
          flags (<code>CSI ? flags u</code>), and <code>DECRPM</code>. Terminals
          also inject cursor position reports, focus events (<code>CSI I</code>{" "}
          and <code>CSI O</code>), SGR mouse packets, and{" "}
          <code>OSC 4/10-19/52/7501</code> responses on <code>stdin</code>{" "}
          interleaved with your keystrokes.{" "}
          <code>is_terminal_report(bytes)</code> forwards those packets to the
          child PTY without bumping <code>InputRouter.last_typed_ms</code>, so
          terminal handshakes never masquerade as typing and stall autopilot
          continuation:
        </p>
      </ProseWithNote>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor/src/swap.rs (InputRouter::forward)"
        code={TERMINAL_REPORT_CODE}
      />

      <ProseWithNote
        note={
          <MarginNote
            id="mn-decckm"
            term="DECCKM & bracketed paste"
            number={6}
          >
            Application Cursor Keys (<code>DECCKM</code>) switches the escape
            bytes sent by arrow keys. Bracketed paste wraps multi-line text in
            start and end markers so embedded newlines do not press Enter early.
            Vapor tracks both modes across swaps.
          </MarginNote>
        }
      >
        <p>
          Outbound bytes carry input-mode switches that must follow the active
          child across swaps. <code>TermModes</code> watches child output for{" "}
          <MarginTerm noteId="mn-decckm" number={6}>
            <code>DECCKM</code> and bracketed paste
          </MarginTerm>{" "}
          (<code>\x1b[?1h</code> and <code>\x1b[?2004h</code>). When{" "}
          <code>DECCKM</code> is enabled, automated arrow keys emit SS3{" "}
          <code>\x1bOB</code> instead of CSI <code>\x1b[B</code>. When bracketed
          paste is enabled, multi-line continuation prompts wrap inside{" "}
          <code>\x1b[200~...\x1b[201~</code> so embedded newlines never submit a
          half-pasted prompt early.
        </p>
      </ProseWithNote>

      <h3 id="pty-2-geometry">
        2. 2D structural screen geometry and column-2 cursor disambiguation
      </h3>

      <p>
        A substring regex watching stdout for{" "}
        <code>&quot;5-hour limit&quot;</code> or{" "}
        <code>&quot;trust this folder&quot;</code> false-fires the moment an
        agent quotes an error in a commit message or reads its own test suite.{" "}
        <code>VtScreen</code> (<code>crates/vapor-vt/src/screen.rs</code>) keeps
        a fixed 256-line scrollback ring and a 2D character grid verified for
        panic and bounds safety with Kani. It classifies screens by row
        geometry. A live dialog must be the bottom-most block under a full-width{" "}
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

      <ProseWithNote
        note={
          <MarginNote
            id="mn-sigwinch"
            term="SIGWINCH & resize tears"
            number={7}
          >
            <code>SIGWINCH</code> is the Unix signal delivered when a terminal
            pane changes rows or columns. Until the CLI finishes redrawing for
            the new width, the screen buffer holds old lines clipped or wrapped
            mid-word.
          </MarginNote>
        }
      >
        <p>
          Dragging a split divider narrower while an agent is drawing scrambles
          line wrapping before the program can re-layout its borders. POSIX{" "}
          <code>read()</code> calls also split multi-byte UTF-8 glyphs and{" "}
          <code>CSI</code> or <code>OSC</code> sequences across arbitrary byte
          slices, verified in <code>vapor-vt</code> with <code>proptest</code>{" "}
          across randomized chunk sizes. Narrowing a pane from 100 columns down
          to 44 columns sends an OS{" "}
          <MarginTerm noteId="mn-sigwinch" number={7}>
            <code>SIGWINCH</code> resize
          </MarginTerm>
          , leaving clipped 44-column remnants in the grid until the child TUI
          redraws. <code>VtScreen</code> records <code>resize_epoch</code> on
          resize and suspends classification until fresh glyphs arrive.
        </p>
      </ProseWithNote>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor-vt/src/classify.rs & crates/vapor-vt/src/folder_question.rs"
        code={VT_SETTLED_SERVO_CODE}
      />

      <ProseWithNote
        note={
          <MarginNote id="mn-dec-2026" term="DEC Mode 2026" number={8}>
            DEC Private Mode 2026 works like game double-buffering for
            terminals. A CLI sends begin-frame before erasing and redrawing
            rows, then end-frame when finished, letting Vapor skip half-drawn
            screens.
          </MarginNote>
        }
      >
        <p>
          Even when pane dimensions stay fixed, reading a terminal grid
          mid-repaint catches half of an erased menu beside half of a new
          composer. Modern TUIs bracket each screen repaint inside{" "}
          <MarginTerm noteId="mn-dec-2026" number={8}>
            DEC Private Mode 2026
          </MarginTerm>{" "}
          (<code>\x1b[?2026h</code> to begin a frame and{" "}
          <code>\x1b[?2026l</code> to end it). <code>settled(screen)</code>{" "}
          enforces <code>!synchronized</code>, <code>ParserState::Ground</code>,{" "}
          <code>utf8_len == 0</code>, and <code>drawn_since_resize()</code>,
          while ignoring SGR-only spinner color ticks.
        </p>
      </ProseWithNote>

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
        <code>FolderQuestion::names_only</code> checks displayed paths against
        canonicalized <code>allowed_folders</code>, resolving macOS{" "}
        <code>/tmp</code> versus <code>/private/tmp</code> symlinks and Codex
        middle-ellipsis shortening. Under <code>Pace::default()</code>,{" "}
        <code>FolderAnswerer</code> waits 250ms on a settled{" "}
        <code>❯ 1. No, exit</code> reading, sends <code>\x1b[B</code>, waits
        550ms (<code>settle + settle_per_move</code>) on{" "}
        <code>❯ 2. Yes, I trust this folder</code>, and sends <code>\r</code>.
      </p>

      <h3 id="pty-5-jsonl">
        5. Single-candidate JSONL pairing and TurnFailure hashing
      </h3>

      <ProseWithNote
        note={
          <MarginNote
            id="mn-jsonl-inode"
            term="JSONL rollouts & inodes"
            number={9}
          >
            Claude Code and Codex append each conversation turn as one JSON line
            inside a local <code>.jsonl</code> rollout file. Vapor records the
            file&rsquo;s Unix inode number and byte length before starting a
            swap to detect late writes.
          </MarginNote>
        }
      >
        <p>
          Neither Claude Code nor Codex provides a flag naming the on-disk{" "}
          <MarginTerm noteId="mn-jsonl-inode" number={9}>
            <code>.jsonl</code> rollout file
          </MarginTerm>{" "}
          owned by a child PID. <code>session_conversation</code> (
          <code>crates/vapor-providers/src/conversation.rs</code>) scans regular{" "}
          <code>.jsonl</code> files modified since <code>started - 2s</code>{" "}
          under <code>CLAUDE_CONFIG_DIR/projects/&lt;slug&gt;</code> or{" "}
          <code>CODEX_HOME/sessions/</code>. It returns <code>None</code>{" "}
          whenever <code>candidates.len() != 1</code>. When two panes share a
          repository under one login, refusing ambiguity guarantees Vapor never
          acts on a neighbor&rsquo;s conversation.
        </p>
      </ProseWithNote>

      <p>
        On uniquely paired transcripts, <code>claude_turn_failure</code> and{" "}
        <code>codex_turn_failure</code> (
        <code>crates/vapor-providers/src/interrupted.rs</code>) parse the
        trailing 512 KiB into a <code>TurnFailure</code> struct carrying{" "}
        <code>FailureKind::Transient</code> or{" "}
        <code>FailureKind::UsageLimit</code>. <code>failure_id</code> hashes{" "}
        <code>(provider, timestamp, extra)</code> with SHA-256, falling back to{" "}
        <code>(provider, line)</code> only when a record lacks an RFC 3339
        timestamp. Transient HTTP 529 overloads or sleep disconnects retry via{" "}
        <code>15s * 2^k</code> exponential backoff, whereas{" "}
        <code>FailureKind::UsageLimit</code> triggers account rotation.
      </p>

      <h3 id="pty-6-probes">
        6. Zero-turn, hook-isolated background usage probes
      </h3>

      <p>
        Accurate pre-dispatch ranking requires fresh quota headroom without
        spending tokens or firing repository side effects. <code>vapord</code>{" "}
        polls enrolled accounts concurrently in a Tokio <code>JoinSet</code>{" "}
        capped at an 8-second timeout (<code>crates/vapord/src/probe.rs</code>
        ). It runs <code>agy usage --json</code> (with{" "}
        <code>AGY_CLI_DISABLE_AUTO_UPDATE=true</code>), queries{" "}
        <code>codex app-server</code> <code>account/rateLimits/read</code> over
        stdio JSON-RPC, and invokes <code>claude -p /usage --max-turns 0</code>{" "}
        with 15 isolation arguments:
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
        Killing Child A when a limit banner appears flashes a blank pane,
        strands you if Child B is out of quota, and risks stopping a renewed
        session. Vapor solves all three by keeping Child A live on screen while
        booting and qualifying Child B off-screen inside{" "}
        <code>pending_pty</code>.
      </p>

      <SectionHeading id="shadow-pty-rotation">
        Rotating accounts off-screen inside one pane
      </SectionHeading>

      <p>
        When a session inside Rex block <code>b9</code> hits a usage limit,{" "}
        <code>PtySessionRunner</code> drives the TLA+ state-machine
        specification <code>specs/InPlaceRotation.tla</code> (
        <code>NoStaleOriginalStop</code>, <code>KeepTypedReplacement</code>,{" "}
        <code>NoLostQueuedPrompts</code>, and <code>MonotonicSwapEpoch</code>).
        For Codex accounts with a banked reset offer,{" "}
        <code>on_claim_reset</code> attempts inline redemption over{" "}
        <code>codex app-server</code> JSON-RPC first so the session continues
        without spawning a second process.
      </p>

      <ProseWithNote
        note={
          <MarginNote id="mn-fixed-rank" term="Six-field RankKey" number={10}>
            <code>RankKey</code> sorts accounts with 128-bit integers instead of
            floats. It demotes seats at or above 90% five-hour usage, prefers
            spare quota expiring soonest per active lease, and breaks ties by
            remaining basis points and account ID.
          </MarginNote>
        }
      >
        <p>
          When rotation moves to a backup seat, <code>PoolLedger</code> orders
          eligible accounts by a{" "}
          <MarginTerm noteId="mn-fixed-rank" number={10}>
            six-field lexicographic <code>RankKey</code>
          </MarginTerm>{" "}
          (<code>crates/vapor-core/src/ranking.rs</code>). Its first three
          fields are <code>demoted_5h</code> (5-hour usage &gt;= 90 percent),{" "}
          <code>bucket</code> (
          <code>Spare &lt; Unknown &lt; Even &lt; Short</code>), and{" "}
          <code>spare_score: Reverse&lt;i128&gt;</code> (
          <code>SCORE_SCALE = 10^12</code>). Ties break on{" "}
          <code>active_sessions</code>, <code>remaining_bps</code>, and{" "}
          <code>account_id</code>. Strict total ordering, 5-hour demotion (
          <code>demoted_always_after_healthy</code>), and bucket priority (
          <code>spare_beats_short</code>) are proven in Lean 4 (
          <code>proofs/VaporProofs/Ranking.lean</code>). When{" "}
          <code>ctx.has_queued_images &amp;&amp; !account.supports_images</code>{" "}
          holds because <code>[Image #1]</code> is queued, the allocator skips
          CLI adapters that lack image-attachment handoff.
        </p>
      </ProseWithNote>

      <RexSwapTimelineFigure />

      <ProseWithNote
        note={
          <MarginNote
            id="mn-no-stale-stop"
            term="NoStaleOriginalStop"
            number={11}
          >
            Verified with TLC in <code>specs/InPlaceRotation.tla</code>,{" "}
            <code>NoStaleOriginalStop</code> re-checks the original session
            right before swap commit. Vapor stops that process only when its
            screen stays rate-limited and its transcript watermark has not
            advanced.
          </MarginNote>
        }
      >
        <p>
          Vapor captures{" "}
          <code>TranscriptWatermark &#123; path, inode, byte_len &#125;</code>{" "}
          on Child A&rsquo;s rollout file and writes{" "}
          <code>handoff-&lt;id&gt;.json</code> with owner-only (
          <code>0600</code>) permissions (20 turns plus an 80-line{" "}
          <code>VtScreen</code> tail). It then spawns Child B inside{" "}
          <code>pending_pty</code> at exact <code>TermSize(rows, cols)</code>,
          while <code>wait_for_replacement_admission</code> servos Child
          B&rsquo;s startup prompt across two settled epochs (
          <code>0.56s..1.46s</code> under <code>Pace::default()</code>) to{" "}
          <code>EmptyInputBox</code>. Right before commit at{" "}
          <code>t = 1.65s</code>, <code>CheckOriginalBeforeStop</code> enforces{" "}
          <MarginTerm noteId="mn-no-stale-stop" number={11}>
            <code>NoStaleOriginalStop</code>
          </MarginTerm>
          :
        </p>
      </ProseWithNote>

      <CodeBlock
        lang="rust"
        title="vapor@c5f2c86 · crates/vapor/src/swap.rs (CheckOriginalBeforeStop & CommitInPlaceSwap)"
        code={SWAP_COMMIT_CODE}
      />

      <p>
        If draining <code>active.rx</code> clears <code>still_limited</code> (or
        if a tracked transcript watermark advanced while Child B was booting),
        Vapor aborts the swap. It retires <code>pending_pty</code>, removes the
        staged <code>handoff-&lt;id&gt;.json</code>, releases the backup lease,
        and leaves Child A running. Otherwise, Child A is reaped,{" "}
        <code>pending_pty</code> moves into <code>*active</code>,{" "}
        <code>InputRouter::retarget</code> flips the{" "}
        <code>SharedPtyWriter</code> mutex, and <code>host_out</code> prints{" "}
        <code>── Continued on claude:work ──</code>. <code>SwapEpoch</code>{" "}
        increments, and every prompt you typed during the 1.65-second window
        drains into Child B (<code>NoLostQueuedPrompts</code>). If{" "}
        <code>claude:work</code> also reports a limit during{" "}
        <code>wait_for_replacement_admission</code>,{" "}
        <code>RotationInput::ReplacementLimited</code> retires{" "}
        <code>pending_pty</code> off-screen and advances to the next ranked
        account without blanking Rex block <code>b9</code>.
      </p>

      <SectionHeading id="non-goals">
        What Vapor leaves to your terminal and editor
      </SectionHeading>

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
          <code>vapor claude</code> or <code>vapor codex</code> for pooled
          rotation. If you prefer tiled terminal splits, dispatch directly into
          Rex.
        </li>
        <li>
          <strong>Not a forked terminal binary.</strong> Vapor pairs with
          Superlogical Rex for <code>libghostty</code> GPU rendering, persistent
          remote muxing, <code>rex forward</code>, and 2x2 task splits. It runs
          with identical continuity guarantees inside Ghostty, iTerm2, Kitty,
          Alacritty, <code>tmux</code>, and SSH.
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
        supervise an interactive session in any Mac or Linux terminal:
      </p>

      <CodeBlock
        lang="sh"
        title="Terminal receipt · vapor@c5f2c86"
        code={RECEIPT_COMMANDS}
      />
    </>
  ),
};
