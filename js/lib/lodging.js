// Stays. A stay's check-in and check-out are dates, with a time added when one is given:
// "YYYY-MM-DD", or "YYYY-MM-DDTHH:mm". A stay has one time zone, in the field `tz`.
// Older stays stored a zone for each end (checkInTz and checkOutTz); those still work.

// Where a stay has no time, the timeline places it at these times.
export const DEFAULT_TIME = { in: "15:00", out: "11:00" };

// The guests sleeping at a stay: `guestUids`, or the author for stays saved before guests existed.
export function guestsOf(stay) {
  if (Array.isArray(stay.guestUids) && stay.guestUids.length) return stay.guestUids;
  return stay.uid ? [stay.uid] : [];
}

// The time zone of a stay.
export function stayTz(stay, fallback = "Asia/Tokyo") {
  return stay.tz || stay.checkInTz || fallback;
}

// A stored date (with or without a time) as the local date-time the timeline needs.
export function stayLocalForTimeline(local, which) {
  if (!local) return "";
  return local.includes("T") ? local : local + "T" + DEFAULT_TIME[which];
}

// The zone of the check-in time and of the check-out time. Each end has its own zone; a stay saved with
// one zone uses it for both ends.
export function checkInZone(stay, fallback = "Asia/Tokyo") {
  return stay.checkInTz || stayTz(stay, fallback);
}
export function checkOutZone(stay, fallback = "Asia/Tokyo") {
  return stay.checkOutTz || stayTz(stay, fallback);
}

// Display text: the date, then the time when one was given.
export function stayText(local) {
  if (!local) return "";
  const [date, time] = local.split("T");
  return time ? date + " " + time : date;
}
