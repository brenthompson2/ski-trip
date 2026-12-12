// Travel helpers for the travel list and grid: flights, trains and cars. Times are compared as instants, so zones line up.
import { zonedToUtc } from "./time.js";
import { guestsOf } from "./lodging.js";

// The kinds of travel. Items saved before `type` existed are flights.
export const TYPES = {
  flight: { label: "Flight", icon: "travel" },
  train: { label: "Train", icon: "train" },
  car: { label: "Car", icon: "car" },
};
export const typeOf = (f) => (TYPES[f.type] ? f.type : "flight");

// City names for airport codes shown on boarding passes. A code not listed here shows no city.
// shortcut: a fixed list of the airports this trip has used, add codes as they come up; a city field on the form would cover all airports.
const AIRPORT_CITY = {
  SEA: "Seattle",
  SFO: "San Francisco",
  LAX: "Los Angeles",
  PDX: "Portland",
  HND: "Tokyo Haneda",
  NRT: "Tokyo Narita",
  CTS: "Sapporo New Chitose",
};
export function cityOf(code) {
  return AIRPORT_CITY[code] || "";
}

// "2027-02-04T11:35" -> "Thu, Feb 4". The local date is already calendar-only, so it is read in UTC.
export function dayOf(local) {
  return new Date(local.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC", weekday: "short", month: "short", day: "numeric",
  });
}

// "2027-02-04T11:35" -> "11:35 AM". The zone name is added only when the flight's zone differs from the trip's.
export function timeOf(local, tz, tripTz) {
  const clock = new Date(local + ":00Z").toLocaleTimeString("en-US", {
    timeZone: "UTC", hour: "numeric", minute: "2-digit",
  });
  if (tz === tripTz) return clock;
  const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" })
    .formatToParts(new Date(zonedToUtc(local, tz)))
    .find((p) => p.type === "timeZoneName");
  return clock + " " + (part ? part.value : tz);
}

// One row per flight. The grid reads these; `flight` is the stored entry, used for edit and delete.
export function flightRows(flights, members, tripTz) {
  const names = new Map(members.map((m) => [m.id, m.displayName]));
  return flights.map((f) => ({
    id: f.id,
    uid: f.uid,
    travelers: guestsOf(f),
    flight: f,
    direction: f.direction,
    type: typeOf(f),
    typeLabel: TYPES[typeOf(f)].label,
    icon: TYPES[typeOf(f)].icon,
    flightLabel: [f.airline, f.flightNumber].filter(Boolean).join(" "),
    details: [f.airline, f.flightNumber, f.seat, f.driver && "Driver: " + f.driver].filter(Boolean).join(" · "),
    search: [f.airline, f.flightNumber, f.fromAirport, f.toAirport, f.seat, f.driver].join(" ").toLowerCase(),
    route: f.fromAirport + " → " + f.toAirport,
    departMs: zonedToUtc(f.departLocal, f.departTz),
    arriveMs: zonedToUtc(f.arriveLocal, f.arriveTz),
    departLabel: dayOf(f.departLocal) + " · " + timeOf(f.departLocal, f.departTz, tripTz),
    arriveLabel: dayOf(f.arriveLocal) + " · " + timeOf(f.arriveLocal, f.arriveTz, tripTz),
    booked: guestsOf(f).map((id) => names.get(id) || "Unknown member").join(", "),
  }));
}

// Keep rows matching all filters:
//  text: contained in airline, flight number, or airports (case-insensitive)
//  directions: "arrival", "departure" and/or "transfer"; an empty list keeps all
//  types: "flight", "train" and/or "car"; an empty list keeps all
//  uids: who is travelling (any of them matches); an empty list keeps everyone
export function filterFlightRows(rows, { text = "", directions = [], types = [], uids = [] } = {}) {
  const q = text.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!q || r.search.includes(q)) &&
      (!directions.length || directions.includes(r.direction)) &&
      (!types.length || types.includes(r.type)) &&
      (!uids.length || r.travelers.some((id) => uids.includes(id)))
  );
}

// Sort by a column: "direction", "type", "details", "route", "departs", "arrives", or "booked".
// Ties fall back to departure time, so the grid stays in trip order.
export function sortFlightRows(rows, key, dir) {
  const sign = dir === "desc" ? -1 : 1;
  const compare = {
    direction: (a, b) => a.direction.localeCompare(b.direction),
    type: (a, b) => a.type.localeCompare(b.type),
    details: (a, b) => a.details.localeCompare(b.details),
    route: (a, b) => a.route.localeCompare(b.route),
    departs: (a, b) => a.departMs - b.departMs,
    arrives: (a, b) => a.arriveMs - b.arriveMs,
    booked: (a, b) => a.booked.localeCompare(b.booked),
  }[key];
  return rows.slice().sort((a, b) => sign * compare(a, b) || a.departMs - b.departMs);
}
