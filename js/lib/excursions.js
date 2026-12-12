// Excursions: one shared event per activity. A status is one of five; an excursion with no status reads as Idea.
import { guestsOf } from "./lodging.js";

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
