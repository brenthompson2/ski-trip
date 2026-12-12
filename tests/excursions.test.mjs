import { test } from "node:test";
import assert from "node:assert/strict";
import { statusOf, statusCounts, filterExcursions, excursionSpan } from "../js/lib/excursions.js";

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

test("a timed excursion sits at its own clock time in its own zone", () => {
  const s = excursionSpan({ startLocal: "2027-02-04T10:30", endLocal: "2027-02-04T13:00", tz: "Asia/Tokyo" }, "UTC");
  assert.equal(s.start, Date.parse("2027-02-04T01:30:00Z"));
  assert.equal(s.end, Date.parse("2027-02-04T04:00:00Z"));
});

test("a date-only excursion starts at 09:00 in the trip zone when it has no zone of its own", () => {
  const s = excursionSpan({ startLocal: "2027-02-04", tz: "" }, "America/New_York");
  assert.equal(s.start, Date.parse("2027-02-04T14:00:00Z"));
  assert.equal(s.end, undefined);
});
