import { useEffect, useMemo, useState } from "react";
import type { BuildlogDataset } from "@vaportown/contracts";
import { createBuildlogEssayAnalysis, computeMultiMetricSeries, filterBuildlogChapters, parseIsoTzOffsetMinutes, selectBuildlogEssayProvider } from "@vaportown/domain";
import type { BuildlogEssayProvider } from "@vaportown/domain";
import { VaporPlume } from "../components/VaporMark";
import { EssayVolume } from "../components/buildlog/EssayVolume";
import { EssayDistributions } from "../components/buildlog/EssayDistributions";
import { EssayPrompt } from "../components/buildlog/EssayPrompt";
import { PROVIDERS, ProviderMark, Sparkline, clock, duration, localDate, measured, number } from "../components/buildlog/essay";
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
    <div className="be-kicker">VAPOR FIELD NOTES / BUILDLOG</div><h1>The shape of<br /><em>a day’s work.</em></h1>
    {failed ? <div role="alert"><p>The recorded capture could not be opened.</p><button type="button" onClick={() => {
      setFailed(false); loadCapture(true).then(setCapture).catch(() => setFailed(true));
    }}>Try the capture again</button><a href="/buildlog.md">Read the Markdown edition</a></div> : <p role="status">Opening the recorded capture…</p>}
  </div></article>;
}

