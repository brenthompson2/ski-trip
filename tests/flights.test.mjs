// Run with: node --test tests/flights.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { flightRows, filterFlightRows, sortFlightRows, typeOf } from "../js/lib/flights.js";
import { guestSpan } from "../js/lib/guests.js";

const items = [
  { id: "a", uid: "u1", direction: "arrival", airline: "Delta", flightNumber: "DL0167", fromAirport: "SEA", toAirport: "HND", departLocal: "2027-02-04T11:35", departTz: "America/Los_Angeles", arriveLocal: "2027-02-05T15:05", arriveTz: "Asia/Tokyo" },
  { id: "b", type: "train", uid: "u2", direction: "arrival", airline: "JR East", flightNumber: "Hayabusa 7", seat: "Car 8 · Seat 12A", fromAirport: "Tokyo", toAirport: "Hakodate", departLocal: "2027-02-06T08:20", departTz: "Asia/Tokyo", arriveLocal: "2027-02-06T11:46", arriveTz: "Asia/Tokyo" },
  { id: "c", type: "car", uid: "u3", direction: "departure", airline: "Toyota Rent a Car", flightNumber: "", driver: "Sean", fromAirport: "Kiroro", toAirport: "CTS", departLocal: "2027-02-12T09:00", departTz: "Asia/Tokyo", arriveLocal: "2027-02-12T10:30", arriveTz: "Asia/Tokyo" },
];
const members = [{ id: "u1", displayName: "Brendan" }, { id: "u2", displayName: "Filip" }, { id: "u3", displayName: "Sean" }];
const rows = flightRows(items, members, "Asia/Tokyo");

test("an item without a type is a flight", () => {
  assert.equal(typeOf(items[0]), "flight");
  assert.equal(typeOf(items[1]), "train");
  assert.equal(typeOf({ type: "boat" }), "flight");
});

test("a car has no flight number in its label, and its details name the driver", () => {
  assert.equal(rows[2].flightLabel, "Toyota Rent a Car");
  assert.equal(rows[2].details, "Toyota Rent a Car · Driver: Sean");
  assert.equal(rows[1].details, "JR East · Hayabusa 7 · Car 8 · Seat 12A");
});

test("the type filter keeps only the chosen kinds", () => {
  assert.deepEqual(filterFlightRows(rows, { types: ["train", "car"] }).map((r) => r.id), ["b", "c"]);
  assert.equal(filterFlightRows(rows, { types: [] }).length, 3);
});

test("sorting by type orders by kind name", () => {
  assert.deepEqual(sortFlightRows(rows, "type", "asc").map((r) => r.type), ["car", "flight", "train"]);
});

test("search finds a car's driver", () => {
  assert.deepEqual(filterFlightRows(rows, { text: "sean" }).map((r) => r.id), ["c"]);
});

test("an item with several travelers lists them all and matches each of them", () => {
  const shared = { ...items[0], id: "s", guestUids: ["u1", "u3"] };
  const [row] = flightRows([shared], members, "Asia/Tokyo");
  assert.equal(row.booked, "Brendan, Sean");
  assert.deepEqual(row.travelers, ["u1", "u3"]);
  assert.deepEqual(filterFlightRows([row], { uids: ["u3"] }).map((r) => r.id), ["s"]);
  assert.deepEqual(filterFlightRows([row], { uids: ["u2"] }), []);
});

test("an older item with only an author still counts for that author", () => {
  assert.deepEqual(rows[0].travelers, ["u1"]);
  assert.equal(filterFlightRows(rows, { uids: ["u1"] }).length, 1);
});

test("a transfer is its own direction, and does not move a traveler's arrival or departure days", () => {
  const transfer = { ...items[1], id: "t", direction: "transfer", departLocal: "2027-02-08T09:00", arriveLocal: "2027-02-08T12:00" };
  const trip = { startDate: "2027-02-04", endDate: "2027-02-12" };
  const [row] = flightRows([transfer], members, "Asia/Tokyo");
  assert.deepEqual(filterFlightRows([row], { directions: ["transfer"] }).map((r) => r.id), ["t"]);
  assert.deepEqual(filterFlightRows([row], { directions: ["arrival"] }), []);
  const span = guestSpan("u2", [transfer], [], trip);
  assert.equal(span.arrive, "");
  assert.equal(span.depart, "");
  assert.equal(span.start, "2027-02-04");
  assert.equal(span.end, "2027-02-12");
});

test("a known airport has its city, and an unknown code has none", async () => {
  const { cityOf } = await import("../js/lib/flights.js");
  assert.equal(cityOf("SEA"), "Seattle");
  assert.equal(cityOf("XXX"), "");
});
