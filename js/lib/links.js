// Link helpers: URL safety, search, and groups. Only http and https links become hrefs.
export function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch {
    return "";
  }
}

// The host of a web link without "www.", so a reader sees where it goes. Empty for anything else.
export function domainOf(value) {
  const url = safeUrl(value);
  return url ? new URL(url).hostname.replace(/^www\./, "") : "";
}

// True when the link's name, description or domain contains the query (case-insensitive). Empty query matches all.
export function matchesLink(link, query) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (link.name + " " + (link.description || "") + " " + domainOf(link.url)).toLowerCase().includes(q);
}

// Distinct group names in use, sorted A to Z.
export function groupNames(links) {
  return [...new Set(links.map((l) => l.group))].sort((a, b) => a.localeCompare(b));
}

// Tidy a typed group name. If an existing group matches ignoring case, reuse its spelling.
export function canonicalGroup(input, existing) {
  const tidy = input.trim().replace(/\s+/g, " ");
  const match = existing.find((g) => g.toLowerCase() === tidy.toLowerCase());
  return match || tidy;
}

// Sections for the links that match the query; groups with no matches are dropped.
export function groupLinks(links, query) {
  return groupNames(links)
    .map((group) => ({
      group,
      items: links.filter((l) => l.group === group && matchesLink(l, query)),
    }))
    .filter((g) => g.items.length);
}
