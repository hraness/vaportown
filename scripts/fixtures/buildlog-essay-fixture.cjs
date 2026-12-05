const { compileBuildlogDataset } = require('../../packages/domain/src/buildlog.ts');

// Synthetic browser-only evidence. This fixture never writes the public cache.
function createBuildlogEssayFixture() {
  const base = Date.parse('2026-12-04T12:00:00-04:00');
  const at = minutes => new Date(base + minutes * 60000).toISOString();
  const localAt = minutes => new Date(base + minutes * 60000 - 4 * 3600000).toISOString().replace(/Z$/, '-04:00');
  const repos = [
    { id: 'vapor', github: 'hraness/vapor', branch: 'main', role: 'Synthetic router work', layer: 'core', color: '#a54f2d' },
    { id: 'vaportown', github: 'hraness/vaportown', branch: 'main', role: 'Synthetic essay work', layer: 'web', color: '#2e6672' },
  ];
  const plans = [
    { provider: 'antigravity', start: 0, words: 24, tools: 12, returns: [[7, 120, 15], [8.5, 45, 5]] },
    { provider: 'antigravity', start: 30, words: 5, tools: 8, returns: [[55, 150, 30]] },
    { provider: 'codex', start: 65, words: 80, tools: 24, returns: [[75, 600, 100]] },
    { provider: 'codex', start: 95, words: 14, tools: 6, returns: [[99, 30, 5]] },
    { provider: 'claude', start: 130, words: 45, tools: 18, returns: [[148, 1050, 150]] },
    { provider: 'claude', start: 505, words: 8, tools: 15, returns: [[530, 220, 30]] },
  ];
  const commits = [], pullRequests = [], events = [];
  let receiptIndex = 0;
  plans.forEach((plan, promptIndex) => {
    const promptId = `${plan.provider}-synthetic-${promptIndex}`;
    const reports = [];
    const lastMerge = Math.max(...plan.returns.map(returned => returned[0]));
    for (const [merged, insertions, deletions] of plan.returns) {
      const repo = repos[receiptIndex % repos.length];
      const number = 900 + receiptIndex;
      const sha = (900 + receiptIndex).toString(16).padStart(40, '0');
      const url = `https://github.com/${repo.github}/pull/${number}`;
      const timestamp = localAt(merged - 1);
      commits.push({ repo: repo.id, sha, shortSha: sha.slice(0, 7), timestamp,
        timestampMs: Date.parse(timestamp), subject: `Synthetic ${plan.provider} return (#${number})`,
        prNumber: number, filesChanged: 2, insertions, deletions,
        commitUrl: `https://github.com/${repo.github}/commit/${sha}`, prUrl: url });
      pullRequests.push({ repo: repo.id, number, url, createdAt: at(plan.start + .5), mergedAt: at(merged),
        mergeCommitSha: sha, insertions, deletions, filesChanged: 2 });
      reports.push({ repo: repo.id, number, observedAtMs: Date.parse(at(lastMerge + .5)) });
      receiptIndex++;
    }
    events.push({ id: promptId, provider: plan.provider, sessionKey: `${plan.provider}-synthetic-session`,
      timestamp: at(plan.start), timestampMs: Date.parse(at(plan.start)), words: plan.words, chars: plan.words * 6,
      toolCalls: plan.tools, observedEndMs: Date.parse(at(lastMerge + 1.5)),
      turnDurationSec: (lastMerge + 1.5 - plan.start) * 60, reportedPullRequests: reports });
  });
  const quote = 'keep the observed clock visible';
  const chaptersFile = {
    schemaVersion: 1,
    meta: { title: 'Synthetic field notes', subtitle: 'A deterministic browser fixture',
      thesis: 'Keep observations next to the decisions they describe.', editorialVoice: 'Precise and measured', updatedAt: localAt(535) },
    chapters: [{ id: 'synthetic-wave', index: '01', title: 'A synthetic return from each source',
      strategy: 'Exercise the same public view with reproducible observations.',
      narrative: ['This browser fixture supplies known timing and size observations for all three providers.'],
      highlights: [], tags: ['synthetic'], commits: commits.map(({ repo, sha }) => ({ repo, sha })),
      prompts: [{ id: 'synthetic-quote', timestamp: localAt(0), sessionKey: events[0].sessionKey,
        quote, words: events[0].words, outcome: 'A trace that can be inspected.', habit: 'Name the observation' }],
      editor: 'Journey fixture', editedAt: localAt(535) }],
  };
  const sources = ['antigravity', 'codex', 'claude'].map(provider => ({ provider, status: 'recorded',
    promptCount: events.filter(event => event.provider === provider).length, sessionCount: 1 }));
  const result = compileBuildlogDataset(repos, commits, chaptersFile, 30, events, pullRequests, sources);
  if (result.errors.length || result.unsummarized.length) throw new Error('Invalid synthetic buildlog fixture.');
  return { dataset: result.dataset, quote };
}

module.exports = { createBuildlogEssayFixture };
