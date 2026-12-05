const { compileBuildlogDataset } = require('../../packages/domain/src/buildlog.ts');

// Synthetic browser-only evidence. This fixture never writes the public cache.
function createBuildlogEssayFixture() {
  const base = Date.parse('2026-12-04T12:00:00-04:00');
  const at = minutes => new Date(base + minutes * 60000).toISOString();
  const localAt = minutes => new Date(base + minutes * 60000 - 4 * 3600000).toISOString().replace(/Z$/, '-04:00');
  const repos = [
    { id: 'vapor', github: 'vaportown/vapor', branch: 'main', role: 'Synthetic router work', layer: 'core', color: '#a54f2d' },
    { id: 'vaportown', github: 'vaportown/vaportown', branch: 'main', role: 'Synthetic essay work', layer: 'web', color: '#2e6672' },
  ];
  const plans = [
    { provider: 'antigravity', start: 0, words: 24, tools: 12, returns: [[7, 120, 15], [8.5, 45, 5]] },
    { provider: 'antigravity', start: 30, words: 5, tools: 8, returns: [[55, 150, 30]] },
    { provider: 'codex', start: 65, opened: 60, words: 80, tools: 24, returns: [[75, 600, 100]] },
    { provider: 'codex', start: 95, words: 14, tools: 6, returns: [[99, 30, 5]] },
    { provider: 'claude', start: 130, words: 45, tools: 18, returns: [[148, 1050, 150]] },
    // The final return crosses local midnight so the hourly view has a second date.
    { provider: 'claude', start: 705, words: 8, tools: 15, returns: [[730, 220, 30]] },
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
      pullRequests.push({ repo: repo.id, number, url, createdAt: at(plan.opened ?? plan.start + .5), mergedAt: at(merged),
        mergeCommitSha: sha, insertions, deletions, filesChanged: 2 });
      reports.push({ repo: repo.id, number, observedAtMs: Date.parse(at(merged + .5)) });
      receiptIndex++;
    }
    events.push({ id: promptId, provider: plan.provider, sessionKey: `${plan.provider}-synthetic-session`,
      timestamp: at(plan.start), timestampMs: Date.parse(at(plan.start)), words: plan.words, chars: plan.words * 6,
      toolCalls: plan.tools, observedEndMs: Date.parse(at(lastMerge + 1.5)),
      turnDurationSec: (lastMerge + 1.5 - plan.start) * 60, reportedPullRequests: reports });
  });
  const quote = 'keep the observed clock visible';
  const secondQuote = 'keep the current ceiling';
  const firstWave = commits.slice(0, 3), secondWave = commits.slice(3);
  const highlight = commit => ({ label: `Inspect ${commit.repo} receipt`,
    detail: 'A deterministic public-shaped receipt used only by this browser fixture.',
    repo: commit.repo, sha: commit.sha, prNumber: commit.prNumber });
  const chaptersFile = {
    schemaVersion: 1,
    meta: { title: 'Synthetic field notes', subtitle: 'A deterministic browser fixture',
      thesis: 'Keep observations next to the decisions they describe.', editorialVoice: 'Precise and measured', updatedAt: localAt(735) },
    habits: [
      { id: 'principles-before-ceremony', title: 'Name the observation', metric: 'Synthetic boundary',
        summary: 'Make the intended observation explicit before delegating the change.', quotes: [quote] },
      { id: 'two-word-ratchet', title: 'Keep the measured ceiling', metric: 'Synthetic ratchet',
        summary: 'Retain the current limit while checking another known return.', quotes: [secondQuote] },
    ],
    chapters: [{ id: 'synthetic-wave', index: '01', title: 'Set a reproducible boundary',
      strategy: 'Exercise the same public view with known observations.',
      narrative: ['The first synthetic wave pairs two instructions with three public-shaped receipts. It supports chapter, quote, and ledger selection through the real view.'],
      highlights: [highlight(firstWave[0])], tags: ['synthetic', 'boundary'],
      commits: firstWave.map(({ repo, sha }) => ({ repo, sha })),
      prompts: [{ id: 'synthetic-quote', timestamp: localAt(0), sessionKey: events[0].sessionKey,
        quote, words: events[0].words, outcome: 'A trace that can be inspected.', habit: 'Name the observation' },
      { id: 'synthetic-second-quote', timestamp: localAt(30), sessionKey: events[1].sessionKey,
        quote: secondQuote, words: events[1].words, outcome: 'A limit retained during another return.', habit: 'Retain the limit' }],
      editor: 'Journey fixture', editedAt: localAt(735) },
    { id: 'synthetic-next-wave', index: '02', title: 'Inspect another provider return',
      strategy: 'Keep the same evidence controls when the source changes.',
      narrative: ['The second synthetic wave includes Codex and future Claude observations. Its receipts stay separate from the first wave while provider comparisons use their shared scales.'],
      highlights: [highlight(secondWave[0])], tags: ['synthetic', 'provider'],
      commits: secondWave.map(({ repo, sha }) => ({ repo, sha })),
      prompts: [], editor: 'Journey fixture', editedAt: localAt(735) }],
  };
  const sources = ['antigravity', 'codex', 'claude'].map(provider => ({ provider, status: 'recorded',
    promptCount: events.filter(event => event.provider === provider).length, sessionCount: 1 }));
  const result = compileBuildlogDataset(repos, commits, chaptersFile, 30, events, pullRequests, sources);
  if (result.errors.length || result.unsummarized.length) throw new Error('Invalid synthetic buildlog fixture.');
  return { dataset: result.dataset, quote, secondQuote };
}

module.exports = { createBuildlogEssayFixture };
