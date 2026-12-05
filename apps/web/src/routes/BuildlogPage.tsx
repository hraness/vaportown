import { useEffect, useMemo, useState } from "react";
import type { BuildlogDataset } from "@vaportown/contracts";
import { createBuildlogEssayAnalysis, parseIsoTzOffsetMinutes, selectBuildlogEssayProvider } from "@vaportown/domain";
import type { BuildlogEssayProvider } from "@vaportown/domain";
import { VaporPlume } from "../components/VaporMark";
import { EssayTokenFlow, measuredTraffic, tokenNumber } from "../components/buildlog/EssayTokens";
import { EssayAtlas } from "../components/buildlog/EssayAtlas";
import { EssayCycle } from "../components/buildlog/EssayCycle";
import { EssayChronicle } from "../components/buildlog/EssayChronicle";
import { EssayPatterns, EssayRatchets } from "../components/buildlog/EssayMethod";
import { EssayVolume } from "../components/buildlog/EssayVolume";
import { EssayDistributions } from "../components/buildlog/EssayDistributions";
import { EssayPrompt, isBuildlogContinuation } from "../components/buildlog/EssayPrompt";
import { PROVIDERS, ProviderMark, clock, compact, duration, localDate, measured, number } from "../components/buildlog/essay";
import captureUrl from "../data/buildlog.generated.json?url";
import "../styles/buildlog.css";

const EMPTY_ATTRIBUTION = { deliveries: [], verifiedPullRequests: 0, ambiguousPullRequests: 0, unlinkedPullRequests: 0 };
let cachedCapture: BuildlogDataset | null = null;
let pendingCapture: Promise<BuildlogDataset> | null = null;

function loadCapture(retry = false): Promise<BuildlogDataset> {
  if (cachedCapture) return Promise.resolve(cachedCapture);
  if (!pendingCapture) {
    pendingCapture = fetch(captureUrl, { cache: retry ? "reload" : "force-cache" }).then(async response => {
      if (!response.ok) throw new Error("Capture unavailable");
      const value = await response.json() as BuildlogDataset;
      if (value?.schemaVersion !== 1 || !value.meta || !value.stats || !Array.isArray(value.repos) ||
          !Array.isArray(value.chapters) || (value.operator !== undefined && !Array.isArray(value.operator.events))) throw new Error("Capture unavailable");
      cachedCapture = value;
      return value;
    }).catch(error => { pendingCapture = null; throw error; });
  }
  return pendingCapture;
}

