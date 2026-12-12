// Run with: node --test tests/lodging.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  guestsOf, stayTz, stayLocalForTimeline, checkInZone, checkOutZone, nightsOf, zoneAbbr, shortRange, stayText,
} from "../js/lib/lodging.js";

test("a stay's guests come from guestUids, or fall back to its author", () => {
  assert.deepEqual(guestsOf({ guestUids: ["a", "b"], uid: "a" }), ["a", "b"]);
  assert.deepEqual(guestsOf({ uid: "a" }), ["a"]);
  assert.deepEqual(guestsOf({ guestUids: [], uid: "" }), []);
});

test("a stay's zone is its own, then the old check-in zone, then the fallback", () => {
  assert.equal(stayTz({ tz: "America/Los_Angeles" }), "America/Los_Angeles");
  assert.equal(stayTz({ checkInTz: "Asia/Tokyo" }), "Asia/Tokyo");
  assert.equal(stayTz({}, "Europe/Paris"), "Europe/Paris");
});

test("a stay without a time uses the default check-in and check-out times", () => {
  assert.equal(stayLocalForTimeline("2027-02-04", "in"), "2027-02-04T15:00");
  assert.equal(stayLocalForTimeline("2027-02-07", "out"), "2027-02-07T11:00");
  assert.equal(stayLocalForTimeline("2027-02-04T16:30", "in"), "2027-02-04T16:30");
  assert.equal(stayLocalForTimeline("", "in"), "");
});

test("each end uses its own zone when one is saved, and the stay zone otherwise", () => {
  const both = { tz: "Asia/Tokyo", checkInTz: "America/Los_Angeles", checkOutTz: "Asia/Tokyo" };
  assert.equal(checkInZone(both), "America/Los_Angeles");
  assert.equal(checkOutZone(both), "Asia/Tokyo");
  assert.equal(checkInZone({ tz: "Europe/Paris" }), "Europe/Paris");
  assert.equal(checkOutZone({}, "Asia/Tokyo"), "Asia/Tokyo");
});

test("nights are counted from the check-in date to the check-out date", () => {
  assert.equal(nightsOf({ checkInLocal: "2027-02-04T15:00", checkOutLocal: "2027-02-07" }), 3);
  assert.equal(nightsOf({ checkInLocal: "2027-02-04" }), 0);
});

test("the zone abbreviation follows the season", () => {
  assert.equal(zoneAbbr("America/Los_Angeles", "2027-02-04T11:35"), "PST");
  assert.equal(zoneAbbr("America/Los_Angeles", "2027-07-04"), "PDT");
});

test("date ranges read as one month or two", () => {
  assert.equal(shortRange("2027-02-12", "2027-02-12"), "Feb 12");
  assert.equal(shortRange("2027-02-12", "2027-02-15"), "Feb 12 – 15");
  assert.equal(shortRange("2027-02-28", "2027-03-02"), "Feb 28 – Mar 2");
});

test("display text shows the date, then the time when there is one", () => {
  assert.equal(stayText("2027-02-04"), "2027-02-04");
  assert.equal(stayText("2027-02-04T15:00"), "2027-02-04 15:00");
  assert.equal(stayText(""), "");
});
