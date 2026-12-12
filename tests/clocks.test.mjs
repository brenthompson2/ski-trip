// Run with: node --test tests/clocks.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { worldClocks } from "../js/lib/clocks.js";

// 01:00 UTC on 12 December 2026: 10:00 AM in Tokyo, 8:00 PM on 11 December in New York, 5:00 PM in Los Angeles.
const NOW = Date.UTC(2026, 11, 12, 1, 0);

test("a trip in Tokyo shows its own time and both US zones", () => {
  const rows = worldClocks("Asia/Tokyo", NOW, "Sapporo");
  assert.deepEqual(rows.map((r) => r.key), ["trip", "eastern", "pacific"]);
  assert.deepEqual(rows[0], { key: "trip", label: "Trip time", sub: "Sapporo · UTC+9", time: "10:00 AM", date: "Sat, Dec 12 · Local to the trip" });
  assert.equal(rows[1].time, "8:00 PM");
  assert.equal(rows[1].sub, "New York · EST");
  assert.equal(rows[1].date, "Fri, Dec 11 · 14 hrs behind");
  assert.equal(rows[2].date, "Fri, Dec 11 · 17 hrs behind");
});

test("a trip in New York shows its time once, with only the Pacific clock added", () => {
  const rows = worldClocks("America/New_York", NOW, "New York");
  assert.deepEqual(rows.map((r) => r.key), ["trip", "pacific"]);
  assert.equal(rows[1].date, "Fri, Dec 11 · 3 hrs behind");
});

test("a trip in Los Angeles drops the Pacific clock and shows Eastern ahead", () => {
  const rows = worldClocks("America/Los_Angeles", NOW, "Seattle");
  assert.deepEqual(rows.map((r) => r.key), ["trip", "eastern"]);
  assert.equal(rows[1].date, "Fri, Dec 11 · 3 hrs ahead");
});

test("half-hour offsets show a fraction of an hour and the zone label", () => {
  const rows = worldClocks("Asia/Kolkata", NOW, "Delhi");
  assert.equal(rows[0].sub, "Delhi · UTC+5:30");
  assert.equal(rows[1].date, "Fri, Dec 11 · 10.5 hrs behind");
});

test("without a city, the trip row names its zone", () => {
  assert.equal(worldClocks("Asia/Tokyo", NOW)[0].sub, "Asia/Tokyo · UTC+9");
});
