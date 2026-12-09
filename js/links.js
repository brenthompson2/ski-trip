// Link helpers: URL safety, search, and grouping. Only http and https links become hrefs.
export function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

// True when the link's name or description contains the query (case-insensitive). Empty query matches all.
export function matchesLink(link, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (link.name + " " + (link.description || "")).toLowerCase().includes(q);
}

// Sections in the order of the fixed group list; groups with no matching links are dropped.
export function groupLinks(links, groups, query) {
  return groups
    .map((group) => ({
      group,
      items: links.filter((l) => l.group === group && matchesLink(l, query)),
    }))
    .filter((g) => g.items.length);
}
