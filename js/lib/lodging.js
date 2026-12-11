// Stays. A stay's check-in and check-out are dates, with a time added when one is given:
// "YYYY-MM-DD", or "YYYY-MM-DDTHH:mm". A stay has one time zone, in the field `tz`.
// Older stays stored a zone for each end (checkInTz and checkOutTz); those still work.

import { zonedToUtc } from "./time.js";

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

// How many nights a stay covers, from its check-in date to its check-out date.
export function nightsOf(stay) {
  if (!stay.checkInLocal || !stay.checkOutLocal) return 0;
  return Math.round((Date.parse(stay.checkOutLocal.slice(0, 10)) - Date.parse(stay.checkInLocal.slice(0, 10))) / 86400000);
}

// The short zone name (PST, JST) that applies to a stored local time in its zone.
export function zoneAbbr(tz, local) {
  const t = local.includes("T") ? local : local + "T12:00";
  const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" })
    .formatToParts(new Date(zonedToUtc(t, tz)))
    .find((p) => p.type === "timeZoneName");
  return part ? part.value : tz;
}

// Two calendar dates as "Feb 12 – 15" (same month) or "Feb 28 – Mar 2".
export function shortRange(a, b) {
  const fmt = (d, opts) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", ...opts });
  if (a === b) return fmt(a, { month: "short", day: "numeric" });
  const end = a.slice(0, 7) === b.slice(0, 7) ? fmt(b, { day: "numeric" }) : fmt(b, { month: "short", day: "numeric" });
  return fmt(a, { month: "short", day: "numeric" }) + " – " + end;
}

// Display text: the date, then the time when one was given.
export function stayText(local) {
  if (!local) return "";
  const [date, time] = local.split("T");
  return time ? date + " " + time : date;
}
