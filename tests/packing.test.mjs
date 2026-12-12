import { test } from "node:test";
import assert from "node:assert/strict";
import { categoryOf, listOf, progressOf, categoryNames, groupByCategory, filterByCategory } from "../js/lib/packing.js";
import { isTodoDone } from "../js/lib/todos.js";

const items = [
  { id: "a", uid: "u1", text: "Socks", category: "Clothes", done: true },
  { id: "b", uid: "u1", text: "Goggles", category: "Gear", done: false },
  { id: "c", uid: "u2", text: "Passport", category: "", done: false },
  { id: "d", uid: "u2", text: "Jacket", category: "Clothes", done: false },
];

test("an item with no category is Other", () => {
  assert.equal(categoryOf({ category: "" }), "Other");
  assert.equal(categoryOf({ category: "  " }), "Other");
  assert.equal(categoryOf({ category: "Gear" }), "Gear");
});

test("the packed state of an item is the todo done state of its owner", () => {
  assert.equal(isTodoDone(items[0]), true);
  assert.equal(isTodoDone(items[1]), false);
});

test("a list is one person's items, or every item for all", () => {
  assert.deepEqual(listOf(items, "u1").map((i) => i.id), ["a", "b"]);
  assert.equal(listOf(items, "all").length, 4);
});

test("progress counts the packed items on a list", () => {
  assert.deepEqual(progressOf(listOf(items, "u1")), { done: 1, total: 2, left: 1, pct: 50 });
  assert.deepEqual(progressOf([]), { done: 0, total: 0, left: 0, pct: 0 });
});

test("categories are A to Z with Other last", () => {
  assert.deepEqual(categoryNames(items), ["Clothes", "Gear", "Other"]);
});

test("items group by category in that order", () => {
  const groups = groupByCategory(items);
  assert.deepEqual(groups.map((g) => g.category), ["Clothes", "Gear", "Other"]);
  assert.deepEqual(groups[0].items.map((i) => i.id), ["a", "d"]);
});

test("a category filter keeps only the chosen categories; none keeps all", () => {
  assert.equal(filterByCategory(items, []).length, 4);
  assert.deepEqual(filterByCategory(items, ["Gear", "Other"]).map((i) => i.id), ["b", "c"]);
});
