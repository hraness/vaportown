import { CodeBlock } from "../../components/CodeBlock";
import {
  AgentBrowserComparisonMatrixFigure,
  AgentBrowserMarketMapFigure,
  StagingVerificationBenchmarkFigure,
} from "../../components/blog/BrowserFigures";
import {
  MarginNote,
  MarginTerm,
  ProseWithNote,
  SectionHeading,
  TakeawayCard,
} from "../../components/blog/TuftePrimitives";
import type { BlogPostDocument } from "./types";

const EPOCH_CLI_LOOP_SNIPPET = `vapor-browser open https://staging.example.com/deploys --profile work
# -> { "epoch": 0, "profile": "work", "tabId": "tab_1", "title": "Deploys", "url": "https://staging.example.com/deploys" }

vapor-browser wait tab_1 --selector "[data-ready]" --timeout 10
vapor-browser snapshot tab_1 --selector "main" --max-elements 150
# [tab_1 | profile: work | epoch: 1] Deploys - https://staging.example.com/deploys
# @e1 [textbox] "Filter branch" value=""
# @e2 [button] "Promote build #418"
# @e3 [button] "Rollback production"

vapor-browser click tab_1 @e2 --epoch 1
# If a navigation, reload, or second snapshot advanced epoch to 2 first:
# Error: Stale snapshot epoch for tab 'tab_1' (expected epoch 1, current epoch is 2). Call browser_snapshot to get fresh refs before acting.`;

const BROWSER_SESSION_TLA_SNIPPET = `ActOnRef(t, r, expectedEpoch) ==
    /\\ t \\in Tabs /\\ r \\in Refs /\\ expectedEpoch \\in 0..MaxEpoch
    /\\ IF t \\in DOMAIN openTabs
          /\\ expectedEpoch = tabEpoch[t]
          /\\ r \\in tabRefs[t]
       THEN lastActionResult' = [kind |-> "ok", tab |-> t,
                                 ref |-> r, expectedEpoch |-> expectedEpoch]
       ELSE IF t \\in closedTabs \\/ t \\notin DOMAIN openTabs
            THEN lastActionResult' = [kind |-> "rejected_closed", tab |-> t,
                                      ref |-> r, expectedEpoch |-> expectedEpoch]
            ELSE lastActionResult' = [kind |-> "rejected_stale", tab |-> t,
                                      ref |-> r, expectedEpoch |-> expectedEpoch]
    /\\ UNCHANGED <<openTabs, tabEpoch, tabRefs, closedTabs>>

NoStaleRefAction ==
    lastActionResult.kind = "ok" =>
        /\\ lastActionResult.tab \\in DOMAIN openTabs
        /\\ lastActionResult.expectedEpoch = tabEpoch[lastActionResult.tab]
        /\\ lastActionResult.ref \\in tabRefs[lastActionResult.tab]`;

const HANDOFF_AND_WORKFLOW_SNIPPET = `# 1. Sign in once inside a named profile; every agent shares it live
vapor-browser login work https://dash.cloudflare.com \\
  --message "Sign in to the work Cloudflare account, then choose Return to agent"

# 2. Pause mid-run for a two-factor prompt without exposing codes to the prompt
vapor-browser show tab_1 --wait \\
  --message "Enter the 6-digit authenticator code, then choose Return to agent"

# 3. Record and replay a scoped workflow (v0.5.0+) with C QuickJS input normalization
vapor-browser teach tab_1 --as releases.promote
vapor-browser capabilities tab_1
vapor-browser run tab_1 releases.promote --json '{"input1":"build-418"}'`;

const REQUEST_ADMISSION_SNIPPET = `// Sources/VaporBrowserCore/RequestAdmission.swift (vapor-browser@bd023ed, error hint text shortened)
guard let rawHost = headers["host"], let host = Self.parseHostHeader(rawHost) else {
    return .deny(status: 400, reason: "Bad Request", message: "Missing or malformed Host header.")
}
guard Self.loopbackHosts.contains(host) || host == listenHost || allowedHosts.contains(host) else {
    return .deny(status: 403, reason: "Forbidden", message: "Host is not served by this daemon.")
}
if let rawOrigin = headers["origin"], !allowedOrigins.contains(Self.normalizeOrigin(rawOrigin)) {
    return .deny(status: 403, reason: "Forbidden", message: "Requests from web pages are not accepted.")
}`;

const INSTALL_AND_FORWARD_SNIPPET = `# Install VaporBrowser.app (7.3 MB .app, 2.7 MB .zip) + ~/.local/bin/vapor-browser on Apple silicon macOS 14+
curl -fsSL https://raw.githubusercontent.com/vaportown/vapor-browser/main/scripts/install.sh | sh
vapor-browser service install
vapor-browser setup-agents

# Optional: reach your Mac's signed-in profiles from a Linux devbox over Rex or SSH
rex forward 7846:127.0.0.1:7846
export VAPOR_BROWSER_URL=http://127.0.0.1:7846`;

