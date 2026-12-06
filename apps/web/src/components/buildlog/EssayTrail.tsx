import { memo } from "react";
import type { BuildlogOperatorTelemetry, BuildlogChapter } from "@vaportown/contracts";
import { formatBuildlogFuel, summarizeBuildlogTrail } from "@vaportown/domain";
import { duration, number } from "./essay";
import { tokenNumber } from "./EssayTokens";

export const EssayTrail = memo(function EssayTrail({ operator, chapters }: { operator?: BuildlogOperatorTelemetry | undefined; chapters: readonly BuildlogChapter[] }) {
  if (!operator?.trail) return <p className="be-caption">Trail has no indexed measurements for this capture.</p>;
  const { total, waves } = summarizeBuildlogTrail(operator.trail, chapters, operator.attribution);
  return <section className="be-trail" aria-labelledby="fuel">
    <h3 id="fuel">Fuel for captured work</h3>
    <p className="be-flow-total" data-trail-fuel>{formatBuildlogFuel(total.microfuel)} <small>F · at reference API prices</small></p>
    <p>Trail matched <strong>{number(total.exchanges)} of {number(operator.events.length)} turns</strong> to the local index.
      It could price {number(total.pricedCalls)} of {number(total.calls)} usage records.
      One fuel (F) equals one cent at standard token prices. Unpriced records contribute to coverage.</p>
    <details className="be-trail-details"><summary>Inspect fuel by delivery wave</summary>
      <div className="be-token-table-wrap" tabIndex={0} role="region" aria-label="Fuel per delivery wave"><table className="be-token-table">
        <caption>Turns with verified PRs in one wave are counted together. Other captured work includes unlinked and cross-wave turns.</caption>
        <thead><tr><th scope="col">Work</th><th scope="col">Turns</th><th scope="col">Observed tokens</th><th scope="col">Fuel</th><th scope="col">Priced / observed</th><th scope="col">Tool time</th></tr></thead>
        <tbody>{waves.map(row => <tr key={row.title}>
          <th scope="row">{row.title}</th><td>{number(row.exchanges)}</td><td>{tokenNumber(row.tokenRecords ? row.inputTokens + row.outputTokens : null)}</td>
          <td>{formatBuildlogFuel(row.microfuel)}</td><td>{number(row.pricedCalls)} / {number(row.calls)}</td>
          <td>{row.timedTools ? duration(row.toolMs / 60000) : "—"}</td>
        </tr>)}</tbody></table></div>
      <p className="be-caption">Tool time sums {number(total.timedTools)} paired intervals across {number(total.toolCalls)} observed parent tool calls.
        Parallel calls can overlap. Usage includes {number(total.workerCalls)} worker records with an explicit parent-turn link.
        The historical token census below also includes workers linked by earlier capture methods.</p>
      <p className="be-caption">Price basis <code>{operator.trail.basis}</code>. <a href="https://github.com/vaportown/vapor-trail">Vapor Trail ↗</a></p>
    </details>
  </section>;
});
