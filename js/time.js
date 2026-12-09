// Convert a local "YYYY-MM-DDTHH:MM" string in an IANA time zone to UTC milliseconds.
// Uses Intl, so no date library is needed.
export function zonedToUtc(local, timeZone) {
  const asIfUtc = Date.parse(local + ":00Z");
  // Offset of the zone at that instant: the wall-clock time it shows, read as UTC, minus the instant.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(asIfUtc));
  const v = Object.fromEntries(parts.map((p) => [p.type, Number(p.value)]));
  const shownAsUtc = Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second);
  const offset = shownAsUtc - asIfUtc;
  return asIfUtc - offset;
}
