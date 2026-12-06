import { useMemo, useState } from "react";
import type { BuildlogDataset } from "@vaportown/contracts";
import { computeRatchetTrackGeometry, resolveBuildlogFoundations } from "@vaportown/domain";
import type { BuildlogFoundationLayerId } from "@vaportown/domain";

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

export function EssayRatchets({ dataset, onInspectRun, onInspectWave }: {
  dataset: BuildlogDataset;
  onInspectRun: (key: string) => void;
  onInspectWave: (chapterId: string) => void;
}) {
  const [selectedLayerId, setSelectedLayerId] = useState<BuildlogFoundationLayerId>("types");
  const foundations = useMemo(() => resolveBuildlogFoundations(dataset), [dataset]);
  const currentIndex = Math.max(0, foundations.layers.findIndex(item => item.id === selectedLayerId));
  const layer = foundations.layers[currentIndex]!;
  return <>
    <p className="be-foundation-intro">Agents move quickly across {dataset.stats.totalRepos} repositories, so each check matches the failure class it prevents while keeping local tests under seconds and parallel Linux CI under a minute. When an audit or bug fix lands, the check or bound tightens in git so later commits inherit the constraint.</p>

    <div className="be-stack-layout">
      <div className="be-stack-picker" role="group" aria-label="Choose a verification layer">
        {foundations.layers.map(item => <button type="button" key={item.id} data-layer-id={item.id} aria-pressed={item.id === layer.id} aria-controls="foundation-detail" onClick={() => setSelectedLayerId(item.id)}>
          <span className="be-wave-index">{item.index}</span>
          <span className="be-stack-title">
            <strong>{item.name}</strong>
            <small>{item.scope}{item.payoffs.length > 0 ? ` · ${item.payoffs.length} ${item.payoffs.length === 1 ? "payoff" : "payoffs"}` : ""}</small>
            <span className="be-stack-funnel" aria-hidden="true"><i style={{ width: `${item.surfacePct}%` }} /></span>
          </span>
        </button>)}
      </div>

      <div className="be-stack-detail" id="foundation-detail" data-layer-id={layer.id} tabIndex={-1}>
        <div className="be-chapter-meta">
          <span>LAYER {layer.index} · {layer.scope}</span>
          <div className="be-wave-stepper">
            <button type="button" aria-label="Previous verification layer" disabled={currentIndex <= 0} onClick={() => setSelectedLayerId(foundations.layers[currentIndex - 1]!.id)}>←</button>
            <button type="button" aria-label="Next verification layer" disabled={currentIndex >= foundations.layers.length - 1} onClick={() => setSelectedLayerId(foundations.layers[currentIndex + 1]!.id)}>→</button>
          </div>
        </div>
        <h3>{layer.headline}</h3>
        <p className="be-strategy">{layer.approach}</p>
        <dl className="be-layer-facts">
          <div><dt>Tools</dt><dd>{layer.tools}</dd></div>
          <div><dt>Scope &amp; exclusions</dt><dd>{layer.boundary}</dd></div>
        </dl>
        {layer.payoffs.length > 0 ? <div className="be-layer-payoffs">
          <span className="be-kicker">RECORDED PAYOFFS IN THIS CAPTURE</span>
          <ul className="be-payoff-list" aria-label={`Payoffs in ${layer.name}`}>
            {layer.payoffs.map(payoff => <li key={payoff.id} data-payoff={payoff.id}>
              <div><strong>{payoff.label}</strong><p>{payoff.detail}</p></div>
              <div className="be-payoff-links">
                <a href="#chronicle-detail" data-chapter-id={payoff.chapterId} onClick={() => onInspectWave(payoff.chapterId)}>Wave {payoff.chapterIndex} ↑</a>
                <a href={payoff.receiptUrl} target="_blank" rel="noreferrer">{payoff.receiptBadge} ↗</a>
              </div>
            </li>)}
          </ul>
        </div> : <p className="be-caption">This capture has no indexed receipts mapped to this verification layer.</p>}
      </div>
    </div>

    <div className="be-ratchet-mechanic">
      <div className="be-ratchet-subhead">
        <h3>How improvements lock in as one-way ratchets</h3>
        <span>{foundations.ratchets.length > 0 ? `${foundations.ratchets.length} CI bounds tightened in this capture` : "Code-enforced bounds"}</span>
      </div>
      <ol className="be-ratchet-steps" aria-label="How an audit or fix becomes a CI ratchet">
        {foundations.loop.map(step => <li key={step.index}>
          <span>{step.index}</span>
          <strong>{step.label}</strong>
          <p>{step.detail}</p>
        </li>)}
      </ol>
    </div>

    {foundations.ratchets.length > 0 ? <div className="be-ratchet-wrap"><table className="be-ratchet-table"><caption>{foundations.ratchets.length} recorded improvements with tighter CI ceilings and throughput floors</caption><thead><tr><th scope="col">What CI measures</th><th scope="col">Earlier bound</th><th scope="col">Ratcheted bound</th><th scope="col">Measured result</th><th scope="col">Receipt</th></tr></thead><tbody>{foundations.ratchets.map(row => {
      const geometry = computeRatchetTrackGeometry(row);
      return <tr key={row.id} data-ratchet={row.id} data-direction={row.direction}>
        <th scope="row"><span>{row.measure}</span><small className="be-ratchet-how">{row.mechanism}</small></th>
        <td>{row.before}</td>
        <td><strong>{row.after}</strong><span className="be-limit-track" aria-hidden="true"><i style={{ left: `${geometry.leftPct}%`, width: `${geometry.widthPct}%` }} /><b style={{ left: `${geometry.tickPct}%` }} /></span></td>
        <td>{row.observed}</td>
        <td className="be-ratchet-receipts">{row.prs.map(pr => <a key={pr} href={`https://github.com/vaportown/${row.repo}/pull/${pr}`} target="_blank" rel="noreferrer">#{pr} ↗</a>)}{row.ciExampleKey &&
          <a className="be-run-link" href="#delivery-clock" onClick={() => onInspectRun(row.ciExampleKey!)}>Inspect CI timing ↑</a>}</td>
      </tr>;
    })}</tbody></table></div> : <p className="be-caption">This capture has no indexed receipts for these historical budget changes.</p>}
    <p className="be-caption">Green marks the passing zone (below a ceiling or above a throughput floor), and the tick marks the measured result. Beating a bound by &gt;20% prints a CI ratchet hint; shared Linux runner jitter is calibrated upward when evidence requires it (such as vapor_icon_p99_us in vaportown #45).</p>
  </>;
}
