import { SearchSelect } from "@vaportown/ui/SearchSelect";
import { useMemo } from "react";
import type { BuildlogCiExample, BuildlogDataset } from "@vaportown/contracts";
import { analyzeBuildlogCycles } from "@vaportown/domain";
import type { BuildlogCycleStage, BuildlogCycleTrace, BuildlogEssayAnalysis } from "@vaportown/domain";


const stageLabels: Readonly<Record<BuildlogCycleStage, string>> = {
  requestToOpen: "Request → PR opened", openToMerge: "Opened → merged", mergeToReport: "Merged → reported",
};
const stages = Object.keys(stageLabels) as BuildlogCycleStage[];
const prKey = (repo: string, pr: number) => repo + "#" + pr;
function elapsed(ms: number) {
  const seconds = Math.round(Math.round(ms) / 1000);
  const minutes = Math.floor(seconds / 60), rest = seconds % 60;
  return minutes ? `${minutes}m${rest ? " " + rest + "s" : ""}` : seconds + "s";
}
const duration = (minutes: number | null) => minutes === null ? "—" : elapsed(minutes * 60_000);
const timeOfDay = (ms: number, offset: number) => new Date(ms + offset * 60_000).toISOString().slice(11, 19);

function CheckClock({ sample }: { sample: BuildlogCiExample }) {
  const jobs = [...sample.jobs].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt) || a.id - b.id);
  const merge = Date.parse(sample.mergedAt);
  const zero = Math.min(Date.parse(sample.runCreatedAt), ...jobs.map(job => Date.parse(job.createdAt)));
  const end = Math.max(merge, ...jobs.map(job => Date.parse(job.completedAt)));
  const position = (time: number) => 100 * (time - zero) / Math.max(1, end - zero);
  const lastEnd = Math.max(...jobs.map(job => Date.parse(job.completedAt)));
  const lastNames = jobs.filter(job => Date.parse(job.completedAt) === lastEnd).map(job => job.name).join(" and ");
  const summedRuntime = jobs.reduce((sum, job) => sum + Date.parse(job.completedAt) - Date.parse(job.startedAt), 0);
  const runUrl = `https://github.com/vaportown/${sample.repo}/actions/runs/${sample.runId}`;
  return <figure className="be-check-clock" aria-label="Workflow jobs on one elapsed clock">
    <div className="be-check-title"><h4>{sample.runName} · {elapsed(lastEnd - Date.parse(sample.runCreatedAt))} to the last job</h4><a href={runUrl + "/attempts/" + sample.runAttempt} target="_blank" rel="noreferrer">GitHub run ↗</a></div>
    <div className="be-check-scale"><span>Job</span><span>0s <b>{elapsed(end - zero)}</b></span><span>Runtime</span></div>
    {jobs.map(job => {
      const created = position(Date.parse(job.createdAt)), started = position(Date.parse(job.startedAt)), finished = position(Date.parse(job.completedAt));
      const timing = `From the start of this clock: created +${elapsed(Date.parse(job.createdAt) - zero)}, started +${elapsed(Date.parse(job.startedAt) - zero)}, finished +${elapsed(Date.parse(job.completedAt) - zero)}. The PR merged at +${elapsed(merge - zero)}.`;
      return <div className="be-ci-job" data-job-id={job.id} key={job.id}><a href={runUrl + "/job/" + job.id} target="_blank" rel="noreferrer">{job.name}</a>
        <div className="be-ci-track" role="img" aria-label={timing} title={timing}><i style={{ left: created + "%", width: (started - created) + "%" }} />
          <b style={{ left: started + "%", width: (finished - started) + "%" }} /><em style={{ left: position(merge) + "%" }} /></div>
        <strong>{elapsed(Date.parse(job.completedAt) - Date.parse(job.startedAt))}</strong></div>;
    })}
    <figcaption><span className="be-before-job">Created → started</span> <span className="be-running-job">Running</span> <span className="be-merge-mark">PR merged</span>
      {lastNames && <p>{elapsed(summedRuntime)} of summed job runtime. {lastNames} finished last, {elapsed(Math.abs(merge - lastEnd))} {lastEnd <= merge ? "before" : "after"} merge.
      {sample.skippedJobs.length > 0 && <> {sample.skippedJobs.length} {sample.skippedJobs.length === 1 ? "job skipped" : "jobs skipped"}.</>} Jobs can overlap. Time before a job starts can include prerequisites and runner waits.</p>}</figcaption>
  </figure>;
}

