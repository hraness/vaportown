import assert from "node:assert/strict";
import {test} from "node:test";
import {matchingChoices} from "../src/search-select.ts";

const choice = (label: string, group = "") => ({label, group});
const labels = (items: ReturnType<typeof choice>[]) => items.map(item => item.label);

test("typeahead ranks exact, prefix, substring, and gapped matches in order", () => {
  const items = ["City pulse", "Popping", "City pop", "Pop", "Press on play"].map(name => choice(name));
  assert.deepEqual(labels(matchingChoices(items, "pop")), ["Pop", "Popping", "City pop", "Press on play"]);
  assert.deepEqual(labels(matchingChoices(items, "ctyp")), ["City pulse", "City pop"]);
  assert.deepEqual(matchingChoices(items, "unheard"), []);
  assert.deepEqual(matchingChoices(items, " "), items);
});

test("typeahead matches accented words and optgroups and preserves duplicate choices", () => {
  const dark = choice("Café noir", "Dark"), light = choice("Café noir", "Light");
  const options = [dark, light];
  assert.deepEqual(matchingChoices(options, "cafe"), options);
  assert.deepEqual(matchingChoices(options, "light cafe"), [light]);
  assert.deepEqual(matchingChoices(options, "cfnr"), options);
});
