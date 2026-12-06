import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
// @ts-expect-error The engine's text-score entry is plain JavaScript.
import { check, generate, styleNames, evolve } from "vapor-music";
import { asLines, asScore, scoreFromAddress } from "../../apps/web/music/open/text.mjs";
import { musicDocument } from "../../apps/web/src/music-route.ts";

const styles = styleNames as string[];
// A score the composer wrote: any style, optionally crossed with another, any seed.
const written = fc
  .record({ style: fc.constantFrom(...styles), cross: fc.option(fc.constantFrom(...styles), { nil: undefined }), seed: fc.nat(1e6) })
  .map(({ style, cross, seed }) => generate({ style, with: cross === style ? undefined : cross, seed }) as string);
// Text shaped like a score, whether or not it means anything.
// A line that is only dots is a path instruction to a URL parser and means nothing in a score, so no score has one.
const word = fc.stringMatching(/^[A-Za-z0-9.:;=~,_+-]{1,24}$/).filter(text => !/^\.+$/.test(text));
const scene = fc.tuple(fc.stringMatching(/^[A-Z][A-Za-z0-9]{0,6}$/), word).map(([name, body]) => name + "=" + body);
const shaped = fc.array(fc.oneof(word, scene), { minLength: 1, maxLength: 8 }).map(lines => "v19." + lines.join("/"));

test("a written score is its own address: the URL parser leaves it as it is and the page reads it back", () => {
  fc.assert(
    fc.property(written, score => {
      const url = new URL("https://vapor.town/music/" + score);
      assert.equal(url.pathname, "/music/" + score);
      assert.equal(url.hash + url.search, "");
      assert.equal(scoreFromAddress(url.pathname, url.hash), score);
      assert.equal(musicDocument(url.pathname), "/music/");
    }),
    { numRuns: 60 },
  );
});

test("editing lines and link text are the same score", () => {
  fc.assert(fc.property(shaped, score => assert.deepEqual([asScore(asLines(score)), asScore('https://vapor.town/music/' + score + '?mix=lofi.citypop')], [score, score])));
  fc.assert(
    fc.property(written, fc.boolean(), (score, windows) => {
      const lines = asLines(score);
      assert.equal(asScore(windows ? lines.replace(/\n/g, "\r\n") : lines), score);
      assert.ok(lines.split("\n").every(line => line.length < 400), "no line of a scene is unreadably long");
      // Blank lines and trailing spaces are the editor's business, not the score's.
      assert.equal(asScore(lines.replace(/\n(?! )/g, " \n\n")), score);
      assert.deepEqual(check(asScore(lines)).warnings, []);
    }),
    { numRuns: 40 },
  );
});

test("a sharp typed as # is still part of the score", () => {
  fc.assert(
    fc.property(word, word, (before, after) => {
      const typed = "/music/v19.T/" + before + "#" + after;
      const url = new URL("https://vapor.town" + typed);
      assert.equal(scoreFromAddress(url.pathname, url.hash), ("v19.T/" + before + "#" + after).replace(/\/+$/, ""));
    }),
  );
});

test("every music path has at most one document, and the same one with or without a closing slash", () => {
  const segment = fc.stringMatching(/^[A-Za-z0-9.~_=:;,+-]{1,20}$/);
  fc.assert(
    fc.property(fc.array(segment, { maxLength: 5 }), fc.boolean(), (segments, slash) => {
      const path = "/music" + segments.map(part => "/" + part).join("");
      const document = musicDocument(path + (slash ? "/" : ""));
      if (segments.at(-1) !== "skill.md") assert.equal(document, musicDocument(path));   // a file has no closing slash
      const edition = /^v(\d{1,4})(?:\.|$)/.exec(segments[0] ?? "");
      if (!segments.length) assert.equal(document, "/music/");
      else if (edition && Number(edition[1]) >= 19) assert.equal(document, "/music/");
      else if (segments.length > 1) assert.equal(document, null);
      else if (segments[0] === "docs") assert.equal(document, "/music/docs/");
      else if (segments[0] === "transfer") assert.equal(document, "/music/transfer/");
      else if (segments[0] === "skill.md") assert.equal(document, slash ? "/music/legacy/" : "/music/skill.md");
      else assert.equal(document, "/music/legacy/");
    }),
  );
  fc.assert(fc.property(fc.string(), path => assert.equal(musicDocument(path) === null || path === "/music" || path.startsWith("/music/"), true)));
});

test("a score autoplay has extended is still a clean address", () => {
  fc.assert(
    fc.asyncProperty(written, fc.nat(1e6), fc.integer({ min: 1, max: 3 }), async (score, seed, steps) => {
      let text = score;
      for (let i = 0; i < steps; i++) text = (await evolve(text, { seed: seed + i })).text;
      assert.equal(new URL("https://vapor.town/music/" + text).pathname, "/music/" + text);
      assert.equal(asScore(asLines(text)), text);
      assert.deepEqual(check(text).warnings, []);
    }),
    { numRuns: 25 },
  );
});
