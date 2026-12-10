// Traveler helpers shared by Overview and Guests. Avatar colours are the only colours in the app that
// are not theme tokens: they identify people, not the theme (see the handoff).

// A stable pastel colour per traveler, so their avatar keeps its colour.
export function avatarStyle(id) {
  const hue = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0);
  return { background: `hsl(${hue} 70% 88%)`, color: `hsl(${hue} 40% 25%)` };
}

// Up to two capital letters from a display name, or "?" when there is no name.
export function initials(name) {
  return (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}
