// Where a request for a page goes. On phones, Trip and Plan hold some pages as segments;
// on wide screens every page has its own sidebar entry, and the two phone-only tabs open a page that way.
const PHONE_SEGMENT = { Flights: "Trip", Lodging: "Trip", Excursions: "Trip", Todos: "Plan", Packing: "Plan" };
const DESKTOP_PAGE = { Trip: "Flights", Plan: "Todos" };

// Returns the page to show and, on phones, the segment to select (or null for the default).
export function resolveView(view, phone) {
  if (!phone) return { view: DESKTOP_PAGE[view] ?? view, segment: null };
  if (PHONE_SEGMENT[view]) return { view: PHONE_SEGMENT[view], segment: view };
  return { view, segment: null };
}
