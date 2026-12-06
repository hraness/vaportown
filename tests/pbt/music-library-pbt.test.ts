import assert from "node:assert/strict";
import { test } from "node:test";
import fc from "fast-check";
// @ts-expect-error The engine's text-score entry is plain JavaScript.
import { check } from "vapor-music";
import { historyLimit, linkTitle, listeningHistory, renameScore, scoreSketch } from "../../apps/web/music/open/library-state.mjs";
import { scoreFromAddress } from "../../apps/web/music/open/text.mjs";

class Storage {
  data = new Map<string, string>();
  writes = 0;
  get length() { return this.data.size; }
  key(index: number) { return [...this.data.keys()][index]; }
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, value); this.writes++; }
  removeItem(key: string) { this.data.delete(key); }
}
const score = "v19.First/tempo=99/lead:epiano/A=chords:Dm;lead:1--3/form=A";
const fixture = check(score);

test("a renamed score has the same notes and round-trips through the address bar", () => {
  fc.assert(fc.property(fc.string(), input => {
    const name = linkTitle(input);
    if (!name) {
      assert.throws(() => renameScore(score, input), RangeError);
      return;
    }
    const text = renameScore(score, input), url = new URL("/music/" + text, "https://vapor.town");
    assert.equal(url.search + url.hash, "");
    assert.equal(scoreFromAddress(url.pathname, url.hash), text);
    assert.equal(check(text).track.title, name);
    assert.equal(text.slice(text.indexOf("/")), score.slice(score.indexOf("/")));
  }));
  const named = check(renameScore(score, "Café #2 / ?"));
  assert.equal(named.track.title, "Cafe 2");
  assert.deepEqual(named.performance.events, fixture.performance.events);
  assert.equal(renameScore("v19.Bad/??/x/x", "Still here"), "v19.Still-here/??/x/x");
});

test("listening, growth and renaming keep one replayable row and one thumbnail across reloads", () => {
  const store = new Storage(), shelf = listeningHistory(store, () => 10);
  shelf.select(score, fixture.track, fixture.performance, "Club × Dub");
  assert.equal(shelf.rows().length, 0);
  assert.equal(shelf.heard(), true);
  const first = shelf.rows()[0];
  assert.equal(shelf.heard(), false);
  assert.equal(store.writes, 1);
  const extended = score.replace("form=A", "B=A;lead:4-5-/form=A.B"), after = check(extended);
  shelf.revise(extended, after.track, after.performance);
  const {score: renamed} = shelf.rename("Late take");
  const reopened = listeningHistory(store);
  assert.equal(reopened.select(renamed, check(renamed).track, after.performance), "Club × Dub");
  reopened.heard();
  const [latest] = reopened.rows();
  assert.equal(reopened.rows().length, 1);
  assert.equal(latest.text, renamed);
  assert.equal(latest.title, "Late take");
  assert.equal(latest.seconds, after.performance.seconds);
  assert.deepEqual(latest.sketch, first.sketch);
  assert.equal(latest.code, first.code);
});

test("different tabs can rename, listen to and extend the same generation independently", () => {
  const store = new Storage();
  const a = listeningHistory(store, () => 10), b = listeningHistory(store, () => 20);
  a.select(score, fixture.track, fixture.performance);
  a.heard();
  b.select(score, fixture.track, fixture.performance);
  b.heard();
  a.rename("After hours");
  const extended = score.replace("form=A", "B=A;lead:4-5-/form=A.B");
  const next = check(extended);
  b.revise(extended, next.track, next.performance);
  a.rename("After midnight");
  const later = listeningHistory(store, () => 30);
  later.select(score, fixture.track, fixture.performance);
  later.heard();
  const [heard] = later.rows();
  assert.equal(heard.text, renameScore(extended, "After midnight"));
  assert.equal(heard.seconds, next.performance.seconds);
  assert.equal(heard.at, 30);
  assert.equal(heard.title, "After midnight");
});

test("different generations sharing a title survive alternating tabs and the history caps its own storage", () => {
  const store = new Storage();
  store.setItem("musicbox.revision.old", "legacy");
  store.setItem("vapor-music.heard.v1.v19/invalid", "{bad");
  store.setItem("vapor-music.heard.v1.v19/invalid2", '{"text": "v19/invalid", "at": 1}');
  let now = 0;
  const tabs = [listeningHistory(store, () => ++now), listeningHistory(store, () => ++now)];
  for (let seed = 0; seed <= historyLimit; seed++) {
    const tab = tabs[seed % 2];
    tab.select(score + "/seed=" + seed, fixture.track, fixture.performance);
    tab.heard();
  }
  assert.equal(tabs[0].rows().length, historyLimit);
  assert.equal(store.length, historyLimit + 3);
  assert.match(tabs[1].rows()[0].text, new RegExp("/seed=" + historyLimit + "$"));
  assert.ok(!tabs[0].rows().some((row: {text: string}) => row.text.endsWith("/seed=0")));
  assert.equal(store.getItem("musicbox.revision.old"), "legacy");
});

test("read-only or disabled storage still keeps this tab's plays and edits", () => {
  class Full extends Storage { override setItem() { throw new Error("quota"); } }
  for (const storage of [new Full(), undefined]) {
    const lib = listeningHistory(storage);
    lib.select(score, fixture.track, fixture.performance);
    lib.heard();
    lib.rename("New name");
    assert.equal(lib.rows()[0].title, "New name");
    assert.equal(lib.persistent, false);
  }
});

test("the history miniature preserves rests, pitch order and sustained notes in the first two bars", () => {
  const sketch = scoreSketch({
    events: [{t: 10, d: 1, pitch: 60, section: 0}, {t: 12, d: .25, pitch: 72, section: 0}],
    sections: [{beatsPerBar: 4, tempo: 120}],
  });
  assert.deepEqual(sketch.slice(0, 6), Array(6).fill(1));
  assert.deepEqual(sketch.slice(6, 12), Array(6).fill(0));
  assert.deepEqual(sketch.slice(12, 14), [2048, 2048]);
  assert.deepEqual(sketch.slice(14), Array(10).fill(0));
});
