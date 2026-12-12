// Excursions: one shared event per activity. A status is one of five; an excursion with no status reads as Idea.
import { guestsOf } from "./lodging.js";
import { zonedToUtc } from "./time.js";

export const STATUSES = ["Idea", "Planned", "Booked", "Canceled", "Done"];

export const statusOf = (e) => (STATUSES.includes(e.status) ? e.status : "Idea");

// How many excursions have each status, for the filter chips.
export function statusCounts(list) {
  return Object.fromEntries(STATUSES.map((s) => [s, list.filter((e) => statusOf(e) === s).length]));
}

// The cards that match the chosen guests and statuses. An empty choice matches everything.
export function filterExcursions(list, { guests = [], statuses = [] } = {}) {
  return list.filter(
    (e) =>
      (!guests.length || guestsOf(e).some((id) => guests.includes(id))) &&
      (!statuses.length || statuses.includes(statusOf(e)))
  );
}

// Where an excursion sits on the timeline, in UTC ms. Without a start time it starts at 09:00; without an end
// it has no end (the timeline draws it as a short pill). Times are in the excursion's own zone.
export function excursionSpan(e, fallbackTz) {
  const tz = e.tz || fallbackTz;
  const at = (local, time) => (local.includes("T") ? local : local + "T" + time);
  return {
    tz,
    start: zonedToUtc(at(e.startLocal, "09:00"), tz),
    end: e.endLocal ? zonedToUtc(at(e.endLocal, "17:00"), tz) : undefined,
  };
}