export const AGENT_BROWSERS_MARKDOWN_BODY = `Pointing one coding agent at a public documentation page works with almost any browser tool. Running three concurrent coding agents across Claude Code, Codex, and Antigravity on one MacBook breaks desktop Chrome within minutes.

Picture a Tuesday afternoon shipping a web feature. Agent 1 is verifying a staging deploy gated by single sign-on (SSO) and a six-digit two-factor code. Agent 2 is testing a pull request on \`localhost:3000\`, where a failing API route returns \`HTTP 502\` without rendering an error banner on screen. Agent 3 hits a five-hour Claude quota limit mid-checklist, so \`vapor\` moves the task onto a Codex login while you review pull requests in your own browser.

Every familiar browser setup fails at least one of those three agents. Attaching to your everyday Chrome exposes Gmail, banking tabs, password vaults, and production consoles to prompt injection. Cloning a separate \`--user-data-dir\` folder blocks the second agent behind Chromium's single-process folder lock. Cloud browsers cannot reach \`localhost:3000\` without reverse tunnels, and raw Model Context Protocol (MCP) page dumps burn 50,000 tokens on a single dashboard.

\`vapor-browser\` (\`7.3 MB\` on macOS) takes a different path. Sign in once inside a named WebKit profile such as \`work\` or \`staging\`, and every terminal agent shares that session in parallel tabs. When a page needs 2FA or a CAPTCHA, the agent opens a native window with a one-line prompt, waits for \`⌘↩\`, and skips personal Chrome.

> **Why this matters if you ship with AI:** What multi-agent browsing needs on a developer Mac, and why six existing categories miss at least one piece.
> - Share one sign-in across Claude Code, Codex, and Antigravity without exposing personal Chrome cookies or hitting Chromium's single-process folder lock.
> - Keep per-step page snapshots under 800 tokens, and block clicks when a page navigates or updates underneath the agent.
> - Reach \`localhost:3000\` directly on your Mac and surface a native 120 Hz window when a site asks for 2FA or a CAPTCHA.

## What breaks under three concurrent coding agents

Most agent browser setups begin with Google Chrome because Chrome dominates desktop market share and ships the Chrome DevTools Protocol (CDP). Under concurrent coding agents, Chrome's process and profile design creates a three-way catch-22. Moving the browser to a headless container introduces a fourth failure mode.

> **Note (CDP (Chrome DevTools Protocol)):** Chrome's JSON-RPC debugging socket for inspecting tabs, evaluating JavaScript, and synthesizing input. Playwright and Puppeteer drive browsers over CDP, and anti-bot scripts inspect CDP side effects such as \`Runtime.enable\` to flag automated traffic.

First, Chrome blocks port-based debugging against your default profile. Starting in Chrome 136, Google [disabled \`--remote-debugging-port\` and \`--remote-debugging-pipe\`](https://developer.chrome.com/blog/remote-debugging-port) whenever the target points to the default \`user-data-dir\`. Chrome security engineers made this change because commodity infostealer malware was launching default profiles headlessly over loopback CDP to dump cookies and saved credentials.

Second, attaching to your personal browser collapses your trust boundary. Pairing [\`chrome-devtools-mcp\`](https://github.com/ChromeDevTools/chrome-devtools-mcp) \`--autoConnect\` with Chrome 144's \`chrome://inspect/#remote-debugging\` approval prompt, or installing a vendor extension, grants full browser reach. Your everyday Chrome holds active cookies for Gmail, Slack, banking tabs, password vaults, and production cloud root consoles. Chrome DevTools MCP's documentation states directly that an attached client can inspect and operate every tab in that browser. If an agent reads a GitHub issue or staging log carrying an indirect prompt injection, that untrusted prompt inherits your personal and production sessions.

Third, cloning a separate \`--user-data-dir\` folder isolates personal cookies at the price of Chromium's single-process lock (\`SingletonLock\`). One Chromium process owns one profile directory at a time. When Claude Code holds that profile open and a concurrent Codex agent launches against the same folder, Chromium refuses or opens a blank profile.

> **Note (Chromium SingletonLock):** A lock file Chromium creates inside each \`--user-data-dir\` folder so two browser processes cannot corrupt shared SQLite cookie and history tables. While Claude Code holds \`SingletonLock\`, a concurrent Codex browser cannot open that profile folder.

Developers respond by maintaining separate profile directories per coding tool and repeating SSO and 2FA logins across each folder. The moment \`vapor\` swaps a rate-limited Claude session onto a fresh Codex login, the replacement agent lands in an unauthenticated folder and stalls at the login screen.

Fourth, retreating to ephemeral headless Playwright sessions or cloud browsers trades local profile locks for context exhaustion and network blocks. Unpruned accessibility dumps inject 3,800 to 100,000+ tokens per page into context, evicting repository diffs after a few clicks. Headless Chromium flags and datacenter autonomous system numbers (ASNs) trigger Cloudflare and SSO bot walls before login. Remote cloud VMs also cannot reach \`localhost:3000\` without reverse tunnels.

> **Note (Datacenter ASNs & bot walls):** An Autonomous System Number identifies which network operator owns an IP block, such as AWS, GCP, or a home ISP. Cloudflare and enterprise Okta policies challenge datacenter ASNs far more strictly than office or residential IPs.

## Six agent browser architectures in 2026

By late 2026, tools for giving AI agents a web browser have settled into six architectural categories. Each category optimizes for a specific workload, and several excel at serverless scraping or V8 profiling. Evaluated against multi-agent software engineering on a developer Mac, each makes distinct trade-offs across two axes: **session residency** versus **control-plane state safety**.

| Category | Representative tools | Residency and engine | Control plane and safety |
| --- | --- | --- | --- |
| 1. CLI + CDP refs | \`vercel-labs/agent-browser\` | Local ~450 to 730 MB Chromium + Node socket | Compact CLI \`@eN\` refs; no \`--epoch\` CAS; no handoff UI |
| 2. Nested LLM loops | \`browser-use\`, \`Stagehand\` | Local or remote Chromium + Python/TS SDK | Inner LLM planner (5K to 25K+ tok/step, 1.5 to 5 s latency) |
| 3. Cloud fleets | \`Browserbase\`, \`Steel.dev\`, \`Hyperbrowser\`, \`Anchor\` | Metered datacenter VMs + $8 to $10/GB proxies | Remote CDP or \`Stagehand\`; 2.5 to 3.6 s cold starts; no direct \`localhost\` |
| 4. MCP protocol drivers | \`Playwright MCP\`, \`Chrome DevTools MCP\` | Personal Chrome (\`--autoConnect\`) or 1-process clone | 3K to 8K+ schema tokens + 3.8K to 100K+ ARIA dumps |
| 5. CUA VLMs & extensions | \`Operator\`, \`Claude in Chrome\`, \`Skyvern\` | Cloud desktop VM, DOM+SoM Playwright, or Chrome ext | 3 to 15 s VLM round-trips; pixel CUA drifts; Chrome ext vendor-locks |
| 6. Light DOM engines | \`Lightpanda\` (Zig + V8) | Local 30 to 50 MB stateless process | No GPU/pixel paint (\`<canvas>\`/WebGL), partial Web APIs, zero handoff |
| Target architecture | \`vapor-browser\` \`v0.6.0\` | 7.3 MB macOS \`WKWebView\` daemon + UUIDv5 profiles | 0-schema CLI \`@eN\` (200 to 800 tok), DOM ref + \`--epoch\` CAS, 120 Hz handoff |

### 1. CLI and CDP reference wrappers (vercel-labs/agent-browser)

Vercel Labs' [\`agent-browser\`](https://github.com/vercel-labs/agent-browser) proved an important point about coding agents: terminal agents with Bash do not need forty MCP tool schemas to click a link. Its CLI walks interactive DOM nodes and prints short \`@e1\`, \`@e2\` references, cutting per-step context to 300 to 950 tokens with zero schema tax. Because it wraps Playwright and \`chrome-for-testing\`, it also runs natively on Linux workstations.

Its architectural seams appear under concurrency, shared tabs, and authenticated portals, starting with the absence of an \`--epoch\` Compare-And-Swap check on element references:

> **Note (--epoch Compare-And-Swap):** Compare-And-Swap (CAS) attaches a version counter (\`--epoch 1\`) to every snapshot. If a navigation, reload, or parallel agent bumps the epoch before \`click @e4\` arrives, the browser rejects the stale click instead of hitting the wrong button.

- **Unfenced \`@eN\` snapshots:** An \`@eN\` reference in \`agent-browser\` carries no monotonic snapshot counter. If an async navigation, reload, or second agent snapshot updates the ref map before \`click @e4\` runs, the daemon dispatches against stale indices without failing closed.
- **450 to 730 MB Chromium footprint and socket leaks:** Installing \`agent-browser\` downloads \`chrome-for-testing\` (~450 to 730 MB with browser caches) alongside a Node socket daemon. When parallel agents time out or receive \`SIGINT\`, orphaned Chromium processes and stale \`.sock\`, \`.config\`, and \`.target\` files accumulate on disk. Agents that omit session flags also collide inside the shared default session.
- **CDP bot signals and missing handoff UI:** Driving \`chrome-for-testing\` over Playwright and CDP exposes \`Runtime.enable\` and automation signals that trip Cloudflare Turnstile and enterprise SSO gates. When a gate appears, \`agent-browser\` has no native macOS window that displays instructions, waits while you enter a time-based one-time password (TOTP) code, and returns control.

### 2. Nested LLM-in-the-loop frameworks (browser-use and Stagehand)

Libraries such as [\`browser-use\`](https://github.com/browser-use/browser-use) (Python) and \`Stagehand\` (TypeScript) wrap Playwright inside an inner language-model loop. Callers invoke high-level methods such as \`agent.run("export November invoices")\` or \`stagehand.act("click deploy")\`. Inside each call, an inner planner model reads DOM slices or screenshots to select elements and retry failed selectors.

Inside a standalone Python cron script where no outer coding agent exists, an inner LLM loop is practical. Called from Claude Code, Codex, or Antigravity, it puts two models in conflict:

- **Context split and double token burn:** The outer coding agent holds your git diff, TypeScript types, API routes, and test assertions. The inner browser model lacks that repository context and sees only a cropped DOM slice. Every action pays an extra inner-LLM round-trip burning 5,000 to 25,000+ tokens and adding 1.5 to 5 seconds of latency.
- **Opaque error summarization:** When a form submission fails because staging returned \`HTTP 422\` with a JSON validation error, coding agents need the status code and \`console.error\` trace. Nested frameworks summarize page state in prose, hiding network telemetry behind a second model while pulling in 500+ MB of Python, Node, and Chromium packages.

### 3. Cloud browser infrastructure (Browserbase, Steel.dev, Hyperbrowser, and Anchor Browser)

Managed cloud browser platforms host containerized Chromium fleets behind WebSocket CDP endpoints and SDKs. When a production backend needs 250 isolated headless browsers at 3:00 AM to scrape public catalogs in parallel, cloud fleets remove container scheduling and host memory spikes.

For interactive local software development, remote datacenter residency works against every step of the loop:

- **Cold-start and WAN latency taxes:** [Published session benchmarks](https://browserarena.ai/) measure cold starts at 2.5 seconds on Anchor Browser, 2.7 seconds on Hyperbrowser, and 3.6 seconds on Steel.dev before first navigation. Every subsequent CDP command pays wide-area network round-trip time.
- **Datacenter ASN bot walls and metered think time:** Cloud VMs egress from datacenter IP blocks that Cloudflare, Akamai, and Okta challenge by default. Passing those checks requires residential proxies billed around $8 to $10 per gigabyte atop session plans ($30 to $250+ per month, or ~$0.10 per browser-hour). Hourly session meters continue ticking during the 10 to 30 seconds a coding LLM spends editing files between clicks.
- **No direct \`localhost\` and third-party cookie storage:** A container in \`us-east-1\` cannot reach \`http://localhost:3000\` without running reverse tunnels such as ngrok or Cloudflare Tunnel. Authenticated staging portals require either uploading session cookies into third-party cloud storage or typing 2FA codes through a compressed WebRTC iframe.

### 4. MCP and raw protocol drivers (Playwright MCP and Chrome DevTools MCP)

Microsoft's [\`@playwright/mcp\`](https://github.com/microsoft/playwright-mcp) and Google's [\`chrome-devtools-mcp\`](https://github.com/ChromeDevTools/chrome-devtools-mcp) expose browser protocols directly over MCP. For V8 CPU flamecharts, heap allocation timelines, Chrome extension service-worker debugging, or cross-browser Playwright test suites, these two servers are purpose-built tools.

Used as a daily browser for terminal coding agents, raw MCP drivers hit two walls around MCP tool-schema overhead and unpruned ARIA trees:

> **Note (MCP schema tax & ARIA trees):** Registering 40 MCP browser tools injects 3,000 to 8,000 tokens of JSON Schema into turn 1 before any tab opens. Raw ARIA accessibility trees serialize every screen-reader node on the page, often exceeding 50,000 tokens on dense cloud consoles.

- **Turn-1 schema overhead and ARIA context blowups:** Exporting 20 to 60 MCP tools spends 3,000 to 8,000+ tokens on turn 1, even when a task never opens a browser. After navigation, \`playwright-mcp\` emits unpruned ARIA trees spanning 3,800 tokens on small pages and 50,000 to 100,000+ tokens on dense consoles (\`microsoft/playwright-mcp\` issue #889). Three snapshots on a cloud console can fill half a 200K context window and force lossy history compaction.
- **The Chrome profile lock catch-22:** Both servers inherit Chromium's profile rules. Pairing \`chrome-devtools-mcp\` \`--autoConnect\` with Chrome 144's \`chrome://inspect/#remote-debugging\` prompt exposes personal cookies and password vaults. Pointing \`playwright-mcp\` at a separate \`--user-data-dir\` locks that directory to one browser process, blocking concurrent agents from sharing the sign-in.

### 5. Computer-use VLMs and vendor browser extensions (Operator, Skyvern, and Claude in Chrome)

A fifth group couples vision-language models (VLMs) or vendor-specific browser extensions to page interaction via computer-use pixel loops and Set-of-Mark overlays. OpenAI's \`Operator\` and desktop computer-use agents (CUA) operate on raw viewport pixels. \`Skyvern\` pairs Playwright DOM extraction with Set-of-Mark visual overlays, while \`Claude in Chrome\` runs inside Anthropic's Chrome extension.

> **Note (CUA & Set-of-Mark overlays):** Computer-Using Agents (CUA) inspect screenshots and click predicted \`(x, y)\` pixel coordinates, which works even on \`<canvas>\` or WebGL apps. Set-of-Mark (SoM) hybrids draw numbered bounding boxes onto screenshots so a vision model picks a box label instead of raw coordinates.

Pixel CUA loops shine on legacy apps drawn inside a single \`<canvas>\` or native OS dialogs outside the browser. Across everyday web engineering, each variant introduces distinct bottlenecks:

- **3 to 15 second VLM round-trips and pixel drift:** Screenshot encoding and VLM inference add 3 to 15 seconds per step across both pixel CUA and Set-of-Mark pipelines. On pure pixel CUA (\`Operator\` and desktop CUA), sticky headers, scroll offsets, or Retina \`devicePixelRatio\` mismatches shift targets beneath \`(x, y)\` coordinates.
- **Telemetry gaps in pixel-only loops:** While \`Skyvern\` and Chrome extensions can inspect Playwright or browser state, pure pixel CUA loops see only rendered frames. A spinning button looks identical in pixels whether caused by a slow query, a CORS error, or an \`HTTP 502\` response.
- **Extension cookie exposure and vendor lock-in:** \`Claude in Chrome\` runs inside your personal Chrome profile and requires a Claude subscription. When \`vapor\` switches a rate-limited session from Claude Code to Codex, Codex cannot drive \`Claude in Chrome\`, and personal tabs share the extension's trust boundary.

### 6. Stateless DOM engines (Lightpanda)

[\`Lightpanda\`](https://github.com/lightpanda-io/browser) implements a headless browser engine in Zig, pairing V8 and \`libcurl\` with a custom DOM tree while omitting the layout, compositor, and GPU paint pipeline. Using 30 to 50 MB of RAM with sub-100-millisecond startup, it excels at high-volume stateless HTML extraction on Linux servers.

Omitting the pixel pipeline creates two hard limits for interactive web engineering:

- **No GPU paint pipeline and partial Web API coverage:** Lightpanda provides partial DOM and Web API coverage without CSS layout geometry, \`<canvas>\`, or WebGL. Visual verification screenshots do not exist, and layout-dependent client SPAs hit compatibility gaps.
- **Impossible human handoff:** Without a window server or pixel renderer, \`Lightpanda\` cannot open a window for SSO, passkeys, TOTP 2FA, or CAPTCHAs.

## Modeling a ten-step staging verification budget

Architectural differences sharpen when modeled across a multi-step debugging task instead of a single page load. Consider an analytical ten-step staging budget on loopback or staging: complete one SSO and 2FA sign-in, navigate three routes, fill three inputs, and click four buttons. Step 7 inserts a 48-pixel async banner before the click, and step 8 interleaves a second snapshot. Step 9 logs an \`HTTP 502\` on \`POST /api/deploy\`, and step 10 swaps the session from Claude Code to Codex.

| Browser stack | 10-step context tokens | Tool-call wall time | Local disk footprint | Stale-DOM guard | 2FA swap survival |
| --- | --- | --- | --- | --- | --- |
| \`Playwright MCP\` | 48K to 120K+ tok | 180 to 450 ms | ~450 to 730 MB | Unchecked ref | 1-process lock |
| \`agent-browser\` | 4.5K to 8.5K tok | 120 to 320 ms | ~450 to 730 MB | No \`--epoch\` CAS | No handoff UI |
| \`Browserbase + Stagehand\` | 65K to 180K tok | 1,800 to 5,200 ms | ~65 MB + cloud VM | Inner LLM retry | Tunnel + vault |
| \`Claude in Chrome / CUA\` | 32K to 90K tok | 3,000 to 15,000 ms | ~450 MB host app | Unchecked \`(x, y)\` | Vendor-locked |
| \`vapor-browser\` \`v0.6.0\` | 3.8K to 6.8K tok | 35 to 110 ms | 7.3 MB \`.app\` | DOM ref + CAS | UUIDv5 + \`⌘↩\` |

Context tokens sum documented turn-1 schemas plus ten observations. Tool-call wall time measures round-trip time from tool call to returned result, excluding network page loads and outer-model thinking. An ARIA MCP server spending 8,000 tokens per snapshot plus 5,000 schema tokens burns 85,000 tokens on browser state, crowding out repository diffs. Nested \`Stagehand\` or \`browser-use\` loops pay ten inner-LLM round-trips, while pixel drivers misclick under the 48-pixel banner shift and un-fenced ref drivers misclick after an interleaved snapshot.

## Five compounding decisions inside vapor-browser

We built \`vapor-browser\` (shipped at \`v0.6.0\`, commit \`bd023ed\`) for the upper-right cell of Figure 1. It runs as a persistent local macOS daemon shared across concurrent coding agents from any vendor, paired with an isolated desktop window for direct browsing. Five systems decisions compound inside its \`7.3 MB\` \`.app\` bundle (\`2.7 MB\` notarized \`.zip\`).

### 1. Deterministic UUIDv5 WebKit profiles and an isolated desktop window

Instead of shipping a 450 to 730 MB Chromium build, \`VaporBrowser.app\` links macOS's system \`WebKit.framework\`. The signed \`7.3 MB\` bundle contains the \`2.8 MB\` \`vapor-browser\` Swift 6 executable, the \`1.1 MB\` \`vapor-engram-worker\` binary, and \`Sparkle.framework\`. Idle auto-updates run behind \`UpdateInstallGate\` so active agent tabs are never interrupted mid-run.

To eliminate Chromium's \`--user-data-dir\` lock without touching Safari or Chrome data, [\`StoreId.swift\`](https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserCore/StoreId.swift) maps profile names (\`work\`, \`staging\`, \`claude:team-a\`) to isolated containers via UUIDv5 and \`WKWebsiteDataStore\`. It rejects path traversal, separators, and reserved prefixes, then hashes each name under fixed namespace \`7B6E3A40-9C2D-4F18-B5A1-3E8D7C6B5A49\`. That store lives inside the LaunchAgent daemon (\`town.vapor.browser\` on \`127.0.0.1:7846\`), alongside \`nonPersistent()\` stores for \`--ephemeral\` tabs.

> **Note (UUIDv5 & WKWebsiteDataStore):** UUIDv5 hashes a human name such as \`"work"\` under a fixed namespace into the same 128-bit identifier every time. Passing that UUID to macOS \`WKWebsiteDataStore\` opens an isolated cookie and storage container that multiple WebKit tabs share safely in memory.

Because one local Swift daemon hosts the \`WKWebsiteDataStore\` objects in memory, concurrent agents in Claude Code, Codex, and Antigravity can call \`vapor-browser open ... --profile work\` simultaneously. Each agent receives its own \`tabId\` sharing live cookies, \`localStorage\`, and IndexedDB in the \`work\` store without SQLite lock errors. When \`vapor\` moves a rate-limited session from Claude to Codex, \`work\` stays signed in because the profile belongs to \`town.vapor.browser\` instead of a vendor extension. Personal Chrome and Safari cookies, saved passwords, and extensions do not exist in the process.

In \`v0.6.0\`, launching \`VaporBrowser.app\` from \`~/Applications\` or routing \`http://\` and \`https://\` links via LaunchServices opens [\`DesktopBrowserWindowController\`](https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserUI/DesktopBrowserWindow.swift). This 1060x720 desktop window provides native keyboard navigation backed by its own dedicated \`WKWebsiteDataStore\`, isolated from every agent profile.

### 2. Live data-vapor-ref DOM attributes and TLA+-verified --epoch Compare-And-Swap

The local daemon speaks two transports. \`POST /rpc\` serves the CLI, while \`POST /mcp\` (and \`vapor-browser mcp\` stdio) exposes 18 tools for Cursor, Windsurf, and Zed. For terminal coding agents, \`vapor-browser setup-agents\` installs a 68-line \`SKILL.md\` that drives the CLI directly at **0 upfront MCP schema tokens**.

When an agent runs \`vapor-browser snapshot tab_1\`, [\`Snapshot.swift\`](https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserCore/Snapshot.swift) extracts visible interactive elements (\`a\`, \`button\`, \`input\`, \`textarea\`, \`select\`, ARIA controls, and \`contenteditable\`) and tags \`@e1\` through \`@e150\`. It masks password values as \`••••••\`, caps accessible names at 160 characters, and appends a 1,000-character text preview plus a one-line diagnostic count. Typical snapshots use **200 to 800 tokens**.

\`\`\`bash
vapor-browser open https://staging.example.com/deploys --profile work
# -> { "epoch": 0, "profile": "work", "tabId": "tab_1", "title": "Deploys", "url": "https://staging.example.com/deploys" }

vapor-browser wait tab_1 --selector "[data-ready]" --timeout 10
vapor-browser snapshot tab_1 --selector "main" --max-elements 150
# [tab_1 | profile: work | epoch: 1] Deploys - https://staging.example.com/deploys
# @e1 [textbox] "Filter branch" value=""
# @e2 [button] "Promote build #418"
# @e3 [button] "Rollback production"

vapor-browser click tab_1 @e2 --epoch 1
# If a navigation, reload, or second snapshot advanced epoch to 2 first:
# Error: Stale snapshot epoch for tab 'tab_1' (expected epoch 1, current epoch is 2). Call browser_snapshot to get fresh refs before acting.
\`\`\`

\`vapor-browser\` prevents stale or shifted clicks with two complementary guards instead of a DOM mutation observer:

1. **In-place layout shifts:** \`Snapshot.swift\` stamps \`data-vapor-ref="@e2"\` directly onto the live DOM node instead of recording \`(x, y)\` coordinates or re-indexing elements at click time. If an async 48-pixel banner pushes \`Promote build #418\` downward, \`clickRefJS\` resolves the exact node carrying \`data-vapor-ref="@e2"\`. If React unmounts that node, \`clickRefJS\` fails closed with \`"Element not found for ref @e2"\`.
2. **Interleaved navigations and concurrent snapshots:** Inside [\`BrowserSessionLedger\`](https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserCore/SessionState.swift), \`open\` starts at \`epoch: 0\`, and every explicit \`navigate\`, \`back\`, \`reload\`, \`snapshot\`, or \`invalidateWorkflowRefs\` RPC increments \`epoch\` and updates \`knownRefs\`. Every \`click\` and \`type\` requires \`--epoch <N>\`; if another navigation or concurrent agent snapshot advanced \`epoch\`, \`validateAction\` throws \`SessionError.staleEpoch\` before touching WebKit.

\`\`\`text
ActOnRef(t, r, expectedEpoch) ==
    /\\ t \\in Tabs /\\ r \\in Refs /\\ expectedEpoch \\in 0..MaxEpoch
    /\\ IF t \\in DOMAIN openTabs
          /\\ expectedEpoch = tabEpoch[t]
          /\\ r \\in tabRefs[t]
       THEN lastActionResult' = [kind |-> "ok", tab |-> t,
                                 ref |-> r, expectedEpoch |-> expectedEpoch]
       ELSE IF t \\in closedTabs \\/ t \\notin DOMAIN openTabs
            THEN lastActionResult' = [kind |-> "rejected_closed", tab |-> t,
                                      ref |-> r, expectedEpoch |-> expectedEpoch]
            ELSE lastActionResult' = [kind |-> "rejected_stale", tab |-> t,
                                      ref |-> r, expectedEpoch |-> expectedEpoch]
    /\\ UNCHANGED <<openTabs, tabEpoch, tabRefs, closedTabs>>

NoStaleRefAction ==
    lastActionResult.kind = "ok" =>
        /\\ lastActionResult.tab \\in DOMAIN openTabs
        /\\ lastActionResult.expectedEpoch = tabEpoch[lastActionResult.tab]
        /\\ lastActionResult.ref \\in tabRefs[lastActionResult.tab]
\`\`\`

We modeled \`BrowserSessionLedger\` in [\`specs/BrowserSession.tla\`](https://github.com/vaportown/vapor-browser/blob/bd023ed/specs/BrowserSession.tla) and verified its state invariants (\`ProfileIsolation\`, \`NoStaleRefAction\`, \`ClosedTabHasNoRefs\`) and temporal properties (\`ProfileIsolationStep\`, \`MonotonicEpoch\`, \`ClosedTabImmutable\`) with TLA+ and TLC. Those rules guarantee that tabs never switch profiles, epochs never count backward, stale clicks never fire, and closed tabs reject actions. In Swift, [\`SimulationTests.swift\`](https://github.com/vaportown/vapor-browser/blob/bd023ed/Tests/VaporBrowserCoreTests/SimulationTests.swift) replays 100 deterministic random seeds (\`SplitMix64\`) across 150 steps each and validates JSONL traces via \`specs/validate_trace.py\`.

> **Note (TLA+ & the TLC model checker):** TLA+ specifies state machines mathematically: \`/\\\` means AND, and \`x'\` denotes a variable's value in the next step. The TLC model checker explores every reachable sequence of opens, navigations, snapshots, clicks, and closes to verify that no path violates safety.

### 3. Uninstrumented WKWebView and 120 Hz native human handoff

Because \`vapor-browser\` drives \`WKWebView\` through Swift AppKit and WebKit APIs instead of CDP, \`navigator.webdriver\` stays \`false\` and zero \`Runtime.enable\` or \`cdc_\` globals appear in page context. Connections use macOS \`Network.framework\` and \`CFNetwork\` TLS and HTTP/2-HTTP/3 stacks from your residential IP.

During automation, the daemon runs with activation policy \`.accessory\` offscreen, staying out of \`⌘Tab\` and never stealing focus. \`vapor-browser\` never types passwords or payment details and never solves or bypasses CAPTCHAs. When a site requires SSO, 2FA, or a CAPTCHA, the agent calls \`login\` or \`show --wait --message "..."\` so you complete that step directly in the window.

\`\`\`bash
# 1. Sign in once inside a named profile; every agent shares it live
vapor-browser login work https://dash.cloudflare.com \\
  --message "Sign in to the work Cloudflare account, then choose Return to agent"

# 2. Pause mid-run for a two-factor prompt without exposing codes to the prompt
vapor-browser show tab_1 --wait \\
  --message "Enter the 6-digit authenticator code, then choose Return to agent"

# 3. Record and replay a scoped workflow (v0.5.0+) with C QuickJS input normalization
vapor-browser teach tab_1 --as releases.promote
vapor-browser capabilities tab_1
vapor-browser run tab_1 releases.promote --json '{"input1":"build-418"}'
\`\`\`

[\`HandoffFooter.swift\`](https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserUI/HandoffFooter.swift) renders a layer-backed 120 Hz \`CALayer\` bar (\`#1e1f22\` charcoal with an \`#e85d2a\` status dot) beneath the \`WKWebView\`. It displays \`profile · host\`, the agent's instruction, and **Return to agent** (\`⌘↩\`) plus **Cancel** (\`Esc\`). Pressing \`⌘↩\` returns \`{ "status": "done" }\` to the waiting CLI and leaves the signed-in tab open. Computed properties \`TabHandle.isHumanHeld\` (\`WebKitEngine.swift\`) and \`TabActivitySnapshot.isProtected\` ([\`Lifecycle.swift\`](https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserCore/Lifecycle.swift)) guard visible, minimized, and handoff windows. Protected tabs never get closed by the 16-tab least-recently-used (LRU) cap, 30-minute idle reaper, or \`DispatchSourceMemoryPressure\` eviction.

### 4. Annotated vision fallback, passive ring-buffer logs, and QuickJS workflows

Compact DOM snapshots cover roughly 95% of web engineering actions. Two targeted mechanisms handle custom rendering and silent backend errors before workflows enter the picture:

- **Two-frame annotated vision fallback:** For \`<canvas>\` views or custom widgets, \`screenshot tab_1 --annotate\` injects \`#__vapor_annotate_overlay__\` for two \`requestAnimationFrame\` ticks. WebKit composites \`#e85d2a\` \`@eN\` badges onto the PNG, removes the overlay, and pairs with \`click tab_1 --xy <x> <y>\`.
- **Passive 100-entry diagnostic ring buffer:** At document start, [\`Diagnostics.swift\`](https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserCore/Diagnostics.swift) captures \`console.error\`, \`console.warn\`, uncaught exceptions, unhandled rejections, and \`fetch\`/\`XHR\` statuses \`>= 400\` into a 100-entry \`TabDiagnosticBuffer\` ring buffer. Synchronous \`alert\`, \`confirm\`, and \`prompt\` modals are logged and auto-dismissed so tabs cannot hang an agent. Snapshots append a one-line count so agents know when to run \`vapor-browser logs tab_1\`.

In \`v0.5.0\`, \`vapor-browser teach\` records up to 32 clicks and edits on controls with stable \`id\` or \`data-testid\` attributes, omitting field values. Input transforms run in a sandboxed QuickJS worker (\`vapor-engram-worker\`) enforcing \`64 KiB\` source, \`256 KiB\` JSON, \`16 MiB\` heap, \`512 KiB\` stack, and \`200 ms\` deadline limits.

> **Note (Sandboxed QuickJS worker):** QuickJS is a compact C JavaScript engine created by Fabrice Bellard. Vapor Browser runs it in a helper process with zero filesystem or network APIs so saved workflow scripts format JSON inputs without touching cookies.

During \`vapor-browser run\`, text edits prompt a native **Approve once** sheet. Click steps highlight the target control so you click it yourself and choose **Return to agent**, governed by [\`specs/EngramExecution.tla\`](https://github.com/vaportown/vapor-browser/blob/bd023ed/specs/EngramExecution.tla).

### 5. Loopback origin checks and navigation guards

Because the local daemon holds your signed-in work profiles, any website open in Safari or Chrome could try to hijack those sessions over localhost. To stop untrusted tabs from driving your profiles, the daemon blocks two browser-to-localhost attacks: cross-site \`POST\` requests and DNS rebinding.

> **Note (Cross-site localhost & DNS rebinding):** An open Chrome tab can silently \`POST\` to localhost, or an attacker domain (\`evil.example\`) can expire its DNS record and re-point to \`127.0.0.1\`. Rejecting browser \`Origin\` headers and non-loopback \`Host\` headers at the socket blocks both attacks.

\`\`\`swift
// Sources/VaporBrowserCore/RequestAdmission.swift (vapor-browser@bd023ed, error hint text shortened)
guard let rawHost = headers["host"], let host = Self.parseHostHeader(rawHost) else {
    return .deny(status: 400, reason: "Bad Request", message: "Missing or malformed Host header.")
}
guard Self.loopbackHosts.contains(host) || host == listenHost || allowedHosts.contains(host) else {
    return .deny(status: 403, reason: "Forbidden", message: "Host is not served by this daemon.")
}
if let rawOrigin = headers["origin"], !allowedOrigins.contains(Self.normalizeOrigin(rawOrigin)) {
    return .deny(status: 403, reason: "Forbidden", message: "Requests from web pages are not accepted.")
}
\`\`\`

[\`RequestAdmission.swift\`](https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserCore/RequestAdmission.swift) checks headers **before reading any HTTP body**. It rejects unapproved \`Origin\` headers, \`Sec-Fetch-Site: cross-site\` or \`same-site\` requests, browser \`OPTIONS\` preflights, and non-loopback \`Host\` headers (blocking tricks like \`127.0.0.1:7846.evil.example\`). Binding off loopback requires \`--auth-token-file\` (\`chmod 600\`) verified in constant time, and \`WebNavigationPolicy\` blocks page-initiated \`file:\`, \`data:\`, and \`javascript:\` navigations. CI speed ratchets enforce \`swift_test_ms <= 6,000 ms\` and \`native_ui_test_ms <= 10,000 ms\`.

## Where vapor-browser stops and other tools win

Choosing \`WKWebView\` and AppKit delivers a \`7.3 MB\` app bundle, concurrent UUIDv5 profile sharing, and 120 Hz native handoff, while defining exact boundaries where other tools win:

| Evaluation dimension | CLI + CDP refs (\`agent-browser\`) | Nested LLM loops (\`browser-use\`, \`Stagehand\`) | Cloud fleets (\`Browserbase\`, \`Steel\`, \`Anchor\`) | MCP protocol (\`Playwright\` & \`DevTools MCP\`) | CUA VLMs & ext (\`Operator\`, \`Claude ext\`, \`Skyvern\`) | Light DOM engines (\`Lightpanda\`) | Vapor Browser (\`v0.6.0\`) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Browser engine and residency | Local \`chrome-for-testing\` (Blink) via Node + Playwright | Local or remote Chromium via Python/Node loop | Remote containerized Chromium VM in datacenter | Local Chrome or Playwright Chromium over MCP | Cloud VM (\`Operator\`), DOM+SoM (\`Skyvern\`), or Chrome ext | Local Zig DOM + V8 + \`libcurl\` (no pixel paint) | Local macOS \`WKWebView\` daemon (\`127.0.0.1:7846\`) + desktop app |
| Local disk footprint | ~450 to 730 MB Chromium + Node | 500+ MB Python/Node + Chromium | ~65 MB SDK (1 GB+ cloud VM) | ~450 to 730 MB Chromium + Node MCP | ~450 MB host Chrome (0 MB local for cloud CUA) | 30 to 50 MB static binary | 7.3 MB \`.app\` (2.8 MB daemon + 1.1 MB worker + Sparkle; 2.7 MB \`.zip\`) |
| Turn-1 tool schema tax | 0 tokens (shell skill file) | 0 to 1,200 tokens (SDK wrapper) | 0 to 3,500 tokens (SDK or MCP) | 3,000 to 8,000+ tokens (20 to 60 tools) | 1,500 to 4,000 tokens | Depends on CDP/Playwright client | 0 tokens via CLI (68-line \`SKILL.md\`); 18 MCP tools |
| Tokens per observation | 300 to 950 tokens (\`@eN\` list) | 5,000 to 25,000+ tokens (outer + inner LLM) | 1,200 to 25,000 tokens (ARIA or \`Stagehand\`) | 3,800 to 100,000+ tokens (unpruned ARIA) | 3,000 to 12,000 tokens (image tiles or SoM) | 400 to 4,000 tokens (HTML/text) | 200 to 800 tokens (\`@e1..@e150\` + 1,000-char preview) |
| Tool-call wall time | 120 to 320 ms | 1,500 to 5,000 ms (inner LLM) | 2,500 to 3,600 ms cold start + WAN RTT | 180 to 450 ms | 3,000 to 15,000 ms (VLM round-trip) | 40 to 160 ms | 35 to 110 ms over loopback HTTP |
| Stale-DOM and epoch safety | No \`--epoch\` CAS across snapshots | Non-deterministic inner LLM retry | Playwright selector timeouts | No monotonic epoch CAS | Pixel CUA drifts; \`Skyvern\` re-runs SoM | Unfenced CDP node IDs | Live \`data-vapor-ref\` DOM attribute + TLA+ \`--epoch\` CAS |
| Concurrent multi-agent sharing | Default session collides; leaks \`.sock\` | 1-process Chromium profile lock | Parallel VMs (billed hourly + proxy GB) | Chrome \`--user-data-dir\` 1-process lock | Extensions contend for Chrome tab focus | Stateless contexts; no persistent profile | Concurrent tabs share named UUIDv5 \`WKWebsiteDataStore\` |
| Personal cookie isolation | Isolated if fresh profile | Isolated if fresh profile | Session cookies stored in third-party cloud | DevTools MCP \`--autoConnect\` exposes personal cookies | \`Claude in Chrome\` shares personal cookies | Ephemeral memory only | Zero personal Safari/Chrome data; desktop store separate |
| Human SSO, 2FA, and CAPTCHA | No native handoff UI | Manual terminal pause | Remote WebRTC iframe with input lag | Opens Chrome without return signal | Shared Chrome tab or VNC stream | Impossible (no window/pixel renderer) | Offscreen default; 120 Hz AppKit footer (\`Return to agent ⌘↩\`) |
| Survives Claude-to-Codex swap | Only if sharing exact socket | Tied to script process | Re-hydrates cloud context ID | Blocked by \`--user-data-dir\` lock | \`Claude in Chrome\` locked to Anthropic | Stateless | Yes; profile owned by \`town.vapor.browser\` |
| Anti-bot and network posture | CDP \`Runtime.enable\` trips walls | Playwright/CDP signals exposed | Datacenter ASN blocked ($8 to $10/GB proxy) | CDP flags visible to bot checks | Residential in Chrome; cloud CUA blocked | \`libcurl\` TLS + partial Web APIs | \`navigator.webdriver=false\`, zero CDP, residential macOS TLS |
| Direct \`localhost\` + 5xx logs | Direct \`localhost\`; manual log call | Direct locally; inner LLM hides traces | Needs ngrok/Cloudflare tunnel | Direct \`localhost\` + full DevTools | Pixel CUA blind to 502; \`Skyvern\`/ext inspect | Direct \`localhost\`; no paint logs | Direct \`localhost\` + 100-entry ring buffer + dialog auto-dismiss |
| Better than Vapor Browser at | Local Linux workstations and Blink-only layout bugs | Standalone Python/Node jobs with no outer coding agent | 100 to 1,000+ parallel serverless scraping or QA jobs | Chrome DevTools CPU/heap flamecharts, extensions, cross-browser E2E | Canvas-only legacy apps without DOM, or full OS desktop GUI control | High-throughput stateless text scraping on Linux under 50 MB RAM | Baseline limits: Apple silicon macOS 14+ only; no Chrome extensions or Google OAuth WebViews |

Four operational boundaries apply on macOS:

1. **Apple silicon macOS 14+ WebKit only:** \`vapor-browser\` links macOS \`WebKit.framework\`. Linux cloud agents connect to your Mac's profiles over \`rex forward\`, SSH port forwarding (\`ssh -L\`), or Tailscale with \`--auth-token-file\`. Without a Mac in the loop, use Playwright or \`agent-browser\` on Linux.
2. **No Chrome extensions or Blink DevTools traces:** WebKit is Safari's engine, not Blink. For Manifest V3 extensions, Blink-only CSS regressions, or V8 CPU flamecharts, use \`chrome-devtools-mcp\` or Playwright.
3. **Google OAuth embedded web-view blocks (\`disallowed_useragent\`):** Google blocks embedded web-view sign-in on several OAuth clients. Magic links, GitHub OAuth, and SAML/OIDC providers that permit WebKit sign in normally; restricted Google OAuth flows require a desktop browser.

Fourth, sites requiring hardware-key WebAuthn in WebKit without an OTP fallback trigger \`NotAllowedError\` on \`navigator.credentials.get()\`. Since \`v0.4.5\`, \`vapor-browser\` logs \`webauthn_blocked\` and shows an **Open in Browser** button in the handoff footer so agents stop retrying immediately.

> **Note (Hardware WebAuthn in WebKit):** Physical USB or NFC security keys such as YubiKeys authenticate through the browser's WebAuthn API (\`navigator.credentials.get\`). Embedded macOS \`WKWebView\` instances reject hardware-key prompts with \`NotAllowedError\` when a site offers no six-digit TOTP fallback.

Install the signed \`VaporBrowser.app\` bundle, register the LaunchAgent, and configure Claude Code, Codex, and Antigravity in three commands:

\`\`\`bash
# Install VaporBrowser.app (7.3 MB .app, 2.7 MB .zip) + ~/.local/bin/vapor-browser on Apple silicon macOS 14+
curl -fsSL https://raw.githubusercontent.com/vaportown/vapor-browser/main/scripts/install.sh | sh
vapor-browser service install
vapor-browser setup-agents

# Optional: reach your Mac's signed-in profiles from a Linux devbox over Rex or SSH
rex forward 7846:127.0.0.1:7846
export VAPOR_BROWSER_URL=http://127.0.0.1:7846
\`\`\``;

