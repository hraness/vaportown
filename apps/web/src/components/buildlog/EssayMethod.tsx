import type { BuildlogDataset } from "@vaportown/contracts";

const patternWaves: Readonly<Record<string, string>> = {
  "principles-before-ceremony": "01", "two-word-ratchet": "05", "ten-second-conducting": "03",
  "high-leverage-taste": "04", "adversarial-dogfooding": "06",
};

export function EssayPatterns({ dataset, onInspect }: { dataset: BuildlogDataset; onInspect: (id: string, promptId?: string) => void }) {
  return <div className="be-pattern-grid">{dataset.operator?.habits.map(pattern => {
    const match = dataset.chapters.flatMap(chapter => (chapter.prompts ?? []).map(prompt => ({ chapter, prompt })))
      .find(({ prompt }) => pattern.quotes[0] && prompt.quote.includes(pattern.quotes[0]));
    const chapter = match?.chapter ?? dataset.chapters.find(item => item.index === patternWaves[pattern.id]) ?? dataset.chapters[0];
    return <article className="be-pattern" key={pattern.id}>
      <h3>{pattern.title}</h3>
      {pattern.quotes[0] && <blockquote>“{pattern.quotes[0]}”</blockquote>}
      <p>{pattern.summary}</p>
      {chapter && <a href="#chronicle-detail" data-chapter-id={chapter.id} data-prompt-id={match?.prompt.id} onClick={() => onInspect(chapter.id, match?.prompt.id)}>Wave {chapter.index} ↗</a>}
    </article>;
  })}</div>;
}

const ratchets = [
  { id: "client-js", sha: "9e02c8386fc65c572bc89906fae38d82db955fff", measure: "Web client · gzip", before: "350 kB", after: "130 kB", observed: "112.74 kB", repo: "vaportown", prs: [40, 43, 45] },
  { id: "browser-tests", sha: "8283ba141cfe80db5538fa92c42b488200029de8", measure: "Browser · warm tests", before: "15 s", after: "6 s", observed: "3.34 s", repo: "vapor-browser", prs: [20] },
  { id: "reducer-latency", sha: "1b10790ceb0bdf63e191780f8d6431e2d6561bfe", measure: "Mac app · reducer p99", before: "250 µs", after: "50 µs", observed: "≈10 µs", repo: "vapor-mac", prs: [12] },
] as const;

export function EssayRatchets({ dataset, onInspectRun }: { dataset: BuildlogDataset; onInspectRun: (key: string) => void }) {
  const commits = dataset.chapters.flatMap(chapter => chapter.commits);
  const observed = ratchets.filter(row => commits.some(commit => commit.repo === row.repo && commit.sha.startsWith(row.sha)));
  return <>
    {observed.length > 0 ? <div className="be-ratchet-wrap"><table className="be-ratchet-table"><caption>{observed.length} recorded improvements with tighter CI ceilings</caption><thead><tr><th scope="col">What CI measures</th><th scope="col">Earlier ceiling</th><th scope="col">Later ceiling</th><th scope="col">Measured result</th><th scope="col">Receipt</th></tr></thead><tbody>{observed.map(row => <tr key={row.id} data-ratchet={row.id}><th scope="row">{row.measure}</th><td>{row.before}</td><td><strong>{row.after}</strong><span className="be-limit-track" aria-hidden="true"><i style={{ width: parseFloat(row.after) / parseFloat(row.before) * 100 + "%" }} /><b style={{ left: parseFloat(row.observed.replace("≈", "")) / parseFloat(row.before) * 100 + "%" }} /></span></td><td>{row.observed}</td><td>{row.prs.map(pr => <a key={pr} href={`https://github.com/hraness/${row.repo}/pull/${pr}`} target="_blank" rel="noreferrer">#{pr} ↗</a>)}{dataset.ciExamples?.some(sample => sample.repo === row.repo && sample.mergeCommitSha === row.sha) &&
      <a className="be-run-link" href="#delivery-clock" onClick={() => onInspectRun(row.repo + "#" + row.prs.at(-1))}>Inspect CI timing ↑</a>}</td></tr>)}</tbody></table></div> : <p className="be-caption">This capture has no indexed receipts for these historical budget changes.</p>}
    <p className="be-caption">Each track runs from zero to the earlier CI limit. Green ends at the new limit. The tick marks the measured result.</p>
  </>;
}
