// CI completion order can differ from Git order. The production concurrency group can also
// replace pending runs. A late trigger can carry forward current main only with its own CI result.
import { appendFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export async function productionSource({ repository, triggerSha, event, api }) {
  const main = (await api("/git/ref/heads/main")).object?.sha;
  if (!/^[0-9a-f]{40}$/.test(main ?? "") || !/^[0-9a-f]{40}$/.test(triggerSha)) {
    throw new Error("Invalid production revision");
  }
  if (event === "workflow_run" && triggerSha === main) return main;
  const runs = (await api(`/actions/workflows/ci.yml/runs?branch=main&head_sha=${main}&per_page=100`)).workflow_runs;
  const run = runs.find(r => r.head_sha === main && r.head_branch === "main" &&
    r.head_repository?.full_name === repository && ["push", "workflow_dispatch"].includes(r.event));
  return run?.status === "completed" && run.conclusion === "success" ? main : "";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repository = process.env.GITHUB_REPOSITORY;
  const api = async path => {
    const response = await fetch(`https://api.github.com/repos/${repository}${path}`, {
      headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: "application/vnd.github+json" },
      redirect: "error",
    });
    if (!response.ok) throw new Error(`Production source lookup failed (HTTP ${response.status})`);
    return response.json();
  };
  const sha = await productionSource({ repository, triggerSha: process.env.TRIGGER_SHA, event: process.env.GITHUB_EVENT_NAME, api });
  await appendFile(process.env.GITHUB_OUTPUT, `sha=${sha}\n`);
  console.log(sha ? `Selected qualified main ${sha}` : "Current main awaits its own successful CI");
}
