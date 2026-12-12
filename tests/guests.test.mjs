import { test } from "node:test";
import assert from "node:assert/strict";
import { tripDays, guestSpan, arrivalLine, dayCells, dayHead } from "../js/lib/guests.js";

const trip = { startDate: "2027-02-04", endDate: "2027-02-06" };
const flights = [
  { uid: "u1", direction: "arrival", arriveLocal: "2027-02-05T15:00", departLocal: "2027-02-05T10:00" },
  { uid: "u1", direction: "departure", departLocal: "2027-02-06T09:00", arriveLocal: "2027-02-06T12:00" },
];
const lodging = [
  { id: "s", guestUids: ["u2"], checkInLocal: "2027-02-05", checkOutLocal: "2027-02-07" },
];

test("the trip's days run from its start to its end, widened by flights and stays", () => {
  assert.deepEqual(tripDays(trip, [], []), ["2027-02-04", "2027-02-05", "2027-02-06"]);
  assert.equal(tripDays(trip, [], lodging).at(-1), "2027-02-07");
  assert.deepEqual(tripDays(null, [], []), []);
});

test("a guest's span comes from their flights, then their stays, then the trip", () => {
  const span = guestSpan("u1", flights, lodging, trip);
  assert.equal(span.arrive, "2027-02-05");
  assert.equal(span.depart, "2027-02-06");
  assert.equal(span.start, "2027-02-05");
  assert.equal(span.end, "2027-02-06");
  assert.equal(span.hasFlights, true);
  const noFlights = guestSpan("u3", flights, [], trip);
  assert.equal(noFlights.hasFlights, false);
  assert.equal(noFlights.start, "2027-02-04");
});

test("the arrival line says what is known", () => {
  assert.equal(arrivalLine(guestSpan("u1", flights, [], trip)), "Arrives Feb 5 · Departs Feb 6");
  assert.equal(arrivalLine(guestSpan("u3", [], [], trip)), "No flights added");
  assert.equal(arrivalLine({ arrive: "", depart: "2027-02-06" }), "Departs Feb 6");
});

test("each day shows arrival, departure, in the trip, or out", () => {
  const days = tripDays(trip, flights, []);
  assert.deepEqual(dayCells(guestSpan("u1", flights, [], trip), days).map((c) => c.kind), ["out", "arr", "dep"]);
  assert.deepEqual(dayCells(guestSpan("u3", [], [], trip), days).map((c) => c.kind), ["in", "in", "in"]);
});

test("a day heading reads weekday and day number", () => {
  assert.equal(dayHead("2027-02-04"), "Thu 4");
});
