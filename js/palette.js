// Trip palettes. The trip's `palette` field picks the colours for everyone on the trip; a missing or unknown
// value falls back to Alpine. The colours themselves are in css/styles.css (data-palette on the root element).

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
}
