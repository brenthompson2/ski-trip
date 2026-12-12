// Run with: node --test tests/todos.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  guestsOfTodo, doneFor, isTodoDone, sortTodos, todoRows, todoGroupNames, groupTodos, filterRows, sortRows,
} from "../js/lib/todos.js";

const members = [{ id: "u1", displayName: "Brendan" }, { id: "u2", displayName: "Filip" }];

test("a todo's guests come from guestUids, or fall back to its author", () => {
  assert.deepEqual(guestsOfTodo({ guestUids: ["u2"], uid: "u1" }), ["u2"]);
  assert.deepEqual(guestsOfTodo({ uid: "u1" }), ["u1"]);
  assert.deepEqual(guestsOfTodo({}), []);
});

test("an older todo's done flag stands for its author", () => {
  assert.equal(doneFor({ uid: "u1", done: true }, "u1"), true);
  assert.equal(doneFor({ doneUids: ["u1"] }, "u2"), false);
  assert.equal(doneFor({ doneUids: ["u2"] }, "u2"), true);
});

test("a todo is done only when every guest has ticked it", () => {
  assert.equal(isTodoDone({ guestUids: ["u1", "u2"], doneUids: ["u1"] }), false);
  assert.equal(isTodoDone({ guestUids: ["u1", "u2"], doneUids: ["u1", "u2"] }), true);
  assert.equal(isTodoDone({ guestUids: [], uid: "" }), false);
});

test("open todos come first, then by due date, undated last, then by text", () => {
  const todos = [
    { text: "b", dueDate: "", guestUids: ["u1"], doneUids: [] },
    { text: "done", dueDate: "2027-01-01", guestUids: ["u1"], doneUids: ["u1"] },
    { text: "late", dueDate: "2027-03-01", guestUids: ["u1"], doneUids: [] },
    { text: "early", dueDate: "2027-02-01", guestUids: ["u1"], doneUids: [] },
    { text: "a", dueDate: "", guestUids: ["u1"], doneUids: [] },
  ];
  assert.deepEqual(sortTodos(todos).map((t) => t.text), ["early", "late", "a", "b", "done"]);
});

test("todo rows keep only guests still in the trip, and drop todos with none left", () => {
  const todos = [
    { id: "t1", uid: "u1", text: "Pack", guestUids: ["u1", "gone"], doneUids: ["u1"], group: "Gear" },
    { id: "t2", uid: "gone", text: "Orphan", guestUids: ["gone"] },
  ];
  const [row, ...rest] = todoRows(todos, members);
  assert.equal(rest.length, 0);
  assert.deepEqual(row.guestUids, ["u1"]);
  assert.deepEqual(row.guests, [{ uid: "u1", name: "Brendan", done: true }]);
  assert.equal(row.user, "Brendan");
  assert.equal(row.group, "Gear");
  assert.equal(row.done, true);
});

test("groups are sorted, with ungrouped todos last", () => {
  const rows = [
    { text: "x", group: "Gear" },
    { text: "y", group: "" },
    { text: "z", group: "Food" },
  ];
  assert.deepEqual(todoGroupNames(rows), ["Food", "Gear"]);
  assert.deepEqual(groupTodos(rows).map((g) => g.group), ["Food", "Gear", ""]);
});

test("filters combine name, status, guest and group", () => {
  const rows = todoRows(
    [
      { id: "a", uid: "u1", text: "Buy snacks", guestUids: ["u1"], doneUids: ["u1"], group: "Food" },
      { id: "b", uid: "u2", text: "Book lessons", guestUids: ["u2"], doneUids: [], group: "Gear" },
    ],
    members
  );
  assert.deepEqual(filterRows(rows, { name: "SNACK" }).map((r) => r.id), ["a"]);
  assert.deepEqual(filterRows(rows, { status: "open" }).map((r) => r.id), ["b"]);
  assert.deepEqual(filterRows(rows, { status: "done" }).map((r) => r.id), ["a"]);
  assert.deepEqual(filterRows(rows, { uids: ["u2"] }).map((r) => r.id), ["b"]);
  assert.deepEqual(filterRows(rows, { groups: ["Gear"] }).map((r) => r.id), ["b"]);
  assert.equal(filterRows(rows).length, 2);
});

test("columns sort by done, text, user and due date; undated todos stay last either way", () => {
  const rows = todoRows(
    [
      { id: "1", uid: "u2", text: "B", guestUids: ["u2"], doneUids: ["u2"], dueDate: "" },
      { id: "2", uid: "u1", text: "A", guestUids: ["u1"], doneUids: [], dueDate: "2027-03-01" },
      { id: "3", uid: "u1", text: "C", guestUids: ["u1"], doneUids: [], dueDate: "2027-02-01" },
    ],
    members
  );
  assert.deepEqual(sortRows(rows, "done", "asc").map((r) => r.id), ["2", "3", "1"]);
  assert.deepEqual(sortRows(rows, "text", "desc").map((r) => r.id), ["3", "1", "2"]);
  assert.deepEqual(sortRows(rows, "user", "asc").map((r) => r.id), ["2", "3", "1"]);
  assert.deepEqual(sortRows(rows, "dueDate", "asc").map((r) => r.id), ["3", "2", "1"]);
  assert.deepEqual(sortRows(rows, "dueDate", "desc").map((r) => r.id), ["2", "3", "1"]);
});
