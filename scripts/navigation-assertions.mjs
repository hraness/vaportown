import assert from "node:assert/strict";
import { inspectPage } from "@hraness/ra";

// This runs in the browser. Measure every visible text node, including text whose
// ink is indistinguishable from its background; painted-delta checks can miss it.
export function overlayTextProblems(root) {
  const rgba = value => {
    const parts = value.match(/[\d.]+/g)?.map(Number);
    if (!parts || parts.length < 3) throw new Error(`Unsupported CSS color: ${value}`);
    return [parts[0], parts[1], parts[2], parts[3] ?? 1];
  };
  const over = (ink, paper) => [
    ...ink.slice(0, 3).map((value, index) => value * ink[3] + paper[index] * (1 - ink[3])),
    1,
  ];
  const luminance = color => color.slice(0, 3).map(value => {
    const unit = value / 255;
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const problems = [];
  let checked = 0;
  let minimum = 21;

  function inspect(element, text, bounds, pseudo) {
    if (!text.trim() || element.closest('[aria-hidden="true"], .ui-sr-only, script, style')) return;
    let visible = { left: Math.max(0, bounds.left), top: Math.max(0, bounds.top),
      right: Math.min(innerWidth, bounds.right), bottom: Math.min(innerHeight, bounds.bottom) };
    const ancestry = [];
    for (let parent = element; parent; parent = parent.parentElement) {
      ancestry.unshift(parent);
      const style = getComputedStyle(parent);
      if (style.display === "none" || style.visibility !== "visible" || Number(style.opacity) === 0) return;
      if (/(auto|scroll|hidden|clip)/.test(`${style.overflowX} ${style.overflowY}`)) {
        const clip = parent.getBoundingClientRect();
        visible = { left: Math.max(visible.left, clip.left), top: Math.max(visible.top, clip.top),
          right: Math.min(visible.right, clip.right), bottom: Math.min(visible.bottom, clip.bottom) };
      }
    }
    if (visible.right - visible.left < 2 || visible.bottom - visible.top < 2) return;
    let background = [255, 255, 255, 1];
    let opacity = 1;
    for (const parent of ancestry) {
      const style = getComputedStyle(parent);
      opacity *= Number(style.opacity);
      const color = rgba(style.backgroundColor);
      background = over([color[0], color[1], color[2], color[3] * opacity], background);
    }
    const style = getComputedStyle(element, pseudo);
    const color = rgba(style.color);
    const foreground = over([color[0], color[1], color[2], color[3] * opacity], background);
    const a = luminance(foreground);
    const b = luminance(background);
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const large = parseFloat(style.fontSize) >= 24 ||
      (parseFloat(style.fontSize) >= 18.66 && parseInt(style.fontWeight, 10) >= 700);
    const needs = large ? 3 : 4.5;
    checked += 1;
    minimum = Math.min(minimum, ratio);
    if (ratio + 0.01 < needs) problems.push({ text: text.trim(), ratio: +ratio.toFixed(2), needs,
      foreground: foreground.slice(0, 3), background: background.slice(0, 3) });
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const bounds of range.getClientRects()) inspect(parent, node.textContent ?? "", bounds);
  }
  for (const input of root.querySelectorAll("input, textarea")) {
    inspect(input, input.value || input.placeholder || "", input.getBoundingClientRect(),
      input.value ? undefined : "::placeholder");
  }
  return { checked, minimum: +minimum.toFixed(2), problems };
}

export async function assertReadableOverlay(locator) {
  const result = await locator.evaluate(overlayTextProblems);
  assert.ok(result.checked > 0, "Overlay has no visible text to verify.");
  assert.deepEqual(result.problems, [], "Visible overlay text fails WCAG AA contrast.");
  return result;
}

export async function assertVerticalAlignment(page, scope = null) {
  await page.evaluate(() => document.fonts.ready);
  const inspection = await page.evaluate(inspectPage, {
    scope,
    touch: false,
    tapTarget: 24,
    scroll: false,
    scripts: false,
  });
  const offCenter = inspection.findings.filter(finding => finding.kind === "off-center");
  assert.deepEqual(offCenter, [], "Elements are vertically misaligned.");
  return offCenter;
}

export async function assertViewport(page, locator) {
  await page.evaluate(() => document.fonts.ready);
  const selector = await locator.evaluate((el, attr) => {
    el.setAttribute(attr, "1");
    return `[${attr}="1"]`;
  }, "data-ra-viewport-scope");
  try {
    await assertVerticalAlignment(page, selector);
  } finally {
    await locator.evaluate((el, attr) => el.removeAttribute(attr), "data-ra-viewport-scope").catch(() => {});
  }
  const problems = await locator.evaluate(root => {
    const box = root.getBoundingClientRect();
    const issues = [];
    if (box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) {
      issues.push(`Overlay is outside viewport: ${JSON.stringify(box.toJSON())}`);
    }
    if (root.scrollWidth > root.clientWidth + 1) {
      const overflowing = Array.from(root.querySelectorAll("*"))
        .filter(element => element.scrollWidth > element.clientWidth + 1)
        .slice(0, 5).map(element => ({
          element: `${element.tagName.toLowerCase()}.${element.className}`,
          text: element.textContent?.trim().slice(0, 120),
          width: element.clientWidth, scrollWidth: element.scrollWidth,
        }));
      issues.push(`Overlay overflows horizontally: ${JSON.stringify(overflowing)}`);
    }
    if (document.documentElement.scrollWidth > innerWidth + 1) issues.push("Page overflows horizontally.");
    return issues;
  });
  assert.deepEqual(problems, [], "Navigation geometry is unusable.");
}
