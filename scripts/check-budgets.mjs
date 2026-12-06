#!/usr/bin/env node
/**
 * Code-enforced performance & bundle-size budget gate for vaportown/vaportown.
 * Reads `budgets.json`, measures built artifacts + critical microbenchmarks,
 * writes a Markdown summary table to `$GITHUB_STEP_SUMMARY` (when set),
 * prints ratchet hints when headroom > 20%, and exits non-zero on regression.
 */
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import {
  CANONICAL_VAPOR_ICON_PARAMS,
  renderVaporIcon,
} from '../apps/web/src/lib/vapor-icon.ts';
import {
  SEA_STATE_PRESETS,
  evaluateSeascapeState,
} from '../packages/mockups/src/webgl/seascape-sim.ts';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const budgetConfig = JSON.parse(readFileSync(resolve(ROOT, 'budgets.json'), 'utf8'));
const budgets = budgetConfig.budgets;
const ratchetRatio = budgetConfig.ratchetHeadroomRatio ?? 0.2;

function findAsset(dir, regex) {
  if (!existsSync(dir)) return null;
  const match = readdirSync(dir).find((f) => regex.test(f));
  return match ? resolve(dir, match) : null;
}

function gzipKb(filePath) {
  const buf = readFileSync(filePath);
  return Number((gzipSync(buf, { level: 9 }).length / 1024).toFixed(2));
}

function rawKb(filePath) {
  return Number((statSync(filePath).size / 1024).toFixed(2));
}

function measureIconP99Us() {
  // Warmup JIT
  for (let i = 0; i < 40; i++) renderVaporIcon(CANONICAL_VAPOR_ICON_PARAMS);
  let bestP99 = Infinity;
  for (let batch = 0; batch < 3; batch++) {
    const samples = [];
    for (let i = 0; i < 200; i++) {
      const t0 = performance.now();
      renderVaporIcon(CANONICAL_VAPOR_ICON_PARAMS);
      samples.push((performance.now() - t0) * 1000);
    }
    samples.sort((a, b) => a - b);
    const p99 = samples[Math.floor(samples.length * 0.99)];
    if (p99 < bestP99) bestP99 = p99;
  }
  return Number(bestP99.toFixed(1));
}

function measureSeascapeSimP99Us() {
  const samplePlace = { latitudeDeg: 59.91, longitudeDeg: 10.75, utcOffsetMinutes: 60 };
  const sampleWeather = {
    cloudCover: 0.75,
    fogAmount: 0.1,
    rainAmount: 0.45,
    snowAmount: 0,
    stormActivity: 0.2,
    windSpeedMps: 6.2,
    windDirXZ: [0.6, 0.8],
    label: 'Rain',
  };
  for (let i = 0; i < 80; i++) {
    evaluateSeascapeState((i * 1.3) % 24, i * 0.5, 'auto', i % 2 === 0 ? {} : { place: samplePlace, localWeather: sampleWeather });
  }
  const presets = SEA_STATE_PRESETS.map((p) => p.id);
  let bestP99 = Infinity;
  for (let batch = 0; batch < 3; batch++) {
    const samples = [];
    for (let i = 0; i < 300; i++) {
      const hour = (i * 0.08) % 24;
      const preset = presets[i % presets.length];
      const env = i % 2 === 0 ? {} : { place: samplePlace, localWeather: sampleWeather };
      const t0 = performance.now();
      evaluateSeascapeState(hour, i * 0.016, preset, env);
      samples.push((performance.now() - t0) * 1000);
    }
    samples.sort((a, b) => a - b);
    const p99 = samples[Math.floor(samples.length * 0.99)];
    if (p99 < bestP99) bestP99 = p99;
  }
  return Number(bestP99.toFixed(1));
}

const assetsDir = resolve(ROOT, 'apps/web/dist/client/assets');
const workerFile = resolve(ROOT, 'apps/web/dist/vaportown/worker.js');
const indexJs = findAsset(assetsDir, /^index-.*\.js$/);
const webglJs = findAsset(assetsDir, /^StageWebGL-.*\.js$/);
const islandLifeJs = findAsset(assetsDir, /^island-life-.*\.js$/);
const precipitationJs = findAsset(assetsDir, /^precipitation-.*\.js$/);
const indexCss = findAsset(assetsDir, /^index-.*\.css$/);
const foundationCss = resolve(ROOT, 'apps/web/dist/client/styles/vapor-foundation.css');

if (!indexJs || !webglJs || !islandLifeJs || !precipitationJs || !indexCss || !existsSync(foundationCss) || !existsSync(workerFile)) {
  console.error('check-budgets: built artifacts missing. Run `npm run build` first.');
  process.exit(1);
}

const measured = {
  client_index_gzip_kb: gzipKb(indexJs),
  webgl_chunk_gzip_kb: gzipKb(webglJs),
  island_life_chunk_gzip_kb: gzipKb(islandLifeJs),
  precipitation_chunk_gzip_kb: gzipKb(precipitationJs),
  worker_bundle_kb: rawKb(workerFile),
  css_gzip_kb: Number((gzipKb(indexCss) + gzipKb(foundationCss)).toFixed(2)),
  vapor_icon_p99_us: measureIconP99Us(),
  seascape_sim_p99_us: measureSeascapeSimP99Us(),
};

const rows = [];
const failures = [];
const ratchets = [];

for (const [key, spec] of Object.entries(budgets)) {
  const actual = measured[key];
  const ok = actual <= spec.max;
  const headroom = (spec.max - actual) / spec.max;
  const status = !ok
    ? 'FAIL'
    : headroom >= ratchetRatio
      ? 'RATCHET'
      : 'OK';

  if (!ok) {
    failures.push(`${key}: ${actual} ${spec.unit} > budget ${spec.max} ${spec.unit}`);
  } else if (headroom >= ratchetRatio) {
    const suggested = Number((actual * 1.12).toFixed(1));
    ratchets.push(
      `${key}: ${actual} ${spec.unit} (${Math.round(headroom * 100)}% below ${spec.max} ${spec.unit} — consider ratcheting max -> ${suggested})`,
    );
  }

  rows.push(
    `| \`${key}\` | **${actual} ${spec.unit}** | ${spec.max} ${spec.unit} | ${spec.goal} ${spec.unit} | ${status} |`,
  );
}

const md = [
  '### Performance & Bundle Budgets (`vaportown`)',
  '',
  '| Metric | Actual | Max Budget | Burn-Down Goal | Status |',
  '| :--- | ---: | ---: | ---: | :---: |',
  ...rows,
  '',
];

if (ratchets.length > 0) {
  md.push('**Ratchet opportunities (>20% headroom):**');
  for (const r of ratchets) md.push(`- ${r}`);
  md.push('');
}

console.log(md.join('\n'));

if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${md.join('\n')}\n`, 'utf8');
}

if (failures.length > 0) {
  console.error('BUDGET CHECK FAILED:');
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
