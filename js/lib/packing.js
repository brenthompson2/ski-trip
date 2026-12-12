// Packing: one list per person. An item belongs to one person's list (`uid`) and is packed when `done` is set.
// Its packed state uses the todo helpers: the list's owner is the only guest on an item.
import { isTodoDone } from "./todos.js";

export const OTHER = "Other";

// An item's category, or "Other" when none was given.
export const categoryOf = (item) => (item.category || "").trim() || OTHER;

// The items on one person's list, or on every list when uid is "all".
export const listOf = (items, uid) => (uid === "all" ? items : items.filter((i) => i.uid === uid));

// How much of a list is packed.
export function progressOf(items) {
  const total = items.length;
  const done = items.filter(isTodoDone).length;
  return { done, total, left: total - done, pct: total ? Math.round((done / total) * 100) : 0 };
}

// Categories in use, A to Z, with "Other" last.
export function categoryNames(items) {
  return [...new Set(items.map(categoryOf))].sort((a, b) => (a === OTHER) - (b === OTHER) || a.localeCompare(b));
}

// Sections in category order: [{ category, items }].
export function groupByCategory(items) {
  return categoryNames(items).map((category) => ({ category, items: items.filter((i) => categoryOf(i) === category) }));
}

// Keep the items in the chosen categories. An empty choice keeps everything.
export function filterByCategory(items, categories) {
  return categories.length ? items.filter((i) => categories.includes(categoryOf(i))) : items;
}
