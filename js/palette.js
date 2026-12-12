// Trip palettes. The trip's `palette` field picks the colors for everyone on the trip; a missing or unknown
// value falls back to Alpine. The colors themselves are in css/styles.css (data-palette on the root element).

export const PALETTES = [
  { id: "alpine", label: "Alpine" },
  { id: "passport", label: "Passport" },
  { id: "lagoon", label: "Lagoon" },
  { id: "orchid", label: "Orchid" },
  { id: "graphite", label: "Graphite" },
  { id: "terracotta", label: "Terracotta" },
  { id: "sage", label: "Sage" },
  { id: "rosewood", label: "Rosewood" },
];

export const DEFAULT_PALETTE = "alpine";

// The palette id to use for a stored value: the value itself when it is a known palette, otherwise Alpine.
export function paletteOf(value) {
  return PALETTES.some((p) => p.id === value) ? value : DEFAULT_PALETTE;
}

// Sets the palette on the page. Calling it again switches the whole app at once.
export function applyPalette(value) {
  document.documentElement.dataset.palette = paletteOf(value);
  paintFavicon();
}

// The browser tab can't read the page's variables, so the favicon is built from the palette's colours.
// assets/logo-mark.svg uses the Alpine values; they are swapped for this palette's values.
const ALPINE_FAVICON = { action: "#1769d1", tint: "#e1ebf6", fill: "#0b2a4a" };
let faviconSource = null;

function readVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function paintFavicon() {
  const colors = { action: readVar("--action"), tint: readVar("--brand-tint"), fill: readVar("--brand-fill") };
  if (!colors.action || !colors.tint || !colors.fill) return;
  faviconSource = faviconSource || fetch("assets/logo-mark.svg").then((r) => r.text());
  faviconSource.then((svg) => {
    const painted = svg
      .replaceAll(ALPINE_FAVICON.action, colors.action)
      .replaceAll(ALPINE_FAVICON.tint, colors.tint)
      .replaceAll(ALPINE_FAVICON.fill, colors.fill);
    let link = document.querySelector('link[rel="icon"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.append(link);
    }
    link.type = "image/svg+xml";
    link.href = "data:image/svg+xml," + encodeURIComponent(painted);
  }).catch(() => {});
}
