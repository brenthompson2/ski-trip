// Flight helpers for the All flights grid. Times are compared as instants, so zones line up.
import { zonedToUtc } from "./time.js";

// One row per flight. The grid reads these; `flight` is the stored entry, used for edit and delete.
export function flightRows(flights, members) {
  const names = new Map(members.map((m) => [m.id, m.displayName]));
  return flights.map((f) => ({
    id: f.id,
    uid: f.uid,
    flight: f,
    direction: f.direction,
    flightLabel: f.airline + " " + f.flightNumber,
    search: [f.airline, f.flightNumber, f.fromAirport, f.toAirport].join(" ").toLowerCase(),
    route: f.fromAirport + " → " + f.toAirport,
    departMs: zonedToUtc(f.departLocal, f.departTz),
    arriveMs: zonedToUtc(f.arriveLocal, f.arriveTz),
    departLabel: f.departLocal.replace("T", " ") + " " + f.departTz,
    arriveLabel: f.arriveLocal.replace("T", " ") + " " + f.arriveTz,
    booked: names.get(f.uid) || "Unknown member",
  }));
}

// Keep rows matching all filters:
//  text: contained in airline, flight number, or airports (case-insensitive)
//  direction: "all", "arrival", or "departure"
//  uids: who booked the flight; an empty list keeps everyone
export function filterFlightRows(rows, { text = "", direction = "all", uids = [] } = {}) {
  const q = text.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!q || r.search.includes(q)) &&
      (direction === "all" || r.direction === direction) &&
      (!uids.length || uids.includes(r.uid))
  );
}

// Sort by a column: "direction", "flight", "route", "departs", "arrives", or "booked".
// Ties fall back to departure time, so the grid stays in trip order.
export function sortFlightRows(rows, key, dir) {
  const sign = dir === "desc" ? -1 : 1;
  const compare = {
    direction: (a, b) => a.direction.localeCompare(b.direction),
    flight: (a, b) => a.flightLabel.localeCompare(b.flightLabel),
    route: (a, b) => a.route.localeCompare(b.route),
    departs: (a, b) => a.departMs - b.departMs,
    arrives: (a, b) => a.arriveMs - b.arriveMs,
    booked: (a, b) => a.booked.localeCompare(b.booked),
  }[key];
  return rows.slice().sort((a, b) => sign * compare(a, b) || a.departMs - b.departMs);
}
