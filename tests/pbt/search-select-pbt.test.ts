import assert from "node:assert/strict";
import {test} from "node:test";
import fc from "fast-check";
import {matchingChoices} from "../../packages/ui/src/search-select.ts";

const text = fc.array(fc.constantFrom("a", "b", "c", " "), {maxLength: 12}).map(chars => chars.join(""));

test("fuzzy filtering returns precisely the available ordered-letter matches, preserving duplicate rows", () => {
  fc.assert(fc.property(fc.array(text), text, (labels, query) => {
    const choices = labels.map((label, index) => ({label, index, group: ""}));
    const pattern = new RegExp(query.replaceAll(" ", "").split("").join(".*"));
    const expected = choices.filter(choice => pattern.test(choice.label));
    const actual = matchingChoices(choices, query);
    assert.deepEqual(actual.map(row => row.index).sort((a, b) => a - b), expected.map(row => row.index));
    assert.deepEqual(matchingChoices(choices, query.toUpperCase()), actual);
    if (!query.trim()) assert.deepEqual(actual, choices);
  }));
});
