import assert from "node:assert/strict";
import { test } from "node:test";
import { Texture } from "three";
import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";
import { buildMacBookPro } from "../src/webgl/macbook-geometry.ts";

test("keyboard labels wait for OpenMono and a late font cannot paint a disposed keyboard", async t => {
  const ready = Promise.withResolvers<void>();
  const requests: string[] = [];
  const labels: string[] = [];
  const noop = () => {};
  const gradient = () => ({ addColorStop: noop });
  const context = {
    beginPath: noop, closePath: noop, fillRect: noop, fill: noop, stroke: noop,
    quadraticCurveTo: noop, lineTo: noop, moveTo: noop, arc: noop,
    createLinearGradient: gradient, createRadialGradient: gradient,
    font: "",
    fillText(text: string) {
      assert.ok(this.font.endsWith(VAPOR_FONT_FAMILY), this.font);
      labels.push(text);
    },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "document");
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: () => ({ getContext: () => context }),
      fonts: { load(font: string) { requests.push(font); return ready.promise; } },
    },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "document", original);
    else Reflect.deleteProperty(globalThis, "document");
  });

  const screen = new Texture();
  const mounted = buildMacBookPro(screen, "dark");
  t.after(() => { mounted.dispose(); screen.dispose(); });
  const removed = buildMacBookPro(screen, "light");
  removed.dispose();
  assert.deepEqual(labels, []);
  assert.deepEqual(requests, Array(2).fill(`400 22px ${VAPOR_FONT_FAMILY}`));
  ready.resolve();
  await ready.promise;
  assert.equal(labels.filter(label => label === "A").length, 1);
});
