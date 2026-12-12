// World clocks for the Overview: the trip's own time, then the two US home zones.
// A US zone the trip already runs on is left out, so each time shows once.
const US_ZONES = [
  { key: "eastern", label: "US Eastern", city: "New York", tz: "America/New_York" },
  { key: "pacific", label: "US Pacific", city: "Los Angeles", tz: "America/Los_Angeles" },
];

// The zone's offset from UTC in minutes at an instant (east is positive).
function offsetMinutes(tz, ms) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(new Date(ms)).filter((p) => p.type !== "literal").map((p) => [p.type, p.value])
  );
  const wall = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return Math.round((wall - ms) / 60000);
}

// The zone's short name for US zones (EST, PDT and so on), from the platform's own table.
function shortName(tz, ms) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" })
    .formatToParts(new Date(ms)).find((p) => p.type === "timeZoneName").value;
}

// "UTC+9", "UTC-5", "UTC+5:30".
function utcLabel(minutes) {
  if (minutes === 0) return "UTC";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  return "UTC" + (minutes < 0 ? "-" : "+") + h + (m ? ":" + String(m).padStart(2, "0") : "");
}

// "14 hrs", "1 hr", "10.5 hrs".
function hoursText(minutes) {
  const h = minutes / 60;
  return h + (h === 1 ? " hr" : " hrs");
}

// A time such as "10:01 AM", with any narrow spaces the platform puts in made ordinary.
function clockTime(tz, ms) {
  return new Date(ms).toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).replace(/\s/g, " ");
}

// A day such as "Sat, Dec 12".
function clockDay(tz, ms) {
  return new Date(ms).toLocaleDateString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric" });
}

// The rows for the Overview's world clocks card. `city` names the trip's place (for example, "Sapporo").
export function worldClocks(tripTz, nowMs, city) {
  const tripOffset = offsetMinutes(tripTz, nowMs);
  const rows = [
    {
      key: "trip",
      label: "Trip time",
      sub: (city || tripTz) + " · " + utcLabel(tripOffset),
      time: clockTime(tripTz, nowMs),
      date: clockDay(tripTz, nowMs) + " · Local to the trip",
    },
  ];
  for (const z of US_ZONES) {
    if (z.tz === tripTz) continue;
    const diff = tripOffset - offsetMinutes(z.tz, nowMs);
    const relation = diff === 0 ? "same time" : diff > 0 ? hoursText(diff) + " behind" : hoursText(-diff) + " ahead";
    rows.push({
      key: z.key,
      label: z.label,
      sub: z.city + " · " + shortName(z.tz, nowMs),
      time: clockTime(z.tz, nowMs),
      date: clockDay(z.tz, nowMs) + " · " + relation,
    });
  }
  return rows;
}