function BuildlogEssay({ dataset: DATA }: { dataset: BuildlogDataset }) {
  const [activeProvider, setActiveProvider] = useState<BuildlogEssayProvider | null>(null);
  const [activeRepo, setActiveRepo] = useState<string | null>(null);
  const [selectedPromptId, setSelectedPromptId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const events = DATA.operator?.events ?? [];
  const analysis = useMemo(() => createBuildlogEssayAnalysis(DATA.operator?.events ?? [], DATA.operator?.attribution ?? EMPTY_ATTRIBUTION), [DATA]);
  const selection = useMemo(() => selectBuildlogEssayProvider(analysis, activeProvider), [analysis, activeProvider]);
  const filtered = useMemo(() => filterBuildlogChapters(DATA.chapters, { repo: activeRepo, query }), [activeRepo, query]);
  const offset = parseIsoTzOffsetMinutes(DATA.stats.spanStart);
  const commits = useMemo(() => DATA.chapters.flatMap(c => c.commits), [DATA]);
  const daySeries = useMemo(() => computeMultiMetricSeries(commits, [], 15, offset), [commits, offset]);
  const summary = selection.summary;
  const typical = [...selection.linkedOutcomes].sort((a, b) => a.changedLines! - b.changedLines!)[Math.floor(selection.linkedOutcomes.length / 2)];
  const focusedPromptId = selection.linkedOutcomes.some(p => p.promptId === selectedPromptId) ? selectedPromptId : typical?.promptId ?? null;
  const coverage = analysis.attribution;
  const recorded = analysis.providers.filter(p => p.prompts > 0).map(p => PROVIDERS[p.provider].label);
  const sourceTitle = activeProvider ? PROVIDERS[activeProvider].label : "All captured sources";
  const observedStart = Math.min(DATA.stats.spanStartMs, ...events.map(p => p.timestampMs));
  const observedEnd = Math.max(DATA.stats.spanEndMs, ...events.map(p => p.observedEndMs ?? p.timestampMs));
  const captureDate = localDate(observedStart, offset);
  const endDate = localDate(observedEnd, offset);
  const timezone = `UTC${offset < 0 ? "−" : "+"}${String(Math.floor(Math.abs(offset) / 60)).padStart(2, "0")}:${String(Math.abs(offset) % 60).padStart(2, "0")}`;
  const peak = Math.max(0, ...daySeries.map(p => p.insertions));
  const peakPoint = daySeries.find(p => p.insertions === peak);
  const unlinkedPrompts = analysis.totals.prompts - analysis.totals.linkedPrompts;
  function chooseProvider(provider: BuildlogEssayProvider | null) { setActiveProvider(provider); setSelectedPromptId(null); }
  function choosePrompt(id: string) {
    const prompt = analysis.outcomes.find(p => p.promptId === id);
    if (prompt && activeProvider && prompt.provider !== activeProvider) setActiveProvider(prompt.provider);
    setSelectedPromptId(id);
  }
  function toggle(id: string) {
    setExpanded(previous => { const next = new Set(previous); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }
  function resetChronicle() { setQuery(""); setActiveRepo(null); }
  return <article className="panel t-paper be-essay">
    <header className="be-cover be-shell">
      <div className="be-kicker be-masthead"><VaporPlume /> VAPOR FIELD NOTES <span>BUILDLOG / 001</span></div>
      <p className="be-dateline">{captureDate}{endDate !== captureDate ? ` — ${endDate}` : ""} · {clock(observedStart, offset)}–{clock(observedEnd, offset)} {timezone}</p>
      <h1>The shape of<br /><em>a day’s work.</em></h1>
      <div className="be-cover-readings"><p><strong>{duration(analysis.totals.latencyMinutes.median)}</strong><span>median prompt → merge<br />{analysis.totals.mergedPRs} linked PRs</span></p>
        <p><strong>{measured(analysis.totals.changedLines.median)}</strong><span>changed lines per linked prompt<br />{analysis.totals.linkedPrompts} observed returns</span></p></div>
      <div className="be-cover-copy"><p className="be-deck">What happens between a human request and a piece of software that ships?</p>
        <p>Building with agents leaves two trails: a conversation and a set of changes. One records intention; the other records what reached the software. Put them side by side and the day acquires a shape: bursts of construction, smaller course corrections, and stretches when work continues between prompts.</p>
        <p>This is one captured build of the Vapor suite: <strong>{DATA.stats.totalRepos} repositories, {DATA.stats.totalCommits} commits, and {analysis.totals.prompts} human prompts</strong>. Read the observations, change their scale, and follow an individual return all the way back to the clock.</p>
      </div>
      <nav className="be-contents" aria-label="Essay sections"><a href="#rhythm"><b>01</b> The rhythm</a><a href="#returns"><b>02</b> The returns</a><a href="#a-prompt"><b>03</b> One prompt</a><a href="#sources"><b>04</b> The evidence</a></nav>
      <div className="be-opening-note"><Sparkline values={daySeries.map(p => p.insertions)} label="Recorded additions in 15-minute buckets" />
        <p>Each peak is a reason to look closer. At <strong>{peakPoint?.label ?? "—"}</strong>, the busiest quarter-hour records <strong>{number(peak)} added lines</strong>. The commits underneath it tell us what those lines contain.</p></div>
    </header>

    <section className="be-shell be-section" id="rhythm">
      <div className="be-section-number">01 <span>THE RHYTHM</span></div>
      <div className="be-prose"><h2>The day arrives in bursts.</h2><p>A commit history has an uneven pulse. A new surface can add thousands of lines at once; a small repair can finish just as much thought with a few dozen. The first useful move is to keep the entire clock in view, including its quiet intervals.</p>
        <p>Start with the whole capture. Then use <strong>Busiest hour</strong>, drag across the overview, or move its two handles. The larger chart follows your window while the smaller one keeps the day in sight. Every mark leads to the work behind it.</p></div>
      <EssayVolume dataset={DATA} activeRepo={activeRepo} setActiveRepo={setActiveRepo} offset={offset} />
      <aside className="be-margin-note"><span>READING VOLUME</span><p>Text churn includes source, generated feeds, lockfiles, and vendored text. Changing the interval changes the apparent height of a burst. Keep the bucket size beside the number as you compare.</p></aside>
    </section>

    <section className="be-shell be-section" id="returns">
      <div className="be-section-number">02 <span>THE RETURNS</span></div>
      <div className="be-prose"><h2>A median opens the story.<br /><em>The spread fills it in.</em></h2>
        <p>For the linked PRs in this capture, the median trip from a prompt to a merge is <strong>{duration(analysis.totals.latencyMinutes.median)}</strong>. The middle half runs from <strong>{duration(analysis.totals.latencyMinutes.q25)}</strong> to <strong>{duration(analysis.totals.latencyMinutes.q75)}</strong>. That spread holds the rapid returns and the longer jobs in the same frame.</p>
        <p>The 90th percentile reaches <strong>{duration(analysis.totals.latencyMinutes.p90)}</strong>. Change sizes spread further: the middle half of linked prompts returns <strong>{measured(analysis.totals.changedLines.q25)}–{measured(analysis.totals.changedLines.q75)} changed lines</strong>. A single average would leave much of that variation unexplored.</p>
        <p>Here the sources share their axes. You can see the sample size before making a comparison, and select a mark to examine its record. Source counts, task mix, and capture coverage vary; these are observations of this build.</p></div>
      <div className="be-source-switch" role="group" aria-label="Explore an agent source"><button type="button" aria-pressed={activeProvider === null} onClick={() => chooseProvider(null)}>All sources <span>{analysis.totals.prompts}</span></button>
        {analysis.providers.map(source => <button type="button" key={source.provider} aria-pressed={activeProvider === source.provider} data-provider={source.provider} onClick={() => chooseProvider(source.provider)}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><ProviderMark provider={source.provider} x={8} y={8} size={4} /></svg>{PROVIDERS[source.provider].label}<span>{source.prompts ? `${source.prompts} prompts` : "Ready · no capture"}</span>
        </button>)}
      </div>
      <div className="be-selection-label" aria-live="polite"><strong>{sourceTitle}</strong> · {summary.prompts} prompts · {summary.sessions} sessions · {summary.mergedPRs} linked merged PRs</div>
      {summary.prompts === 0 && <div className="be-source-empty" role="status"><strong>{sourceTitle} is prepared for its first captured Vapor conversation.</strong><p>There is no sample to estimate yet. The source remains visible, with its timing and size measurements unfilled.</p><button type="button" onClick={() => chooseProvider(null)}>Return to all sources</button></div>}
      <dl className="be-readings" aria-label="Measurements for the selected source">
        <div><dt>Prompt → merge · median</dt><dd>{duration(summary.latencyMinutes.median)}</dd><small>{summary.latencyMinutes.count} linked PRs</small></div>
        <div><dt>Changed lines / prompt · median</dt><dd>{measured(summary.changedLines.median)}</dd><small>{summary.changedLines.count} linked prompts</small></div>
        <div><dt>Prompt length · average</dt><dd>{measured(summary.promptWords.mean)} <span>words</span></dd><small>{measured(summary.promptWords.median)} word median</small></div>
        <div><dt>Session span · average</dt><dd>{duration(summary.sessionMinutes.mean)}</dd><small>Includes gaps and waits</small></div>
        <div><dt>Observed turn · median</dt><dd>{duration(summary.turnMinutes.median)}</dd><small>{summary.turnMinutes.count} observed spans</small></div>
        <div><dt>Tool calls / prompt · average</dt><dd>{summary.prompts ? Number((summary.toolCalls / summary.prompts).toFixed(1)) : "—"}</dd><small>{number(summary.toolCalls)} observed calls</small></div>
      </dl>
      <EssayDistributions analysis={analysis} activeProvider={activeProvider} selectedPromptId={focusedPromptId} onSelectPrompt={choosePrompt} />
      <aside className="be-margin-note"><span>KEEP THE DENOMINATOR</span><p>{coverage.deliveries.length} of {coverage.verifiedPullRequests} verified merged PRs link to one observed human turn. {coverage.ambiguousPullRequests} have more than one qualifying turn; {coverage.unlinkedPullRequests} remain unlinked. Those records stay outside the timing distribution.</p></aside>
    </section>

    <section className="be-shell be-section" id="a-prompt">
      <div className="be-section-number">03 <span>ONE PROMPT, IN CONTEXT</span></div>
      <div className="be-prose"><h2>A small request can<br /><em>keep a large job moving.</em></h2>
        <p>A prompt can start a project, redirect a conversation, or authorize the next step. Its word count describes that intervention. The changes linked to it describe the return recorded during the same turn. They belong together, with the earlier work and the waiting still in view.</p>
        <p>Choose a typical return, the largest change, or a short request. Then move through the observed clock: the request arrives, GitHub records a merge, the assistant reports it, and the turn reaches its last observation. The landmarks make the measurement inspectable.</p></div>
      <EssayPrompt analysis={analysis} activeProvider={activeProvider} selectedPromptId={focusedPromptId} onSelectPrompt={choosePrompt} offset={offset} />
      <div className="be-prose be-afterword"><p>The working rhythm is a succession of interventions and returns. A shorter prompt may rely on a long conversation; a larger diff may contain substantial generated text. Open the PR to understand the contribution. The plot helps choose where to look.</p></div>
    </section>

    <section className="be-shell be-section" id="sources">
      <div className="be-section-number">04 <span>THE EVIDENCE</span></div>
      <div className="be-prose"><h2>A record with its<br /><em>edges still visible.</em></h2><p>This capture includes {recorded.length ? new Intl.ListFormat("en-US", { type: "conjunction" }).format(recorded) : "no recorded provider activity yet"}. {analysis.providers.find(p => p.provider === "claude")?.prompts ? "Claude contributes its captured Vapor sessions alongside the other sources." : "Claude’s reader is prepared for future Vapor sessions."} A blank measurement means the capture has no observation for it.</p>
        <p>Of {analysis.totals.prompts} human prompts, {analysis.totals.linkedPrompts} have at least one uniquely linked merged PR. The remaining {unlinkedPrompts} may describe planning, checking, unfinished work, or work whose delivery evidence was not captured. Their prompting activity is still counted.</p></div>
      <div className="be-source-table-wrap"><table className="be-source-table"><caption>Provider coverage in this snapshot</caption><thead><tr><th scope="col">Source</th><th scope="col">Prompts</th><th scope="col">Sessions</th><th scope="col">Linked prompts</th><th scope="col">Merge median</th></tr></thead>
        <tbody>{analysis.providers.map(source => <tr key={source.provider} data-provider={source.provider}><th scope="row">{PROVIDERS[source.provider].label}<small>{source.prompts ? "Captured" : "Prepared · no captured prompts"}</small></th><td>{source.prompts}</td><td>{source.sessions}</td><td>{source.linkedPrompts}</td><td>{duration(source.latencyMinutes.median)}</td></tr>)}</tbody></table></div>
      <details className="be-methods" id="methodology"><summary>Measurement notes &amp; provenance</summary><div className="be-method-grid">
        <div><h3>A delivery has two witnesses.</h3><p>GitHub supplies the merge timestamp and exact merge commit. An assistant report inside the observed human turn identifies the same public PR. Each PR links once; multiple qualifying turns make it ambiguous. This associates a reported return with a turn, including work begun earlier in the conversation.</p></div>
        <div><h3>Spans retain the waiting.</h3><p>A turn runs from a counted human request to its last observed event before the next request. A session runs from its first counted prompt to its last observation, including idle gaps and CI waits. Unfinished turns contribute their observed lower bound. Neither clock separates compute, waiting, or interruptions.</p></div>
        <div><h3>Each chart names its population.</h3><p>Delivery time is per linked PR. Change size is per linked prompt, summing its linked PR additions and deletions once. Word counts include explicit human requests. System messages, copied history, tool output, and delegated-agent instructions are excluded. Tool-call counts follow provider events, whose batching can differ. Percentiles use linear interpolation.</p></div>
        <div><h3>The capture stays deliberately small.</h3><p>Only anonymous timing, counts, provider names, and public delivery evidence enter these feeds. Raw conversations and local source paths stay private. Quotes in the chronicle are curated separately. New source activity appears when the static snapshot is refreshed.</p></div>
      </div></details>
      <details className="be-chronicle" id="waves"><summary>Read the strategic chronicle <span>{DATA.chapters.length} waves, {DATA.stats.totalCommits} linked commits</span></summary>
        <p className="be-chronicle-intro">Follow the architectural decisions beneath the measurements. Each wave keeps its rationale next to the commits that support it.</p>
        <div className="be-chronicle-controls"><label>Search the chronicle<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="A decision, repository, PR, or SHA" /></label><button type="button" onClick={resetChronicle}>Reset filters</button></div>
        {activeRepo && <p className="be-caption">Filtered to {activeRepo}, following the volume chart’s repository selection.</p>}
        {filtered.length ? filtered.map(({ chapter, matchingCommits }) => <section className="be-chapter" key={chapter.id}>
          <div className="be-chapter-meta">WAVE {chapter.index} · {clock(chapter.windowStartMs, offset)}–{clock(chapter.windowEndMs, offset)} · {chapter.commitCount} commits</div>
          <h3 id={chapter.id}>{chapter.title}</h3><p className="be-strategy">{chapter.strategy}</p><div className="be-chapter-copy">{chapter.narrative.map((p, i) => <p key={i}>{p}</p>)}</div>
          {chapter.prompts?.slice(0, 1).map(quote => <blockquote key={quote.id}><p>“{quote.quote}”</p><cite>From a {quote.words}-word operator prompt · {quote.timestamp.slice(11, 16)}</cite></blockquote>)}
          <button className="be-ledger-toggle" type="button" aria-expanded={expanded.has(chapter.id) || !!query.trim()} onClick={() => toggle(chapter.id)}>{expanded.has(chapter.id) || query.trim() ? "Hide" : "Inspect"} {matchingCommits.length} commits in Wave {chapter.index}</button>
          {(expanded.has(chapter.id) || !!query.trim()) && <div role="region" aria-label={`Commits in Wave ${chapter.index}`} className="be-ledger">{matchingCommits.map(c => <a key={`${c.repo}:${c.sha}`} className="be-commit-link" href={c.commitUrl} target="_blank" rel="noreferrer"><time>{clock(c.timestampMs, offset)}</time><span>{c.repo}</span><strong>{c.subject}</strong><small>+{number(c.insertions)} / −{number(c.deletions)}</small></a>)}</div>}
        </section>) : <div className="be-source-empty" role="status">No waves or commits match your current filter. <button type="button" onClick={resetChronicle}>Show all work</button></div>}
      </details>
      <footer className="be-colophon"><span>Refreshed {DATA.meta.updatedAt.slice(0, 16).replace("T", " ")} · {timezone}</span><div><a href="/buildlog.json">Data JSON</a><a href="/buildlog.md">Markdown edition</a><a href="https://github.com/hraness/vaportown/blob/main/buildlog/EDITORIAL.md" target="_blank" rel="noreferrer">How this essay is maintained ↗</a></div></footer>
    </section>
  </article>;
}
