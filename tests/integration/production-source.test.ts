import test from "node:test";
import assert from "node:assert/strict";
import { productionSource } from "../../scripts/production-source.mjs";

test("out-of-order CI completion can only promote qualified current main", async () => {
  const main = "b".repeat(40), older = "a".repeat(40), repository = "vaportown/vaportown";
  const green = {head_sha: main, head_branch: "main", head_repository: {full_name:repository}, event:"push", status:"completed", conclusion:"success"};
  function select(triggerSha: string, runs: unknown[], head = main, event = "workflow_run") {
    return productionSource({repository,triggerSha,event,api: async (path:string) => {
      if (path === "/git/ref/heads/main") return {object: {sha: head}};
      assert.equal(path, `/actions/workflows/ci.yml/runs?branch=main&head_sha=${main}&per_page=100`);
      return {workflow_runs:runs};
    }});
  }
  assert.equal(await select(main, []),main);
  assert.equal(await select(main, [green], main, "workflow_dispatch"), main);
  for (const run of [{...green,status:"in_progress"}, {...green,conclusion:"failure"}]) {
    assert.equal(await select(main,[run],main,"workflow_dispatch"),"");
  }
  assert.equal(await select(older, [green]),main);
  for (const override of [{status:"in_progress"}, {conclusion:"failure"}, {head_sha:older}, {event:"pull_request"}, {head_branch:"test"}, {head_repository:{full_name:"other/repo"}}]) {
    assert.equal(await select(older,[{...green,...override}]),"");
  }
  assert.equal(await select(older,[{...green,status:"in_progress"},green]),"");
  assert.equal(await select(older,[]),"");
  await assert.rejects(() => select(older, [], "invalid"), /Invalid production revision/);
});
