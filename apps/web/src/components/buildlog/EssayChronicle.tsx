import { useEffect, useMemo, useRef, useState } from "react";
import type { BuildlogDataset } from "@vaportown/contracts";
import { filterBuildlogChapters } from "@vaportown/domain";
import { clock, compact, number } from "./essay";

export function EssayChronicle({ dataset, activeRepo, resetRepo, selectedId, onSelect, selectedPromptId, onSelectPrompt, query, setQuery, offset }: {
  dataset: BuildlogDataset; activeRepo: string | null; resetRepo: () => void;
  selectedId: string | null; onSelect: (id: string) => void; query: string; setQuery: (value: string) => void; offset: number;
  selectedPromptId: string | null; onSelectPrompt: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const filtered = useMemo(() => filterBuildlogChapters(dataset.chapters, { repo: activeRepo, query }), [dataset, activeRepo, query]);
  const current = filtered.find(item => item.chapter.id === selectedId) ?? filtered[0];
  const currentIndex = current ? filtered.indexOf(current) : -1;
  const chapter = current?.chapter;
  const prompts = chapter?.prompts ?? [];
  const prompt = prompts.find(item => item.id === selectedPromptId) ?? prompts[0];
  const picker = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = picker.current;
    const selected = strip?.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    if (!strip || !selected || strip.scrollWidth <= strip.clientWidth) return;
    const delta = selected.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    strip.scrollLeft += delta;
  }, [chapter?.id]);
  const ledgerOpen = !!chapter && expanded.has(chapter.id);
  function reset() { setQuery(""); resetRepo(); }
  function toggleLedger() {
    if (!chapter) return;
    setExpanded(previous => {
      const next = new Set(previous);
      if (next.has(chapter.id)) next.delete(chapter.id); else next.add(chapter.id);
      return next;
    });
  }
  return <>
    <div className="be-chronicle-controls"><label>Search the chronicle<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="A decision, repository, PR, or SHA" /></label><button type="button" onClick={reset}>Reset filters</button></div>
    {activeRepo && <p className="be-caption">Showing {activeRepo}, following the volume explorer’s repository filter.</p>}
    {current && chapter ? <div className="be-chronicle-layout">
      <div ref={picker} className="be-wave-picker" role="group" aria-label="Choose a strategic wave">
        {filtered.map(({ chapter: item }) => <button type="button" key={item.id} data-chapter-id={item.id} aria-pressed={item.id === chapter.id} aria-controls="chronicle-detail" onClick={() => onSelect(item.id)}>
          <span className="be-wave-index">{item.index}</span><span className="be-wave-title"><strong>{item.title}</strong><small>{clock(item.windowStartMs, offset)} · {item.commitCount} commits · +{compact(item.insertions)} / −{compact(item.deletions)}</small></span>
        </button>)}
      </div>
      <div className="be-chapter" id="chronicle-detail" data-chapter-id={chapter.id} tabIndex={-1}>
        <div className="be-chapter-meta"><span>WAVE {chapter.index} · {clock(chapter.windowStartMs, offset)}–{clock(chapter.windowEndMs, offset)}</span><div className="be-wave-stepper">
          <button type="button" aria-label="Previous strategic wave" disabled={currentIndex <= 0} onClick={() => onSelect(filtered[currentIndex - 1]!.chapter.id)}>←</button>
          <button type="button" aria-label="Next strategic wave" disabled={currentIndex >= filtered.length - 1} onClick={() => onSelect(filtered[currentIndex + 1]!.chapter.id)}>→</button>
        </div></div>
        <dl className="be-wave-numbers"><div><dd>{chapter.commitCount}</dd><dt>commits</dt></div><div><dd>{new Set(chapter.commits.map(c => c.repo)).size}</dd><dt>repositories</dt></div><div><dd>{compact(chapter.insertions + chapter.deletions)}</dd><dt>changed lines</dt></div></dl>
        <h3>{chapter.title}</h3><p className="be-strategy">{chapter.strategy}</p>

        {prompt && <div className="be-prompt-example">
          {prompts.length > 1 ? <div role="group" aria-label="Prompts in this wave">{prompts.map(item => <button type="button" key={item.id} aria-pressed={item.id === prompt.id} onClick={() => onSelectPrompt(item.id)}>{item.habit}</button>)}</div> : <span className="be-kicker">THE INSTRUCTION</span>}
          <blockquote><p>“{prompt.quote}”</p><cite>{clock(Date.parse(prompt.timestamp), offset)} · {prompt.sourceKind === "conversation" ? "curated conversation excerpt" : `excerpt from a ${prompt.words}-word prompt`}</cite></blockquote>

        </div>}
        {chapter.highlights.length > 0 && <ul className="be-wave-receipts" aria-label={`Highlights in Wave ${chapter.index}`}>{chapter.highlights.slice(0, 3).map(highlight => {
          const receipt = chapter.commits.find(commit => commit.repo === highlight.repo && commit.sha === highlight.sha);
          return receipt && <li key={`${highlight.repo}:${highlight.sha}`}><a href={receipt.prUrl ?? receipt.commitUrl} target="_blank" rel="noreferrer">{highlight.label} <span>{highlight.repo}{highlight.prNumber ? ` #${highlight.prNumber}` : ` ${highlight.sha.slice(0, 7)}`} ↗</span></a></li>;
        })}</ul>}
        <details className="be-wave-notes" key={chapter.id}><summary>Read the wave notes</summary>
          <div className="be-chapter-copy">{chapter.narrative.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</div></details>
        <button className="be-ledger-toggle" type="button" aria-expanded={ledgerOpen} onClick={toggleLedger}>{ledgerOpen ? "Hide" : "Inspect"} {current.matchingCommits.length} commits in Wave {chapter.index}</button>
        {ledgerOpen && <div role="region" aria-label={`Commits in Wave ${chapter.index}`} className="be-ledger">{current.matchingCommits.map(commit => <a key={`${commit.repo}:${commit.sha}`} className="be-commit-link" href={commit.commitUrl} target="_blank" rel="noreferrer"><time>{clock(commit.timestampMs, offset)}</time><span>{commit.repo}</span><strong>{commit.subject}</strong><small>+{number(commit.insertions)} / −{number(commit.deletions)}</small></a>)}</div>}
      </div>
    </div> : <div className="be-source-empty" role="status">No waves or commits match your current filter. <button type="button" onClick={reset}>Show all work</button></div>}
  </>;
}
