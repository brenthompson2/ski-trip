// Run with: node --test tests/todo-groups.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { todoGroupNames, groupTodos, filterRows, todoRows, guestsOfTodo, doneFor, isTodoDone } from "../js/lib/todos.js";
import { canonicalGroup } from "../js/lib/links.js";

const todos = [
  { id: "a", uid: "u1", text: "Tape", done: false, group: "Packing" },
  { id: "b", uid: "u2", text: "Book taxi", done: false, group: "Travel" },
  { id: "c", uid: "u1", text: "Socks", done: true, group: "packing" },
  { id: "d", uid: "u2", text: "Misc", done: false }, // older todo, no group field
  { id: "e", uid: "u1", text: "Sunscreen", done: false, group: "" },
];
const members = [
  { id: "u1", displayName: "Ann" },
  { id: "u2", displayName: "Ben" },
];

test("group names skip ungrouped todos and sort A to Z", () => {
  assert.deepEqual(todoGroupNames(todos), ["packing", "Packing", "Travel"]);
  assert.deepEqual(todoGroupNames([{ group: "" }, {}]), []);
});

test("sections keep group order and put ungrouped todos last", () => {
  assert.deepEqual(
    groupTodos(todos).map((g) => [g.group, g.items.map((t) => t.id)]),
    [["packing", ["c"]], ["Packing", ["a"]], ["Travel", ["b"]], ["", ["d", "e"]]]
  );
  assert.deepEqual(groupTodos([]), []);
});

test("group filter keeps the picked groups, or everything when none is picked", () => {
  const rows = todoRows(todos, members);
  assert.equal(rows.length, 5);
  assert.equal(rows.find((r) => r.id === "d").group, "");
  assert.deepEqual(filterRows(rows, { groups: ["Travel"] }).map((r) => r.id), ["b"]);
  assert.deepEqual(filterRows(rows, { groups: ["Travel", "Packing"] }).map((r) => r.id), ["a", "b"]);
  assert.equal(filterRows(rows, { groups: [] }).length, 5);
  assert.equal(filterRows(rows, {}).length, 5);
});

test("a todo with several guests is done only when each guest has ticked", () => {
  const shared = { uid: "u1", guestUids: ["u1", "u2"], doneUids: ["u1"], done: false };
  assert.deepEqual(guestsOfTodo(shared), ["u1", "u2"]);
  assert.equal(doneFor(shared, "u1"), true);
  assert.equal(doneFor(shared, "u2"), false);
  assert.equal(isTodoDone(shared), false);
  assert.equal(isTodoDone({ ...shared, doneUids: ["u1", "u2"] }), true);
});

test("older todos with no guest list belong to their author, and their done flag stands for them", () => {
  assert.deepEqual(guestsOfTodo({ uid: "u1" }), ["u1"]);
  assert.equal(isTodoDone({ uid: "u1", done: true }), true);
  assert.equal(isTodoDone({ uid: "u1", done: false }), false);
});

test("the person filter keeps todos where that person is a guest", () => {
  const withGuests = [
    { id: "x", uid: "u1", text: "Dinner", done: false, guestUids: ["u1", "u2"], doneUids: [] },
    { id: "y", uid: "u1", text: "Solo", done: false, guestUids: ["u1"], doneUids: [] },
  ];
  const rows = todoRows(withGuests, [{ id: "u1", displayName: "Ann" }, { id: "u2", displayName: "Ben" }]);
  assert.deepEqual(filterRows(rows, { uids: ["u2"] }).map((r) => r.id), ["x"]);
  assert.equal(rows.find((r) => r.id === "x").user, "Ann, Ben");
});

test("typed group reuses an existing spelling, ignoring case", () => {
  assert.equal(canonicalGroup("  packing  ", ["Packing", "Travel"]), "Packing");
  assert.equal(canonicalGroup("Car  hire", ["Packing"]), "Car hire");
});