function CaseClock({ trace, sample, offset }: { trace: BuildlogCycleTrace | undefined; sample: BuildlogCiExample | undefined; offset: number }) {
  const pull = trace?.delivery.pullRequest;
  const open = trace?.openMs ?? (sample ? Date.parse(sample.openedAt) : null);
  const merge = trace?.mergeMs ?? (sample ? Date.parse(sample.mergedAt) : null);
  const stamps = [
    { key: "request", label: "Human request", ms: trace?.requestMs ?? null },
    { key: "open", label: "PR opened", ms: open },
    { key: "merge", label: "PR merged", ms: merge },
    { key: "report", label: "Agent reported", ms: trace?.reportMs ?? null },
    { key: "next", label: "Next captured request", ms: trace?.nextRequestMs ?? null },
  ].sort((a, b) => (a.ms ?? Infinity) - (b.ms ?? Infinity));
  const repo = pull?.repo ?? sample?.repo, pr = pull?.number ?? sample?.number;
  return <div className="be-case-clock">
    <ol aria-label="Recorded events in chronological order">{stamps.map(stamp => <li key={stamp.key} data-step={stamp.key}>
      <span>{stamp.label}</span>{stamp.ms === null ? <strong className="be-no-stamp">Unobserved</strong> :
        <time dateTime={new Date(stamp.ms).toISOString()}>{timeOfDay(stamp.ms, offset)}</time>}</li>)}</ol>
    <p className="be-cycle-note">{trace && trace.openMs < trace.requestMs && <>The PR was already open when this request arrived. </>}
      {!trace && <>This PR has no uniquely linked human turn in the capture. </>}
      {repo && pr && <a href={pull?.url ?? `https://github.com/vaportown/${repo}/pull/${pr}`} target="_blank" rel="noreferrer">View {repo} #{pr} ↗</a>}</p>
    {sample ? <CheckClock sample={sample} /> : <p className="be-cycle-note">This capture has no job-level timing for this PR.</p>}
  </div>;
}

export function EssayCycle({ analysis, dataset, offset, choice, setChoice }: { analysis: BuildlogEssayAnalysis; dataset: BuildlogDataset; offset: number; choice: string; setChoice: (key: string) => void }) {
  const cycle = useMemo(() => analyzeBuildlogCycles(analysis), [analysis]);
  const samples = dataset.ciExamples ?? [];
  const options = useMemo(() => {
    const byKey = new Map<string, { trace?: BuildlogCycleTrace; sample?: BuildlogCiExample }>();
    for (const sample of samples) byKey.set(prKey(sample.repo, sample.number), { sample });
    for (const trace of cycle.traces) {
      const pull = trace.delivery.pullRequest, key = prKey(pull.repo, pull.number);
      byKey.set(key, { ...byKey.get(key), trace });
    }
    return byKey;
  }, [cycle, samples]);
  const defaultKey = [...options].find(([, value]) => value.sample && value.trace)?.[0] ?? options.keys().next().value ?? "";
  const selected = options.has(choice) ? choice : defaultKey;
  const active = options.get(selected);
  const caseKeys = [...options.keys()];
  const caseIndex = caseKeys.indexOf(selected);
  const cap = Math.max(1, ...stages.map(stage => cycle.stages[stage].p90 ?? 0));
  const common = cycle.stages.requestToReport.count;
  return <section className="be-section be-shell" id="cycle">
    <div className="be-story-heading"><h2>Where did the delivery time go?</h2><span>Request · review · merge · feedback</span></div>
    <div className="be-cycle-grid">
      <figure className="be-cycle-stages"><h3>The path to a reported merge</h3>
        <div className="be-stage-row be-stage-head"><span>Elapsed interval</span><span /><span>Median</span><span>90th pct.</span></div>
        {stages.map(key => {
          const reading = cycle.stages[key];
          return <div className="be-stage-row" key={key} data-stage={key} data-n={reading.count}><span>{stageLabels[key]}</span>
            <div className="be-stage-track" aria-hidden="true">{reading.p90 !== null && reading.median !== null && <><i style={{ width: 100 * reading.p90 / cap + "%" }} /><b style={{ width: 100 * reading.median / cap + "%" }} /></>}</div>
            <strong>{duration(reading.median)}</strong><span>{duration(reading.p90)}</span></div>;
        })}
        <figcaption>{common ? <>For <strong>{cycle.longestStageCounts.requestToOpen} of {common} PRs</strong>, the longest interval was before the PR opened. That time can include coding, local checks and waits.</> : "This capture has no complete request-to-report intervals in order."}
          {cycle.alreadyOpen > 0 && <> {cycle.alreadyOpen} {cycle.alreadyOpen === 1 ? "PR was" : "PRs were"} already open and {cycle.alreadyOpen === 1 ? "is" : "are"} shown separately in the individual traces.</>}</figcaption>
      </figure>
      <div className="be-feedback"><h3>The human feedback loop</h3>
        <dl><div data-loop="reportToNext"><dt>Last report → next prompt</dt><dd>{duration(cycle.feedback.reportToNext.median)}</dd></div>
          <div data-loop="requestToNext"><dt>Request → next prompt</dt><dd>{duration(cycle.feedback.requestToNext.median)}</dd></div></dl>
        <p>Median across {cycle.feedbackPairs} of {cycle.linkedTurns} linked turns with a subsequent request after the last report in the same conversation. The clock includes any time spent elsewhere.</p>
      </div>
    </div>
    <p className="be-ooda">In the OODA loop, a returned result gives the operator something to observe. An audit frames the options, the next instruction picks one, and the agents act. The record shows when reports and requests arrived. It gives no separate duration for orientation or decision.</p>
    {active && <div className="be-cycle-case" id="delivery-clock" tabIndex={-1}><div className="be-case-selector"><label>Inspect a delivery<SearchSelect aria-label="Delivery to inspect" value={selected} onChange={event => setChoice(event.target.value)}>
      {[...options].map(([id, item]) => <option key={id} value={id}>{id}{item.sample ? " · recorded CI jobs" : ""}{item.trace && item.trace.openMs < item.trace.requestMs ? " · already open" : ""}</option>)}
    </SearchSelect></label><div className="be-wave-stepper">
      <button type="button" aria-label="Previous delivery" disabled={caseIndex <= 0} onClick={() => setChoice(caseKeys[caseIndex - 1]!)}>←</button>
      <button type="button" aria-label="Next delivery" disabled={caseIndex >= caseKeys.length - 1} onClick={() => setChoice(caseKeys[caseIndex + 1]!)}>→</button>
    </div></div>
      <CaseClock trace={active.trace} sample={active.sample} offset={offset} />
    </div>}
  </section>;
}