export const POST_AGENT_BROWSERS: BlogPostDocument = {
  slug: "agent-browsers-and-vapor-browser",
  title: "Why Chrome breaks when three coding agents browse at once",
  dek: "Desktop Chrome exposes personal cookies or blocks concurrent agents behind a profile lock, while cloud browsers miss localhost. Vapor Browser shares WebKit profiles.",
  category: "Browser internals",
  publishedAt: "2026-12-06",
  readingMinutes: 16,
  indexable: true,
  headings: [
    {
      id: "the-multi-agent-browser-dilemma",
      label: "What breaks under three concurrent coding agents",
    },
    {
      id: "six-agent-browser-architectures",
      label: "Six agent browser architectures in 2026",
    },
    {
      id: "benchmarking-a-staging-verification-loop",
      label: "Modeling a ten-step staging verification budget",
    },
    {
      id: "inside-vapor-browser",
      label: "Five compounding decisions inside vapor-browser",
    },
    {
      id: "where-vapor-browser-stops",
      label: "Where vapor-browser stops and other tools win",
    },
  ],
  highlights: [
    "Six agent browser categories compared on a ten-step staging loop",
    "Named WebKit profiles shared concurrently inside a 7.3 MB Mac app",
    "Live DOM element tags paired with snapshot version checks",
    "120 Hz native Mac handoff windows that keep 2FA out of prompts",
  ],
  review: {
    author: "Vapor Engineering",
    reviewer: "Gemini 4 Carbon adversarial browser & security review",
    reviewerType: "AI editorial review",
    sourceCheckedAt: "2026-12-06",
  },
  markdownBody: AGENT_BROWSERS_MARKDOWN_BODY,
  renderBody: () => (
    <>
      <p>
        Pointing one coding agent at a public documentation page works with almost any browser tool. Running three concurrent coding agents across Claude Code, Codex, and Antigravity on one MacBook breaks desktop Chrome within minutes.
      </p>
      <p>
        Picture a Tuesday afternoon shipping a web feature. Agent 1 is verifying a staging deploy gated by single sign-on (SSO) and a six-digit two-factor code. Agent 2 is testing a pull request on <code>localhost:3000</code>, where a failing API route returns <code>HTTP 502</code> without rendering an error banner on screen. Agent 3 hits a five-hour Claude quota limit mid-checklist, so <code>vapor</code> moves the task onto a Codex login while you review pull requests in your own browser.
      </p>
      <p>
        Every familiar browser setup fails at least one of those three agents. Attaching to your everyday Chrome exposes Gmail, banking tabs, password vaults, and production consoles to prompt injection. Cloning a separate <code>--user-data-dir</code> folder blocks the second agent behind Chromium&apos;s single-process folder lock. Cloud browsers cannot reach <code>localhost:3000</code> without reverse tunnels, and raw Model Context Protocol (MCP) page dumps burn 50,000 tokens on a single dashboard.
      </p>
      <p>
        <code>vapor-browser</code> (<code>7.3 MB</code> on macOS) takes a different path. Sign in once inside a named WebKit profile such as <code>work</code> or <code>staging</code>, and every terminal agent shares that session in parallel tabs. When a page needs 2FA or a CAPTCHA, the agent opens a native window with a one-line prompt, waits for <code>⌘↩</code>, and skips personal Chrome.
      </p>

      <TakeawayCard
        title="What multi-agent browsing needs on a developer Mac, and why six existing categories miss at least one piece."
        items={[
          <>
            Share one sign-in across Claude Code, Codex, and Antigravity without exposing personal Chrome cookies or hitting Chromium&apos;s single-process folder lock.
          </>,
          <>
            Keep per-step page snapshots under 800 tokens, and block clicks when a page navigates or updates underneath the agent.
          </>,
          <>
            Reach <code>localhost:3000</code> directly on your Mac and surface a native 120 Hz window when a site asks for 2FA or a CAPTCHA.
          </>,
        ]}
      />

      <SectionHeading id="the-multi-agent-browser-dilemma">
        What breaks under three concurrent coding agents
      </SectionHeading>
      <ProseWithNote
        note={
          <MarginNote id="mn-cdp" term="CDP (Chrome DevTools Protocol)" number={1}>
            Chrome&apos;s JSON-RPC debugging socket for inspecting tabs, evaluating JavaScript, and synthesizing input. Playwright and Puppeteer drive browsers over CDP, and anti-bot scripts inspect CDP side effects such as <code>Runtime.enable</code> to flag automated traffic.
          </MarginNote>
        }
      >
        <p>
          Most agent browser setups begin with Google Chrome because Chrome dominates desktop market share and ships the{" "}
          <MarginTerm noteId="mn-cdp" number={1}>
            Chrome DevTools Protocol (CDP)
          </MarginTerm>
          . Under concurrent coding agents, Chrome&apos;s process and profile design creates a three-way catch-22. Moving the browser to a headless container introduces a fourth failure mode.
        </p>
      </ProseWithNote>
      <p>
        First, Chrome blocks port-based debugging against your default profile. Starting in Chrome 136, Google{" "}
        <a href="https://developer.chrome.com/blog/remote-debugging-port">
          disabled <code>--remote-debugging-port</code> and <code>--remote-debugging-pipe</code>
        </a>{" "}
        whenever the target points to the default <code>user-data-dir</code>. Chrome security engineers made this change because commodity infostealer malware was launching default profiles headlessly over loopback CDP to dump cookies and saved credentials.
      </p>
      <p>
        Second, attaching to your personal browser collapses your trust boundary. Pairing{" "}
        <a href="https://github.com/ChromeDevTools/chrome-devtools-mcp">
          <code>chrome-devtools-mcp</code>
        </a>{" "}
        <code>--autoConnect</code> with Chrome 144&apos;s <code>chrome://inspect/#remote-debugging</code> approval prompt, or installing a vendor extension, grants full browser reach. Your everyday Chrome holds active cookies for Gmail, Slack, banking tabs, password vaults, and production cloud root consoles. Chrome DevTools MCP&apos;s documentation states directly that an attached client can inspect and operate every tab in that browser. If an agent reads a GitHub issue or staging log carrying an indirect prompt injection, that untrusted prompt inherits your personal and production sessions.
      </p>
      <ProseWithNote
        note={
          <MarginNote id="mn-singleton-lock" term="Chromium SingletonLock" number={2}>
            A lock file Chromium creates inside each <code>--user-data-dir</code> folder so two browser processes cannot corrupt shared SQLite cookie and history tables. While Claude Code holds <code>SingletonLock</code>, a concurrent Codex browser cannot open that profile folder.
          </MarginNote>
        }
      >
        <p>
          Third, cloning a separate <code>--user-data-dir</code> folder isolates personal cookies at the price of Chromium&apos;s single-process lock (
          <MarginTerm noteId="mn-singleton-lock" number={2}>
            <code>SingletonLock</code>
          </MarginTerm>
          ). One Chromium process owns one profile directory at a time. When Claude Code holds that profile open and a concurrent Codex agent launches against the same folder, Chromium refuses or opens a blank profile.
        </p>
      </ProseWithNote>
      <p>
        Developers respond by maintaining separate profile directories per coding tool and repeating SSO and 2FA logins across each folder. The moment <code>vapor</code> swaps a rate-limited Claude session onto a fresh Codex login, the replacement agent lands in an unauthenticated folder and stalls at the login screen.
      </p>
      <ProseWithNote
        note={
          <MarginNote id="mn-asn" term="Datacenter ASNs & bot walls" number={3}>
            An Autonomous System Number identifies which network operator owns an IP block, such as AWS, GCP, or a home ISP. Cloudflare and enterprise Okta policies challenge datacenter ASNs far more strictly than office or residential IPs.
          </MarginNote>
        }
      >
        <p>
          Fourth, retreating to ephemeral headless Playwright sessions or cloud browsers trades local profile locks for context exhaustion and network blocks. Unpruned accessibility dumps inject 3,800 to 100,000+ tokens per page into context, evicting repository diffs after a few clicks. Headless Chromium flags and{" "}
          <MarginTerm noteId="mn-asn" number={3}>
            datacenter autonomous system numbers (ASNs)
          </MarginTerm>{" "}
          trigger Cloudflare and SSO bot walls before login. Remote cloud VMs also cannot reach <code>localhost:3000</code> without reverse tunnels.
        </p>
      </ProseWithNote>

      <SectionHeading id="six-agent-browser-architectures">
        Six agent browser architectures in 2026
      </SectionHeading>
      <p>
        By late 2026, tools for giving AI agents a web browser have settled into six architectural categories. Each category optimizes for a specific workload, and several excel at serverless scraping or V8 profiling. Evaluated against multi-agent software engineering on a developer Mac, each makes distinct trade-offs across two axes: <strong>session residency</strong> versus <strong>control-plane state safety</strong>.
      </p>

      <AgentBrowserMarketMapFigure />

      <h3 id="cat-1-cli-cdp-wrappers">
        1. CLI and CDP reference wrappers (vercel-labs/agent-browser)
      </h3>
      <p>
        Vercel Labs&apos;{" "}
        <a href="https://github.com/vercel-labs/agent-browser">
          <code>agent-browser</code>
        </a>{" "}
        proved an important point about coding agents: terminal agents with Bash do not need forty MCP tool schemas to click a link. Its CLI walks interactive DOM nodes and prints short <code>@e1</code>, <code>@e2</code> references, cutting per-step context to 300 to 950 tokens with zero schema tax. Because it wraps Playwright and <code>chrome-for-testing</code>, it also runs natively on Linux workstations.
      </p>
      <ProseWithNote
        note={
          <MarginNote id="mn-cas-epoch" term="--epoch Compare-And-Swap" number={4}>
            Compare-And-Swap (CAS) attaches a version counter (<code>--epoch 1</code>) to every snapshot. If a navigation, reload, or parallel agent bumps the epoch before <code>click @e4</code> arrives, the browser rejects the stale click instead of hitting the wrong button.
          </MarginNote>
        }
      >
        <p>
          Its architectural seams appear under concurrency, shared tabs, and authenticated portals, starting with the absence of an{" "}
          <MarginTerm noteId="mn-cas-epoch" number={4}>
            <code>--epoch</code> Compare-And-Swap
          </MarginTerm>{" "}
          check on element references:
        </p>
      </ProseWithNote>
      <ul>
        <li>
          <strong>Unfenced <code>@eN</code> snapshots:</strong> An <code>@eN</code> reference in <code>agent-browser</code> carries no monotonic snapshot counter. If an async navigation, reload, or second agent snapshot updates the ref map before <code>click @e4</code> runs, the daemon dispatches against stale indices without failing closed.
        </li>
        <li>
          <strong>450 to 730 MB Chromium footprint and socket leaks:</strong> Installing <code>agent-browser</code> downloads <code>chrome-for-testing</code> (~450 to 730 MB with browser caches) alongside a Node socket daemon. When parallel agents time out or receive <code>SIGINT</code>, orphaned Chromium processes and stale <code>.sock</code>, <code>.config</code>, and <code>.target</code> files accumulate on disk. Agents that omit session flags also collide inside the shared default session.
        </li>
        <li>
          <strong>CDP bot signals and missing handoff UI:</strong> Driving <code>chrome-for-testing</code> over Playwright and CDP exposes <code>Runtime.enable</code> and automation signals that trip Cloudflare Turnstile and enterprise SSO gates. When a gate appears, <code>agent-browser</code> has no native macOS window that displays instructions, waits while you enter a time-based one-time password (TOTP) code, and returns control.
        </li>
      </ul>

      <h3 id="cat-2-nested-llm-loops">
        2. Nested LLM-in-the-loop frameworks (browser-use and Stagehand)
      </h3>
      <p>
        Libraries such as{" "}
        <a href="https://github.com/browser-use/browser-use">
          <code>browser-use</code>
        </a>{" "}
        (Python) and <code>Stagehand</code> (TypeScript) wrap Playwright inside an inner language-model loop. Callers invoke high-level methods such as <code>agent.run(&quot;export November invoices&quot;)</code> or <code>stagehand.act(&quot;click deploy&quot;)</code>. Inside each call, an inner planner model reads DOM slices or screenshots to select elements and retry failed selectors.
      </p>
      <p>
        Inside a standalone Python cron script where no outer coding agent exists, an inner LLM loop is practical. Called from Claude Code, Codex, or Antigravity, it puts two models in conflict:
      </p>
      <ul>
        <li>
          <strong>Context split and double token burn:</strong> The outer coding agent holds your git diff, TypeScript types, API routes, and test assertions. The inner browser model lacks that repository context and sees only a cropped DOM slice. Every action pays an extra inner-LLM round-trip burning 5,000 to 25,000+ tokens and adding 1.5 to 5 seconds of latency.
        </li>
        <li>
          <strong>Opaque error summarization:</strong> When a form submission fails because staging returned <code>HTTP 422</code> with a JSON validation error, coding agents need the status code and <code>console.error</code> trace. Nested frameworks summarize page state in prose, hiding network telemetry behind a second model while pulling in 500+ MB of Python, Node, and Chromium packages.
        </li>
      </ul>

      <h3 id="cat-3-cloud-browser-fleets">
        3. Cloud browser infrastructure (Browserbase, Steel.dev, Hyperbrowser, and Anchor Browser)
      </h3>
      <p>
        Managed cloud browser platforms host containerized Chromium fleets behind WebSocket CDP endpoints and SDKs. When a production backend needs 250 isolated headless browsers at 3:00 AM to scrape public catalogs in parallel, cloud fleets remove container scheduling and host memory spikes.
      </p>
      <p>
        For interactive local software development, remote datacenter residency works against every step of the loop:
      </p>
      <ul>
        <li>
          <strong>Cold-start and WAN latency taxes:</strong>{" "}
          <a href="https://browserarena.ai/">Published session benchmarks</a>{" "}
          measure cold starts at 2.5 seconds on Anchor Browser, 2.7 seconds on Hyperbrowser, and 3.6 seconds on Steel.dev before first navigation. Every subsequent CDP command pays wide-area network round-trip time.
        </li>
        <li>
          <strong>Datacenter ASN bot walls and metered think time:</strong> Cloud VMs egress from datacenter IP blocks that Cloudflare, Akamai, and Okta challenge by default. Passing those checks requires residential proxies billed around $8 to $10 per gigabyte atop session plans ($30 to $250+ per month, or ~$0.10 per browser-hour). Hourly session meters continue ticking during the 10 to 30 seconds a coding LLM spends editing files between clicks.
        </li>
        <li>
          <strong>No direct <code>localhost</code> and third-party cookie storage:</strong> A container in <code>us-east-1</code> cannot reach <code>http://localhost:3000</code> without running reverse tunnels such as ngrok or Cloudflare Tunnel. Authenticated staging portals require either uploading session cookies into third-party cloud storage or typing 2FA codes through a compressed WebRTC iframe.
        </li>
      </ul>

      <h3 id="cat-4-mcp-protocol-drivers">
        4. MCP and raw protocol drivers (Playwright MCP and Chrome DevTools MCP)
      </h3>
      <p>
        Microsoft&apos;s{" "}
        <a href="https://github.com/microsoft/playwright-mcp">
          <code>@playwright/mcp</code>
        </a>{" "}
        and Google&apos;s{" "}
        <a href="https://github.com/ChromeDevTools/chrome-devtools-mcp">
          <code>chrome-devtools-mcp</code>
        </a>{" "}
        expose browser protocols directly over MCP. For V8 CPU flamecharts, heap allocation timelines, Chrome extension service-worker debugging, or cross-browser Playwright test suites, these two servers are purpose-built tools.
      </p>
      <ProseWithNote
        note={
          <MarginNote id="mn-mcp-aria" term="MCP schema tax & ARIA trees" number={5}>
            Registering 40 MCP browser tools injects 3,000 to 8,000 tokens of JSON Schema into turn 1 before any tab opens. Raw ARIA accessibility trees serialize every screen-reader node on the page, often exceeding 50,000 tokens on dense cloud consoles.
          </MarginNote>
        }
      >
        <p>
          Used as a daily browser for terminal coding agents, raw MCP drivers hit two walls around{" "}
          <MarginTerm noteId="mn-mcp-aria" number={5}>
            MCP tool-schema overhead and unpruned ARIA trees
          </MarginTerm>
          :
        </p>
      </ProseWithNote>
      <ul>
        <li>
          <strong>Turn-1 schema overhead and ARIA context blowups:</strong> Exporting 20 to 60 MCP tools spends 3,000 to 8,000+ tokens on turn 1, even when a task never opens a browser. After navigation, <code>playwright-mcp</code> emits unpruned ARIA trees spanning 3,800 tokens on small pages and 50,000 to 100,000+ tokens on dense consoles (<code>microsoft/playwright-mcp</code> issue #889). Three snapshots on a cloud console can fill half a 200K context window and force lossy history compaction.
        </li>
        <li>
          <strong>The Chrome profile lock catch-22:</strong> Both servers inherit Chromium&apos;s profile rules. Pairing <code>chrome-devtools-mcp</code> <code>--autoConnect</code> with Chrome 144&apos;s <code>chrome://inspect/#remote-debugging</code> prompt exposes personal cookies and password vaults. Pointing <code>playwright-mcp</code> at a separate <code>--user-data-dir</code> locks that directory to one browser process, blocking concurrent agents from sharing the sign-in.
        </li>
      </ul>

      <h3 id="cat-5-pixel-cua-extensions">
        5. Computer-use VLMs and vendor browser extensions (Operator, Skyvern, and Claude in Chrome)
      </h3>
      <ProseWithNote
        note={
          <MarginNote id="mn-vlm-som" term="CUA & Set-of-Mark overlays" number={6}>
            Computer-Using Agents (CUA) inspect screenshots and click predicted <code>(x, y)</code> pixel coordinates, which works even on <code>&lt;canvas&gt;</code> or WebGL apps. Set-of-Mark (SoM) hybrids draw numbered bounding boxes onto screenshots so a vision model picks a box label instead of raw coordinates.
          </MarginNote>
        }
      >
        <p>
          A fifth group couples vision-language models (VLMs) or vendor-specific browser extensions to page interaction via{" "}
          <MarginTerm noteId="mn-vlm-som" number={6}>
            computer-use pixel loops and Set-of-Mark overlays
          </MarginTerm>
          . OpenAI&apos;s <code>Operator</code> and desktop computer-use agents (CUA) operate on raw viewport pixels. <code>Skyvern</code> pairs Playwright DOM extraction with Set-of-Mark visual overlays, while <code>Claude in Chrome</code> runs inside Anthropic&apos;s Chrome extension.
        </p>
      </ProseWithNote>
      <p>
        Pixel CUA loops shine on legacy apps drawn inside a single <code>&lt;canvas&gt;</code> or native OS dialogs outside the browser. Across everyday web engineering, each variant introduces distinct bottlenecks:
      </p>
      <ul>
        <li>
          <strong>3 to 15 second VLM round-trips and pixel drift:</strong> Screenshot encoding and VLM inference add 3 to 15 seconds per step across both pixel CUA and Set-of-Mark pipelines. On pure pixel CUA (<code>Operator</code> and desktop CUA), sticky headers, scroll offsets, or Retina <code>devicePixelRatio</code> mismatches shift targets beneath <code>(x, y)</code> coordinates.
        </li>
        <li>
          <strong>Telemetry gaps in pixel-only loops:</strong> While <code>Skyvern</code> and Chrome extensions can inspect Playwright or browser state, pure pixel CUA loops see only rendered frames. A spinning button looks identical in pixels whether caused by a slow query, a CORS error, or an <code>HTTP 502</code> response.
        </li>
        <li>
          <strong>Extension cookie exposure and vendor lock-in:</strong> <code>Claude in Chrome</code> runs inside your personal Chrome profile and requires a Claude subscription. When <code>vapor</code> switches a rate-limited session from Claude Code to Codex, Codex cannot drive <code>Claude in Chrome</code>, and personal tabs share the extension&apos;s trust boundary.
        </li>
      </ul>

      <h3 id="cat-6-stateless-light-engines">
        6. Stateless DOM engines (Lightpanda)
      </h3>
      <p>
        <a href="https://github.com/lightpanda-io/browser">
          <code>Lightpanda</code>
        </a>{" "}
        implements a headless browser engine in Zig, pairing V8 and <code>libcurl</code> with a custom DOM tree while omitting the layout, compositor, and GPU paint pipeline. Using 30 to 50 MB of RAM with sub-100-millisecond startup, it excels at high-volume stateless HTML extraction on Linux servers.
      </p>
      <p>
        Omitting the pixel pipeline creates two hard limits for interactive web engineering:
      </p>
      <ul>
        <li>
          <strong>No GPU paint pipeline and partial Web API coverage:</strong> Lightpanda provides partial DOM and Web API coverage without CSS layout geometry, <code>&lt;canvas&gt;</code>, or WebGL. Visual verification screenshots do not exist, and layout-dependent client SPAs hit compatibility gaps.
        </li>
        <li>
          <strong>Impossible human handoff:</strong> Without a window server or pixel renderer, <code>Lightpanda</code> cannot open a window for SSO, passkeys, TOTP 2FA, or CAPTCHAs.
        </li>
      </ul>

      <SectionHeading id="benchmarking-a-staging-verification-loop">
        Modeling a ten-step staging verification budget
      </SectionHeading>
      <p>
        Architectural differences sharpen when modeled across a multi-step debugging task instead of a single page load. Consider an analytical ten-step staging budget on loopback or staging: complete one SSO and 2FA sign-in, navigate three routes, fill three inputs, and click four buttons. Step 7 inserts a 48-pixel async banner before the click, and step 8 interleaves a second snapshot. Step 9 logs an <code>HTTP 502</code> on <code>POST /api/deploy</code>, and step 10 swaps the session from Claude Code to Codex.
      </p>

      <StagingVerificationBenchmarkFigure />

      <p>
        Context tokens sum documented turn-1 schemas plus ten observations. Tool-call wall time measures round-trip time from tool call to returned result, excluding network page loads and outer-model thinking. An ARIA MCP server spending 8,000 tokens per snapshot plus 5,000 schema tokens burns 85,000 tokens on browser state, crowding out repository diffs. Nested <code>Stagehand</code> or <code>browser-use</code> loops pay ten inner-LLM round-trips, while pixel drivers misclick under the 48-pixel banner shift and un-fenced ref drivers misclick after an interleaved snapshot.
      </p>

      <SectionHeading id="inside-vapor-browser">
        Five compounding decisions inside vapor-browser
      </SectionHeading>
      <p>
        We built <code>vapor-browser</code> (shipped at <code>v0.6.0</code>, commit <code>bd023ed</code>) for the upper-right cell of Figure 1. It runs as a persistent local macOS daemon shared across concurrent coding agents from any vendor, paired with an isolated desktop window for direct browsing. Five systems decisions compound inside its <code>7.3 MB</code> <code>.app</code> bundle (<code>2.7 MB</code> notarized <code>.zip</code>).
      </p>

      <h3 id="decision-1-uuidv5-profiles">
        1. Deterministic UUIDv5 WebKit profiles and an isolated desktop window
      </h3>
      <p>
        Instead of shipping a 450 to 730 MB Chromium build, <code>VaporBrowser.app</code> links macOS&apos;s system <code>WebKit.framework</code>. The signed <code>7.3 MB</code> bundle contains the <code>2.8 MB</code> <code>vapor-browser</code> Swift 6 executable, the <code>1.1 MB</code> <code>vapor-engram-worker</code> binary, and <code>Sparkle.framework</code>. Idle auto-updates run behind <code>UpdateInstallGate</code> so active agent tabs are never interrupted mid-run.
      </p>
      <ProseWithNote
        note={
          <MarginNote id="mn-uuidv5-webkit" term="UUIDv5 & WKWebsiteDataStore" number={7}>
            UUIDv5 hashes a human name such as <code>&quot;work&quot;</code> under a fixed namespace into the same 128-bit identifier every time. Passing that UUID to macOS <code>WKWebsiteDataStore</code> opens an isolated cookie and storage container that multiple WebKit tabs share safely in memory.
          </MarginNote>
        }
      >
        <p>
          To eliminate Chromium&apos;s <code>--user-data-dir</code> lock without touching Safari or Chrome data,{" "}
          <a href="https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserCore/StoreId.swift">
            <code>StoreId.swift</code>
          </a>{" "}
          maps profile names (<code>work</code>, <code>staging</code>, <code>claude:team-a</code>) to isolated containers via{" "}
          <MarginTerm noteId="mn-uuidv5-webkit" number={7}>
            UUIDv5 and <code>WKWebsiteDataStore</code>
          </MarginTerm>
          . It rejects path traversal, separators, and reserved prefixes, then hashes each name under fixed namespace <code>7B6E3A40-9C2D-4F18-B5A1-3E8D7C6B5A49</code>. That store lives inside the LaunchAgent daemon (<code>town.vapor.browser</code> on <code>127.0.0.1:7846</code>), alongside <code>nonPersistent()</code> stores for <code>--ephemeral</code> tabs.
        </p>
      </ProseWithNote>
      <p>
        Because one local Swift daemon hosts the <code>WKWebsiteDataStore</code> objects in memory, concurrent agents in Claude Code, Codex, and Antigravity can call <code>vapor-browser open ... --profile work</code> simultaneously. Each agent receives its own <code>tabId</code> sharing live cookies, <code>localStorage</code>, and IndexedDB in the <code>work</code> store without SQLite lock errors. When <code>vapor</code> moves a rate-limited session from Claude to Codex, <code>work</code> stays signed in because the profile belongs to <code>town.vapor.browser</code> instead of a vendor extension. Personal Chrome and Safari cookies, saved passwords, and extensions do not exist in the process.
      </p>
      <p>
        In <code>v0.6.0</code>, launching <code>VaporBrowser.app</code> from <code>~/Applications</code> or routing <code>http://</code> and <code>https://</code> links via LaunchServices opens{" "}
        <a href="https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserUI/DesktopBrowserWindow.swift">
          <code>DesktopBrowserWindowController</code>
        </a>
        . This 1060x720 desktop window provides native keyboard navigation backed by its own dedicated <code>WKWebsiteDataStore</code>, isolated from every agent profile.
      </p>

      <h3 id="decision-2-epoch-cas">
        2. Live data-vapor-ref DOM attributes and TLA+-verified --epoch Compare-And-Swap
      </h3>
      <p>
        The local daemon speaks two transports. <code>POST /rpc</code> serves the CLI, while <code>POST /mcp</code> (and <code>vapor-browser mcp</code> stdio) exposes 18 tools for Cursor, Windsurf, and Zed. For terminal coding agents, <code>vapor-browser setup-agents</code> installs a 68-line <code>SKILL.md</code> that drives the CLI directly at <strong>0 upfront MCP schema tokens</strong>.
      </p>
      <p>
        When an agent runs <code>vapor-browser snapshot tab_1</code>,{" "}
        <a href="https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserCore/Snapshot.swift">
          <code>Snapshot.swift</code>
        </a>{" "}
        extracts visible interactive elements (<code>a</code>, <code>button</code>, <code>input</code>, <code>textarea</code>, <code>select</code>, ARIA controls, and <code>contenteditable</code>) and tags <code>@e1</code> through <code>@e150</code>. It masks password values as <code>••••••</code>, caps accessible names at 160 characters, and appends a 1,000-character text preview plus a one-line diagnostic count. Typical snapshots use <strong>200 to 800 tokens</strong>.
      </p>

      <CodeBlock
        code={EPOCH_CLI_LOOP_SNIPPET}
        lang="bash"
        title="Epoch-guarded CLI loop"
      />

      <p>
        <code>vapor-browser</code> prevents stale or shifted clicks with two complementary guards instead of a DOM mutation observer:
      </p>
      <ol>
        <li>
          <strong>In-place layout shifts:</strong> <code>Snapshot.swift</code> stamps <code>data-vapor-ref=&quot;@e2&quot;</code> directly onto the live DOM node instead of recording <code>(x, y)</code> coordinates or re-indexing elements at click time. If an async 48-pixel banner pushes <code>Promote build #418</code> downward, <code>clickRefJS</code> resolves the exact node carrying <code>data-vapor-ref=&quot;@e2&quot;</code>. If React unmounts that node, <code>clickRefJS</code> fails closed with <code>&quot;Element not found for ref @e2&quot;</code>.
        </li>
        <li>
          <strong>Interleaved navigations and concurrent snapshots:</strong> Inside{" "}
          <a href="https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserCore/SessionState.swift">
            <code>BrowserSessionLedger</code>
          </a>
          , <code>open</code> starts at <code>epoch: 0</code>, and every explicit <code>navigate</code>, <code>back</code>, <code>reload</code>, <code>snapshot</code>, or <code>invalidateWorkflowRefs</code> RPC increments <code>epoch</code> and updates <code>knownRefs</code>. Every <code>click</code> and <code>type</code> requires <code>--epoch &lt;N&gt;</code>; if another navigation or concurrent agent snapshot advanced <code>epoch</code>, <code>validateAction</code> throws <code>SessionError.staleEpoch</code> before touching WebKit.
        </li>
      </ol>

      <CodeBlock
        code={BROWSER_SESSION_TLA_SNIPPET}
        lang="text"
        title="specs/BrowserSession.tla (ActOnRef and NoStaleRefAction)"
      />

      <ProseWithNote
        note={
          <MarginNote id="mn-tlaplus-tlc" term="TLA+ & the TLC model checker" number={8}>
            TLA+ specifies state machines mathematically: <code>/\</code> means AND, and <code>x&apos;</code> denotes a variable&apos;s value in the next step. The TLC model checker explores every reachable sequence of opens, navigations, snapshots, clicks, and closes to verify that no path violates safety.
          </MarginNote>
        }
      >
        <p>
          We modeled <code>BrowserSessionLedger</code> in{" "}
          <a href="https://github.com/vaportown/vapor-browser/blob/bd023ed/specs/BrowserSession.tla">
            <code>specs/BrowserSession.tla</code>
          </a>{" "}
          and verified its state invariants (<code>ProfileIsolation</code>, <code>NoStaleRefAction</code>, <code>ClosedTabHasNoRefs</code>) and temporal properties (<code>ProfileIsolationStep</code>, <code>MonotonicEpoch</code>, <code>ClosedTabImmutable</code>) with{" "}
          <MarginTerm noteId="mn-tlaplus-tlc" number={8}>
            TLA+ and TLC
          </MarginTerm>
          . Those rules guarantee that tabs never switch profiles, epochs never count backward, stale clicks never fire, and closed tabs reject actions. In Swift,{" "}
          <a href="https://github.com/vaportown/vapor-browser/blob/bd023ed/Tests/VaporBrowserCoreTests/SimulationTests.swift">
            <code>SimulationTests.swift</code>
          </a>{" "}
          replays 100 deterministic random seeds (<code>SplitMix64</code>) across 150 steps each and validates JSONL traces via <code>specs/validate_trace.py</code>.
        </p>
      </ProseWithNote>

      <h3 id="decision-3-webkit-and-handoff">
        3. Uninstrumented WKWebView and 120 Hz native human handoff
      </h3>
      <p>
        Because <code>vapor-browser</code> drives <code>WKWebView</code> through Swift AppKit and WebKit APIs instead of CDP, <code>navigator.webdriver</code> stays <code>false</code> and zero <code>Runtime.enable</code> or <code>cdc_</code> globals appear in page context. Connections use macOS <code>Network.framework</code> and <code>CFNetwork</code> TLS and HTTP/2-HTTP/3 stacks from your residential IP.
      </p>
      <p>
        During automation, the daemon runs with activation policy <code>.accessory</code> offscreen, staying out of <code>⌘Tab</code> and never stealing focus. <code>vapor-browser</code> never types passwords or payment details and never solves or bypasses CAPTCHAs. When a site requires SSO, 2FA, or a CAPTCHA, the agent calls <code>login</code> or <code>show --wait --message &quot;...&quot;</code> so you complete that step directly in the window.
      </p>

      <CodeBlock
        code={HANDOFF_AND_WORKFLOW_SNIPPET}
        lang="bash"
        title="Native human handoff and demonstrated workflows"
      />

      <p>
        <a href="https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserUI/HandoffFooter.swift">
          <code>HandoffFooter.swift</code>
        </a>{" "}
        renders a layer-backed 120 Hz <code>CALayer</code> bar (<code>#1e1f22</code> charcoal with an <code>#e85d2a</code> status dot) beneath the <code>WKWebView</code>. It displays <code>profile · host</code>, the agent&apos;s instruction, and <strong>Return to agent</strong> (<code>⌘↩</code>) plus <strong>Cancel</strong> (<code>Esc</code>). Pressing <code>⌘↩</code> returns <code>&#123; &quot;status&quot;: &quot;done&quot; &#125;</code> to the waiting CLI and leaves the signed-in tab open. Computed properties <code>TabHandle.isHumanHeld</code> (<code>WebKitEngine.swift</code>) and <code>TabActivitySnapshot.isProtected</code> (
        <a href="https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserCore/Lifecycle.swift">
          <code>Lifecycle.swift</code>
        </a>
        ) guard visible, minimized, and handoff windows. Protected tabs never get closed by the 16-tab least-recently-used (LRU) cap, 30-minute idle reaper, or <code>DispatchSourceMemoryPressure</code> eviction.
      </p>

      <h3 id="decision-4-escape-hatches-and-workflows">
        4. Annotated vision fallback, passive ring-buffer logs, and QuickJS workflows
      </h3>
      <p>
        Compact DOM snapshots cover roughly 95% of web engineering actions. Two targeted mechanisms handle custom rendering and silent backend errors before workflows enter the picture:
      </p>
      <ul>
        <li>
          <strong>Two-frame annotated vision fallback:</strong> For <code>&lt;canvas&gt;</code> views or custom widgets, <code>screenshot tab_1 --annotate</code> injects <code>#__vapor_annotate_overlay__</code> for two <code>requestAnimationFrame</code> ticks. WebKit composites <code>#e85d2a</code> <code>@eN</code> badges onto the PNG, removes the overlay, and pairs with <code>click tab_1 --xy &lt;x&gt; &lt;y&gt;</code>.
        </li>
        <li>
          <strong>Passive 100-entry diagnostic ring buffer:</strong> At document start,{" "}
          <a href="https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserCore/Diagnostics.swift">
            <code>Diagnostics.swift</code>
          </a>{" "}
          captures <code>console.error</code>, <code>console.warn</code>, uncaught exceptions, unhandled rejections, and <code>fetch</code>/<code>XHR</code> statuses <code>&gt;= 400</code> into a 100-entry <code>TabDiagnosticBuffer</code> ring buffer. Synchronous <code>alert</code>, <code>confirm</code>, and <code>prompt</code> modals are logged and auto-dismissed so tabs cannot hang an agent. Snapshots append a one-line count so agents know when to run <code>vapor-browser logs tab_1</code>.
        </li>
      </ul>
      <ProseWithNote
        note={
          <MarginNote id="mn-quickjs" term="Sandboxed QuickJS worker" number={9}>
            QuickJS is a compact C JavaScript engine created by Fabrice Bellard. Vapor Browser runs it in a helper process with zero filesystem or network APIs so saved workflow scripts format JSON inputs without touching cookies.
          </MarginNote>
        }
      >
        <p>
          In <code>v0.5.0</code>, <code>vapor-browser teach</code> records up to 32 clicks and edits on controls with stable <code>id</code> or <code>data-testid</code> attributes, omitting field values. Input transforms run in a{" "}
          <MarginTerm noteId="mn-quickjs" number={9}>
            sandboxed QuickJS worker
          </MarginTerm>{" "}
          (<code>vapor-engram-worker</code>) enforcing <code>64 KiB</code> source, <code>256 KiB</code> JSON, <code>16 MiB</code> heap, <code>512 KiB</code> stack, and <code>200 ms</code> deadline limits.
        </p>
      </ProseWithNote>
      <p>
        During <code>vapor-browser run</code>, text edits prompt a native <strong>Approve once</strong> sheet. Click steps highlight the target control so you click it yourself and choose <strong>Return to agent</strong>, governed by{" "}
        <a href="https://github.com/vaportown/vapor-browser/blob/bd023ed/specs/EngramExecution.tla">
          <code>specs/EngramExecution.tla</code>
        </a>
        .
      </p>

      <h3 id="decision-5-loopback-admission">
        5. Loopback origin checks and navigation guards
      </h3>
      <ProseWithNote
        note={
          <MarginNote id="mn-dns-rebinding" term="Cross-site localhost & DNS rebinding" number={10}>
            An open Chrome tab can silently <code>POST</code> to localhost, or an attacker domain (<code>evil.example</code>) can expire its DNS record and re-point to <code>127.0.0.1</code>. Rejecting browser <code>Origin</code> headers and non-loopback <code>Host</code> headers at the socket blocks both attacks.
          </MarginNote>
        }
      >
        <p>
          Because the local daemon holds your signed-in work profiles, any website open in Safari or Chrome could try to hijack those sessions over localhost. To stop untrusted tabs from driving your profiles, the daemon blocks two browser-to-localhost attacks: cross-site <code>POST</code> requests and{" "}
          <MarginTerm noteId="mn-dns-rebinding" number={10}>
            DNS rebinding
          </MarginTerm>
          .
        </p>
      </ProseWithNote>

      <CodeBlock
        code={REQUEST_ADMISSION_SNIPPET}
        lang="swift"
        title="Sources/VaporBrowserCore/RequestAdmission.swift (vapor-browser@bd023ed)"
      />

      <p>
        <a href="https://github.com/vaportown/vapor-browser/blob/bd023ed/Sources/VaporBrowserCore/RequestAdmission.swift">
          <code>RequestAdmission.swift</code>
        </a>{" "}
        checks headers <strong>before reading any HTTP body</strong>. It rejects unapproved <code>Origin</code> headers, <code>Sec-Fetch-Site: cross-site</code> or <code>same-site</code> requests, browser <code>OPTIONS</code> preflights, and non-loopback <code>Host</code> headers (blocking tricks like <code>127.0.0.1:7846.evil.example</code>). Binding off loopback requires <code>--auth-token-file</code> (<code>chmod 600</code>) verified in constant time, and <code>WebNavigationPolicy</code> blocks page-initiated <code>file:</code>, <code>data:</code>, and <code>javascript:</code> navigations. CI speed ratchets enforce <code>swift_test_ms &lt;= 6,000 ms</code> and <code>native_ui_test_ms &lt;= 10,000 ms</code>.
      </p>

      <SectionHeading id="where-vapor-browser-stops">
        Where vapor-browser stops and other tools win
      </SectionHeading>
      <p>
        Choosing <code>WKWebView</code> and AppKit delivers a <code>7.3 MB</code> app bundle, concurrent UUIDv5 profile sharing, and 120 Hz native handoff, while defining exact boundaries where other tools win. Figure 3 compares all seven options side by side, including the workloads where alternatives outperform <code>vapor-browser</code>.
      </p>

      <AgentBrowserComparisonMatrixFigure />

      <p>
        Four operational boundaries apply on macOS:
      </p>
      <ol>
        <li>
          <strong>Apple silicon macOS 14+ WebKit only:</strong> <code>vapor-browser</code> links macOS <code>WebKit.framework</code>. Linux cloud agents connect to your Mac&apos;s profiles over <code>rex forward</code>, SSH port forwarding (<code>ssh -L</code>), or Tailscale with <code>--auth-token-file</code>. Without a Mac in the loop, use Playwright or <code>agent-browser</code> on Linux.
        </li>
        <li>
          <strong>No Chrome extensions or Blink DevTools traces:</strong> WebKit is Safari&apos;s engine, not Blink. For Manifest V3 extensions, Blink-only CSS regressions, or V8 CPU flamecharts, use <code>chrome-devtools-mcp</code> or Playwright.
        </li>
        <li>
          <strong>Google OAuth embedded web-view blocks (<code>disallowed_useragent</code>):</strong> Google blocks embedded web-view sign-in on several OAuth clients. Magic links, GitHub OAuth, and SAML/OIDC providers that permit WebKit sign in normally; restricted Google OAuth flows require a desktop browser.
        </li>
      </ol>
      <ProseWithNote
        note={
          <MarginNote id="mn-webauthn" term="Hardware WebAuthn in WebKit" number={11}>
            Physical USB or NFC security keys such as YubiKeys authenticate through the browser&apos;s WebAuthn API (<code>navigator.credentials.get</code>). Embedded macOS <code>WKWebView</code> instances reject hardware-key prompts with <code>NotAllowedError</code> when a site offers no six-digit TOTP fallback.
          </MarginNote>
        }
      >
        <p>
          Fourth, sites requiring{" "}
          <MarginTerm noteId="mn-webauthn" number={11}>
            hardware-key WebAuthn in WebKit
          </MarginTerm>{" "}
          without an OTP fallback trigger <code>NotAllowedError</code> on <code>navigator.credentials.get()</code>. Since <code>v0.4.5</code>, <code>vapor-browser</code> logs <code>webauthn_blocked</code> and shows an <strong>Open in Browser</strong> button in the handoff footer so agents stop retrying immediately.
        </p>
      </ProseWithNote>

      <p>
        Install the signed <code>VaporBrowser.app</code> bundle, register the LaunchAgent, and configure Claude Code, Codex, and Antigravity in three commands:
      </p>

      <CodeBlock
        code={INSTALL_AND_FORWARD_SNIPPET}
        lang="bash"
        title="Install vapor-browser v0.6.0 and connect agents"
      />
    </>
  ),
};
