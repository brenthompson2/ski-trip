// Guest presence: when each traveler is in the trip, and what each day of the trip shows for them.
// Used by the Guests page's "Guest by day" table. The span follows the headcount: from the first arrival
// (or stay check-in) to the last departure (or stay check-out), with the trip dates as the fallback.
import { guestsOf } from "./lodging.js";
import { addDays } from "./time.js";

const shortDay = (d) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
// "Thu 4": the weekday and the day of the month, for a column head.
export const dayHead = (d) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short" }) + " " + Number(d.slice(8));

// Every day from the trip's start to its end, widened to cover any flight or stay outside them.
export function tripDays(trip, flights, lodging) {
  const dates = [];
  if (trip && trip.startDate) dates.push(trip.startDate, trip.endDate || trip.startDate);
  for (const f of flights) dates.push(f.departLocal.slice(0, 10), f.arriveLocal.slice(0, 10));
  for (const l of lodging) dates.push(l.checkInLocal?.slice(0, 10), l.checkOutLocal?.slice(0, 10));
  const valid = dates.filter(Boolean).sort();
  if (!valid.length) return [];
  const days = [];
  for (let d = valid[0]; d <= valid.at(-1); d = addDays(d, 1)) days.push(d);
  return days;
}

// One guest's arrival, departure and span. Dates are "YYYY-MM-DD"; "" when unknown.
export function guestSpan(uid, flights, lodging, trip) {
  const mine = flights.filter((f) => guestsOf(f).includes(uid));
  const arrivals = mine.filter((f) => f.direction === "arrival").map((f) => f.arriveLocal.slice(0, 10)).sort();
  // Transfers happen inside the trip, so they do not move the arrival or departure days.
  const departures = mine.filter((f) => f.direction === "departure").map((f) => f.departLocal.slice(0, 10)).sort();
  const stays = lodging.filter((l) => guestsOf(l).includes(uid));
  const starts = [...arrivals, ...stays.map((l) => l.checkInLocal?.slice(0, 10)).filter(Boolean)].sort();
  const ends = [...departures, ...stays.map((l) => l.checkOutLocal?.slice(0, 10)).filter(Boolean)].sort();
  const tripStart = trip?.startDate || "";
  const tripEnd = trip?.endDate || tripStart;
  return {
    arrive: arrivals[0] || "",
    depart: departures.at(-1) || "",
    start: starts[0] || tripStart,
    end: ends.at(-1) || tripEnd,
    hasFlights: mine.length > 0,
  };
}

// "Arrives Feb 5 · Departs Feb 12", or what is missing: "Departs Feb 12", or "No travel added".
export function arrivalLine(span) {
  const parts = [];
  if (span.arrive) parts.push("Arrives " + shortDay(span.arrive));
  if (span.depart) parts.push("Departs " + shortDay(span.depart));
  return parts.length ? parts.join(" · ") : "No travel added";
}

// What a day shows for a guest: "arr" on arrival, "dep" on departure, "in" while in the trip, "out" otherwise.
export function dayCells(span, days) {
  return days.map((date) => {
    let kind = "out";
    if (date === span.arrive) kind = "arr";
    else if (date === span.depart) kind = "dep";
    else if (span.start && span.end && span.start <= date && date <= span.end) kind = "in";
    return { date, kind };
  });
}
