import { test } from "node:test";
import assert from "node:assert/strict";
import { statusOf, statusCounts, filterExcursions } from "../js/lib/excursions.js";

const list = [
  { id: "a", status: "Booked", uid: "u1", guestUids: ["u1", "u2"] },
  { id: "b", status: "Idea", uid: "u2", guestUids: ["u2"] },
  { id: "c", uid: "u3" }, // no status, no guests: reads as Idea, guest is the author
  { id: "d", status: "Canceled", uid: "u1", guestUids: ["u1"] },
];

test("a missing or unknown status reads as Idea", () => {
  assert.equal(statusOf({}), "Idea");
  assert.equal(statusOf({ status: "Maybe" }), "Idea");
  assert.equal(statusOf({ status: "Done" }), "Done");
});

test("status counts cover all five statuses, zero included", () => {
  assert.deepEqual(statusCounts(list), { Idea: 2, Planned: 0, Booked: 1, Canceled: 1, Done: 0 });
});

test("an empty filter shows everything", () => {
  assert.equal(filterExcursions(list).length, 4);
});

test("guest chips match any chosen guest", () => {
  assert.deepEqual(filterExcursions(list, { guests: ["u2"] }).map((e) => e.id), ["a", "b"]);
});

test("status chips match any chosen status, and the two filters combine", () => {
  assert.deepEqual(filterExcursions(list, { statuses: ["Idea", "Booked"] }).map((e) => e.id), ["a", "b", "c"]);
  assert.deepEqual(filterExcursions(list, { guests: ["u1"], statuses: ["Booked"] }).map((e) => e.id), ["a"]);
});
