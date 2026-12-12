// Run with: node --test tests/time.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { zonedToUtc, localDate, addDays } from "../js/lib/time.js";

test("a local time converts to the UTC instant it names in its zone", () => {
  // Tokyo is UTC+9 in winter, Los Angeles UTC-8.
  assert.equal(zonedToUtc("2027-02-04T11:35", "Asia/Tokyo"), Date.parse("2027-02-04T02:35:00Z"));
  assert.equal(zonedToUtc("2027-02-04T11:35", "America/Los_Angeles"), Date.parse("2027-02-04T19:35:00Z"));
});

test("the summer offset applies in zones that have one", () => {
  assert.equal(zonedToUtc("2027-07-04T12:00", "America/Los_Angeles"), Date.parse("2027-07-04T19:00:00Z"));
});

test("the calendar date of an instant depends on the zone", () => {
  const instant = Date.parse("2027-02-04T02:35:00Z");
  assert.equal(localDate(instant, "Asia/Tokyo"), "2027-02-04");
  assert.equal(localDate(instant, "America/Los_Angeles"), "2027-02-03");
});

test("adding days crosses month, year and leap-day boundaries", () => {
  assert.equal(addDays("2027-02-28", 1), "2027-03-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2027-01-01", -1), "2026-12-31");
  assert.equal(addDays("2027-02-04", 0), "2027-02-04");
});
