import assert from "node:assert/strict";
import test from "node:test";
import { wrapPrompt } from "../src/webgl/prompt-layout.js";

const monospace = (text: string) => Array.from(text).length;

test("the menu bar composer preserves hard breaks and wraps without truncating words", () => {
  assert.deepEqual(wrapPrompt("Run checks before merging\n\nThen report.", 13, monospace), [
    "Run checks", "before", "merging", "", "Then report.",
  ]);
  assert.deepEqual(wrapPrompt("folder/very-long-path", 8, monospace), [
    "folder/v", "ery-long", "-path",
  ]);
  assert.deepEqual(wrapPrompt("hello there", 5, monospace), ["hello", "there"]);
  assert.deepEqual(wrapPrompt("hello\n", 10, monospace), ["hello", ""]);
  assert.deepEqual(wrapPrompt("🍎🍐🍋", 2, monospace), ["🍎🍐", "🍋"]);
});