export function BuildlogPage() {
  const [capture, setCapture] = useState(cachedCapture);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    loadCapture().then(value => { if (active) setCapture(value); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  if (capture) return <BuildlogEssay dataset={capture} />;
  return <article className="panel t-paper be-essay"><div className="be-shell be-cover be-capture-state">
    <div className="be-kicker">VAPOR / A BUILD IN PUBLIC</div><h1>A day building <em>Vapor</em></h1>
    {failed ? <div role="alert"><p>The recorded capture could not be opened.</p><button type="button" onClick={() => {
      setFailed(false); loadCapture(true).then(setCapture).catch(() => setFailed(true));
    }}>Try the capture again</button><a href="/buildlog.md">Read the Markdown edition</a></div> : <p role="status">Opening the recorded capture…</p>}
  </div></article>;
}

function BuildlogEssay({ dataset: DATA }: { dataset: BuildlogDataset }) {
  const [activeProvider, setActiveProvider] = useState<BuildlogEssayProvider | null>(null);
  const [activeRepo, setActiveRepo] = useState<string | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);
  const [chronicleQuery, setChronicleQuery] = useState("");
  const [cycleChoice, setCycleChoice] = useState("");
  const [selectedPromptId, setSelectedPromptId] = useState<string | null>(null);
  const events = DATA.operator?.events ?? [];
  const analysis = useMemo(() => createBuildlogEssayAnalysis(DATA.operator?.events ?? [], DATA.operator?.attribution ?? EMPTY_ATTRIBUTION), [DATA]);
  const selection = useMemo(() => selectBuildlogEssayProvider(analysis, activeProvider), [analysis, activeProvider]);
  const offset = parseIsoTzOffsetMinutes(DATA.stats.spanStart);
  const summary = selection.summary;
  const typical = [...selection.linkedOutcomes].sort((a, b) => a.changedLines! - b.changedLines!)[Math.floor(selection.linkedOutcomes.length / 2)];
  const focusedPromptId = selection.linkedOutcomes.some(prompt => prompt.promptId === selectedPromptId) ? selectedPromptId : typical?.promptId ?? null;
  const coverage = analysis.attribution;
  const continuation = analysis.linkedOutcomes.find(isBuildlogContinuation);
  const sourceTitle = activeProvider ? PROVIDERS[activeProvider].label : "All captured sources";
  const timezone = `UTC${offset < 0 ? "−" : "+"}${String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0")}:${String(Math.abs(offset) % 60).padStart(2, "0")}`;
  const tokenRows = DATA.operator?.tokenUsage ?? [];
  const workers = DATA.operator?.workerTokenUsage ?? [];
  const traffic = measuredTraffic([...tokenRows, ...workers]);
  const workerSessions = workers.reduce((sum, row) => sum + row.coveredSessions, 0);
  const discoveredWorkers = workers.reduce((sum, row) => sum + row.discoveredSessions, 0);
  const coveredPrompts = tokenRows.reduce((sum, row) => sum + row.coveredPrompts, 0);
  const coveredSessions = tokenRows.reduce((sum, row) => sum + row.coveredSessions, 0);
  const promptWords = events.reduce((sum, event) => sum + event.words, 0);
  function chooseProvider(provider: BuildlogEssayProvider | null) { setActiveProvider(provider); setSelectedPromptId(null); }
  function choosePrompt(id: string) {
    const prompt = analysis.outcomes.find(item => item.promptId === id);
    if (prompt && activeProvider && prompt.provider !== activeProvider) setActiveProvider(prompt.provider);
    setSelectedPromptId(id);
  }
  function inspectChapter(id: string, quoteId?: string) {
    setSelectedChapterId(id); setSelectedQuoteId(quoteId ?? null); setActiveRepo(null); setChronicleQuery("");
    requestAnimationFrame(() => {
      const detail = document.getElementById("chronicle-detail");
      detail?.scrollIntoView({ block: "start", behavior: "instant" });
      detail?.focus({ preventScroll: true });
    });
  }
  return <article className="panel t-paper be-essay">
    <header className="be-cover be-shell">
      <div className="be-kicker be-masthead"><VaporPlume /> VAPOR / A BUILD IN PUBLIC <span>{localDate(DATA.stats.spanStartMs, offset)} · {timezone}</span></div>
      <div className="be-atlas-cover"><h1>A day building <em>Vapor</em></h1>
        <p>A terminal router grew into a suite with a browser and a Mac app. One person directed the agents through {DATA.stats.totalCommits} commits in {duration(DATA.stats.spanMinutes)}.</p></div>
      <EssayAtlas dataset={DATA} offset={offset} onInspect={inspectChapter} />
      <dl className="be-topline" aria-label="The scale of the captured build">
        <div data-metric="commit-span"><dt>Recorded commit span</dt><dd>{duration(DATA.stats.spanMinutes)}</dd><small>{clock(DATA.stats.spanStartMs, offset)}–{clock(DATA.stats.spanEndMs, offset)}</small></div>
        <div data-metric="commits"><dt>Commits</dt><dd>{number(DATA.stats.totalCommits)}</dd><small>{DATA.stats.totalRepos} repositories · {DATA.stats.commitsPerHour}/hour</small></div>
        <div data-metric="changed-lines"><dt>Changed lines</dt><dd>{compact(DATA.stats.totalInsertions + DATA.stats.totalDeletions)}</dd><small>+{compact(DATA.stats.totalInsertions)} / −{compact(DATA.stats.totalDeletions)}</small></div>
        <div data-metric="prompts"><dt>Human prompts</dt><dd>{number(analysis.totals.prompts)}</dd><small>{number(promptWords)} words</small></div>
        <div data-metric="tokens"><dt><a href="#tokens">Token traffic ↓</a></dt><dd>{tokenNumber(traffic?.total ?? null)}</dd><small>{traffic && traffic.cache !== null && traffic.total > 0 ? `${(100 * traffic.cache / traffic.total).toFixed(1)}% cached input` : traffic ? "Observed input + output" : "Usage unavailable"}</small></div>
        <div data-metric="delivery"><dt>Prompt → merge · median</dt><dd>{duration(analysis.totals.latencyMinutes.median)}</dd><small>{coverage.deliveries.length} linked PRs</small></div>
      </dl>
      <p className="be-cover-note">Diffs include generated files and repeat edits. <a href="#sources">Coverage &amp; definitions ↓</a></p>
      <nav className="be-contents" aria-label="Essay sections"><a href="#chronicle"><b>01</b> The chronicle</a><a href="#patterns"><b>02</b> How to steer</a><a href="#cycle"><b>03</b> The feedback loop</a><a href="#ratchet"><b>04</b> CI limits</a><a href="#rhythm">Diff volume</a><a href="#sources">Token counts &amp; sources</a></nav>
    </header>

    <section className="be-shell be-section" id="chronicle">
      <div className="be-story-heading"><h2>Decisions that shaped the day</h2><span>{DATA.chapters.length} waves · first commit to last</span></div>
      <EssayChronicle dataset={DATA} activeRepo={activeRepo} resetRepo={() => setActiveRepo(null)} selectedId={selectedChapterId} onSelect={id => { setSelectedChapterId(id); setSelectedQuoteId(null); }} selectedPromptId={selectedQuoteId} onSelectPrompt={setSelectedQuoteId} query={chronicleQuery} setQuery={setChronicleQuery} offset={offset} />
    </section>

    <section className="be-shell be-section" id="patterns">
      <div className="be-story-heading"><h2>How one person steered the agents</h2><span>From the operator’s prompts</span></div>
      <EssayPatterns dataset={DATA} onInspect={inspectChapter} />
      {continuation && <aside className="be-linked-example">
        <div><h3>A short prompt with a long history</h3><p>A {continuation.words}-word Codex request resumed this buildlog. Its two linked PRs changed {number(continuation.changedLines!)} lines. Generated feeds and caches accounted for 78% of the diff.</p></div>
        <a href="#a-prompt" onClick={() => {
          choosePrompt(continuation.promptId);
          const details = document.querySelector<HTMLDetailsElement>("#returns");
          if (details) details.open = true;
          requestAnimationFrame(() => document.getElementById("a-prompt")?.focus({ preventScroll: true }));
        }}>Replay the two merges ↗</a>
      </aside>}
    </section>

    <EssayCycle dataset={DATA} analysis={analysis} offset={offset} choice={cycleChoice} setChoice={setCycleChoice} />

    <section className="be-shell be-section" id="ratchet">
      <div className="be-story-heading"><h2>What the next change had to pass</h2></div>
      <EssayRatchets dataset={DATA} onInspectRun={key => {
        setCycleChoice(key);
        requestAnimationFrame(() => document.getElementById("delivery-clock")?.focus({ preventScroll: true }));
      }} />
    </section>

    <section className="be-shell be-section" id="rhythm">
      <div className="be-story-heading"><h2>Where the diffs accumulated</h2><span>+{number(DATA.stats.totalInsertions)} added · −{number(DATA.stats.totalDeletions)} removed</span></div>
      <EssayVolume dataset={DATA} activeRepo={activeRepo} setActiveRepo={setActiveRepo} offset={offset} />
      <p className="be-caption">Drag the overview to compare intervals. A generated feed and a source edit both count toward the diff.</p>
      <details className="be-analysis" id="returns"><summary>Explore delivery metrics and prompt returns <span>{analysis.totals.linkedPrompts} linked prompts · {coverage.deliveries.length} PRs</span></summary>
        <p className="be-analysis-intro">The median linked PR reaches merge in {duration(analysis.totals.latencyMinutes.median)}; the middle half spans {duration(analysis.totals.latencyMinutes.q25)}–{duration(analysis.totals.latencyMinutes.q75)}. Select a source or a mark to follow a reported return. The axes stay shared.</p>
        <div className="be-source-switch" role="group" aria-label="Explore an agent source"><button type="button" aria-pressed={activeProvider === null} onClick={() => chooseProvider(null)}>All sources <span>{analysis.totals.prompts}</span></button>{analysis.providers.map(source => <button type="button" key={source.provider} aria-pressed={activeProvider === source.provider} data-provider={source.provider} onClick={() => chooseProvider(source.provider)}><svg viewBox="0 0 16 16" aria-hidden="true"><ProviderMark provider={source.provider} x={8} y={8} size={4} /></svg>{PROVIDERS[source.provider].label}<span>{source.prompts ? `${source.prompts} prompts` : "Ready · no capture"}</span></button>)}</div>
        <div className="be-selection-label" aria-live="polite"><strong>{sourceTitle}</strong> · {summary.prompts} prompts · {summary.sessions} sessions · {summary.mergedPRs} linked merged PRs</div>
        {summary.prompts === 0 && <div className="be-source-empty" role="status"><strong>{sourceTitle} is prepared for its first captured Vapor conversation.</strong><p>There is no sample to estimate yet.</p><button type="button" onClick={() => chooseProvider(null)}>Return to all sources</button></div>}
        <dl className="be-readings" aria-label="Measurements for the selected source"><div><dt>Prompt → merge · median</dt><dd>{duration(summary.latencyMinutes.median)}</dd><small>{summary.latencyMinutes.count} linked PRs</small></div><div><dt>Changed lines / prompt · median</dt><dd>{measured(summary.changedLines.median)}</dd><small>{summary.changedLines.count} linked prompts</small></div><div><dt>Prompt length · average</dt><dd>{measured(summary.promptWords.mean)} <span>words</span></dd><small>{measured(summary.promptWords.median)} word median</small></div><div><dt>Session span · average</dt><dd>{duration(summary.sessionMinutes.mean)}</dd><small>Includes gaps and waits</small></div><div><dt>Observed turn · median</dt><dd>{duration(summary.turnMinutes.median)}</dd><small>{summary.turnMinutes.count} observed spans</small></div><div><dt>Tool calls / prompt · average</dt><dd>{summary.prompts ? Number((summary.toolCalls / summary.prompts).toFixed(1)) : "—"}</dd><small>{number(summary.toolCalls)} observed calls</small></div></dl>
        <EssayDistributions analysis={analysis} activeProvider={activeProvider} selectedPromptId={focusedPromptId} onSelectPrompt={choosePrompt} />
        <div id="a-prompt" tabIndex={-1}><EssayPrompt analysis={analysis} activeProvider={activeProvider} selectedPromptId={focusedPromptId} onSelectPrompt={choosePrompt} offset={offset} /></div>
      </details>
    </section>

    <section className="be-shell be-section be-evidence" id="sources">
      <div className="be-story-heading" id="tokens"><h2>What the agents actually processed</h2></div>
      <EssayTokenFlow parents={tokenRows} workers={workers} />
      <details className="be-token-ledger"><summary>Token counters by source <span>{coveredSessions}/{analysis.totals.sessions} parent sessions · {workerSessions}/{discoveredWorkers} linked workers</span></summary>
        <p>Token readings cover {coveredPrompts} of {events.length} captured human turns. The OH daily meter has a different scope. It totals local Codex and Claude usage across projects for a calendar day. This record follows identifiable Vapor turns and their linked workers, including Antigravity. Sessions outside the available logs remain unmeasured.</p>
        <div className="be-token-table-wrap"><table className="be-token-table"><caption>Observed token counters within the captured parent turns</caption><thead><tr><th scope="col">Source</th><th scope="col">Input incl. cache</th><th scope="col">Cached input</th><th scope="col">Reported output</th><th scope="col">Turns covered</th></tr></thead><tbody>{analysis.providers.map(source => {
          const usage = tokenRows.find(row => row.provider === source.provider);
          return <tr key={source.provider} data-provider={source.provider}><th scope="row">{PROVIDERS[source.provider].label}</th><td>{tokenNumber(usage?.inputTokens ?? null)}</td><td>{tokenNumber(usage?.cachedInputTokens ?? null)}</td><td>{tokenNumber(usage?.outputTokens ?? null)}</td><td>{usage?.coveredPrompts ?? 0}/{source.prompts}</td></tr>;
        })}</tbody></table></div>
        {workers.length > 0 && <div className="be-token-table-wrap"><table className="be-token-table be-worker-table"><caption>Workers linked to captured conversations</caption><thead><tr><th scope="col">Source</th><th scope="col">Input incl. cache</th><th scope="col">Cached input</th><th scope="col">Reported output</th><th scope="col">Workers measured / found</th></tr></thead><tbody>{workers.map(row => <tr data-provider={row.provider} key={row.provider}><th scope="row">{PROVIDERS[row.provider].label}</th><td>{tokenNumber(row.inputTokens)}</td><td>{tokenNumber(row.cachedInputTokens)}</td><td>{tokenNumber(row.outputTokens)}</td><td>{row.coveredSessions}/{row.discoveredSessions}</td></tr>)}</tbody></table></div>}
        <p className="be-caption">Antigravity separates fresh input from cache reads. Codex includes cache reads in input and reasoning in output. The total counts each category once. A dash marks missing evidence.</p>
      </details>
      <p className="be-caption be-coverage-line">Of {coverage.verifiedPullRequests} verified merged PRs, {coverage.deliveries.length} link to one captured turn, {coverage.ambiguousPullRequests} have competing links and {coverage.unlinkedPullRequests} have no qualifying link.</p>
      <details className="be-methods" id="methodology"><summary>Sources, coverage, and measurement notes</summary><div className="be-source-table-wrap"><table className="be-source-table"><caption>Provider coverage in this snapshot</caption><thead><tr><th scope="col">Source</th><th scope="col">Prompts</th><th scope="col">Sessions</th><th scope="col">Linked prompts</th><th scope="col">Merge median</th></tr></thead><tbody>{analysis.providers.map(source => <tr key={source.provider} data-provider={source.provider}><th scope="row">{PROVIDERS[source.provider].label}<small>{source.prompts ? "Captured" : "Prepared · no captured prompts"}</small></th><td>{source.prompts}</td><td>{source.sessions}</td><td>{source.linkedPrompts}</td><td>{duration(source.latencyMinutes.median)}</td></tr>)}</tbody></table></div><div className="be-method-grid">
        <div><h3>Delivery has two witnesses.</h3><p>GitHub supplies the merge time and indexed merge commit; an assistant report names the same PR inside a captured turn. Multiple qualifying turns make a PR ambiguous. This links a reported return to a turn, including work begun earlier.</p></div>
        <div><h3>The clocks include waiting.</h3><p>The commit span runs from first to last indexed commit. Conversation spans also include gaps and CI waits. A turn runs from a human request to its last observed event before the next request; an unfinished turn gives a lower bound.</p></div>
        <div><h3>Volume needs its population.</h3><p>Latency is per linked PR; changed lines sum linked PR diffs once per prompt. Source, generated, vendored, and lockfile text all count. Prompt words exclude copied history, instructions, tools, and delegated agents. Provider tool-call batching differs. Quantiles interpolate linearly.</p></div>
        <div><h3>The strategy is editorial.</h3><p>Quotes are curated excerpts; the patterns are a reading of those conversations. Raw transcripts and local paths stay private. Anonymous timing, counts, provider usage, and public receipts form the static capture. Claude is prepared for its first captured activity.</p></div>
      </div></details>
      <footer className="be-colophon"><span>Edited {localDate(Date.parse(DATA.meta.updatedAt), offset)} {clock(Date.parse(DATA.meta.updatedAt), offset)} · {timezone}</span><div><a href="/buildlog.json">Data JSON</a><a href="/buildlog.md">Markdown edition</a><a href="https://github.com/hraness/vaportown/blob/main/buildlog/EDITORIAL.md" target="_blank" rel="noreferrer">Editorial method ↗</a></div></footer>
    </section>
  </article>;
}
