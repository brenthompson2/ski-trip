// Run with: node --test tests/nav.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveView } from "../js/lib/nav.js";

test("on phones, the trip pages open the Trip tab with their segment", () => {
  assert.deepEqual(resolveView("Flights", true), { view: "Trip", segment: "Flights" });
  assert.deepEqual(resolveView("Lodging", true), { view: "Trip", segment: "Lodging" });
  assert.deepEqual(resolveView("Excursions", true), { view: "Trip", segment: "Excursions" });
});

test("on phones, Todos and Packing open the Plan tab with their segment", () => {
  assert.deepEqual(resolveView("Todos", true), { view: "Plan", segment: "Todos" });
  assert.deepEqual(resolveView("Packing", true), { view: "Plan", segment: "Packing" });
});

test("on phones, a tab or other page opens as itself", () => {
  assert.deepEqual(resolveView("Trip", true), { view: "Trip", segment: null });
  assert.deepEqual(resolveView("Weather", true), { view: "Weather", segment: null });
});

test("on wide screens, the phone tabs map to a sidebar page, and pages open as themselves", () => {
  assert.deepEqual(resolveView("Trip", false), { view: "Flights", segment: null });
  assert.deepEqual(resolveView("Plan", false), { view: "Todos", segment: null });
  assert.deepEqual(resolveView("Excursions", false), { view: "Excursions", segment: null });
});
