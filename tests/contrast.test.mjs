// Text contrast in every palette and both themes. Reads the colour tokens from css/styles.css, applies the
// blocks in file order (as the browser cascade does for these selectors), and checks each text pair meets
// WCAG AA for normal text (4.5:1). Covers the text the Overview, Guests, Packing, Excursions and Timeline use.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../css/styles.css", import.meta.url), "utf8");

// Every `selector { ... }` block whose body sets colour tokens, in file order.
const blocks = [];
for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
  const selector = m[1].replace(/\/\*[\s\S]*?\*\//g, "").trim();
  if (!selector.startsWith(":root")) continue;
  const vars = {};
  for (const v of m[2].matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) vars[v[1]] = v[2];
  if (Object.keys(vars).length) blocks.push({ selector, vars });
}

// Does a :root selector apply for this palette and theme?
function applies(selector, palette, theme) {
  const parts = selector.split(",").map((s) => s.trim());
  return parts.some((s) => {
    const p = s.match(/data-palette="([a-z]+)"/);
    const t = s.match(/data-theme="dark"/);
    if (p && p[1] !== palette) return false;
    if (!p && palette !== "alpine" && s === ":root") return true; // plain :root applies to alpine only
    if (!p && palette !== "alpine") return false;
    if (t && theme !== "dark") return false;
    return true;
  });
}

function tokensFor(palette, theme) {
  const out = {};
  for (const b of blocks) if (applies(b.selector, palette, theme)) Object.assign(out, b.vars);
  return out;
}

const luminance = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// Text colour on background, by token name.
const PAIRS = [
  ["ink", "surface"], ["ink", "bg"], ["ink", "track"],
  ["muted", "surface"], ["muted", "bg"],
  ["ink-2", "surface"],
  ["brand-text", "surface"], ["brand-text", "brand-tint"], ["brand-text", "bg"],
  ["on-brand", "brand-fill"],
  ["on-action", "action"],
  ["support-text", "support-tint"], ["support-text", "surface"],
  ["accent-text", "accent-tint"], ["accent-text", "surface"], ["accent-text", "danger-bg"],
  ["excursion-text", "excursion-tint"],
];

// Icons and borders need 3:1 (WCAG 1.4.11), not the text ratio. The red icon buttons use the accent itself.
const UI_PAIRS = [
  ["accent", "surface"],
];

const PALETTES = [...new Set(["alpine", ...blocks.flatMap((b) => [...b.selector.matchAll(/data-palette="([a-z]+)"/g)].map((m) => m[1]))])];

test("every palette and theme reads its text at 4.5:1 or better", () => {
  const failures = [];
  for (const palette of PALETTES) {
    for (const theme of ["light", "dark"]) {
      const t = tokensFor(palette, theme);
      for (const [fg, bg] of PAIRS) {
        if (!t[fg] || !t[bg]) continue;
        const ratio = contrast(t[fg], t[bg]);
        if (ratio < 4.5) failures.push(`${palette}/${theme}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
      }
    }
  }
  assert.deepEqual(failures, []);
});

test("icons and borders read at 3:1 or better in every palette and theme", () => {
  const failures = [];
  for (const palette of PALETTES) {
    for (const theme of ["light", "dark"]) {
      const t = tokensFor(palette, theme);
      for (const [fg, bg] of UI_PAIRS) {
        if (!t[fg] || !t[bg]) continue;
        const ratio = contrast(t[fg], t[bg]);
        if (ratio < 3) failures.push(`${palette}/${theme}: ${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
      }
    }
  }
  assert.deepEqual(failures, []);
});
