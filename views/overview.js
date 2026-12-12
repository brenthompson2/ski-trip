// Overview: the trip at a glance. Header actions, stat tiles (each opens its page), and the forecast.
// The travel timeline is its own component (views/timeline.js), shown here on every screen size.
// Editing the trip is in Edit trip details (views/edit-trip.js), not here.
import { localDate, addDays } from "../js/lib/time.js";
import { flightRows } from "../js/lib/flights.js";
import { isTodoDone } from "../js/lib/todos.js";
import { statusCounts } from "../js/lib/excursions.js";
import { listOf, progressOf } from "../js/lib/packing.js";
import { dayLabel } from "../js/store.js";
import { forecastUrl, weatherLabel } from "../js/lib/weather.js";
import { worldClocks } from "../js/lib/clocks.js";

const { ref, computed, watch, onUnmounted } = Vue;

const DAY_MS = 86400000;
// The forecast opens this many days before the trip starts. Open-Meteo's forecast_days reaches 16 counting today,
// so day 1 is in range 15 days out; 16 would put the last day past some models' 15-day limit.
const FORECAST_LEAD_DAYS = 15;
const OUTLOOK_DAYS = 4;

// A YYYY-MM-DD date as a day number, so two dates can be subtracted.
const dayNumber = (ymd) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
};

const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");

export default {
  name: "Overview",
  view: "views/overview.html",
  setup({ trip, members, flights, lodging, todos, excursions, packing, myUid, tripTz, navigate }) {
    // "Now" ticks once a minute so the countdowns move over midnight without a reload.
    const now = ref(Date.now());
    const timer = setInterval(() => (now.value = Date.now()), 60000);
    onUnmounted(() => clearInterval(timer));

    const today = computed(() => dayNumber(localDate(now.value, tripTz.value)));

    // Trip countdown: days till the trip starts, then the day count, then finished.
    const hero = computed(() => {
      const t = trip.value;
      if (!t) return null;
      if (!t.startDate) return { state: "nodates", text: "Set the trip dates" };
      const start = dayNumber(t.startDate);
      const end = dayNumber(t.endDate || t.startDate);
      if (today.value < start) return { state: "before", text: plural(start - today.value, "day") + " till trip" };
      if (today.value <= end) return { state: "during", text: "Day " + (today.value - start + 1) + " of " + (end - start + 1) };
      return { state: "after", text: "Trip finished" };
    });

    // Forecast: opens FORECAST_LEAD_DAYS before the trip start. Counts down to the opening; once open, the card shows the days.
    const forecast = computed(() => {
      const t = trip.value;
      if (!t || !t.startDate) return null;
      const opens = addDays(t.startDate, -FORECAST_LEAD_DAYS);
      const left = dayNumber(opens) - today.value;
      return {
        open: left <= 0,
        countdown: plural(left, "day") + " till open",
        date: dayLabel(opens),
        noCoords: !(t.location && t.location.latitude != null),
      };
    });

    // The first few forecast days, once the forecast is open: from the trip's start, or from today during the trip.
    // Cut at the trip's end and at the forecast's last day (today + 15), so every day asked for has a forecast.
    const outlookRange = computed(() => {
      const t = trip.value;
      if (!t || !t.startDate || !forecast.value || !forecast.value.open) return null;
      if (!t.location || t.location.latitude == null) return null;
      const todayYmd = localDate(now.value, tripTz.value);
      const end = t.endDate || t.startDate;
      const from = todayYmd > t.startDate ? todayYmd : t.startDate;
      if (from > end) return null;
      let to = addDays(from, OUTLOOK_DAYS - 1);
      if (to > end) to = end;
      const last = addDays(todayYmd, FORECAST_LEAD_DAYS);
      if (to > last) to = last;
      return { from, to };
    });
    const outlookKey = computed(() => {
      const r = outlookRange.value;
      return r ? JSON.stringify([r, trip.value.location, tripTz.value]) : "";
    });
    const outlook = ref([]);
    const outlookError = ref("");
    // Refetches only when the range, the location or the zone changes; a stale reply is dropped.
    watch(
      outlookKey,
      async (key) => {
        outlook.value = [];
        outlookError.value = "";
        if (!key) return;
        const r = outlookRange.value;
        const loc = trip.value.location;
        try {
          const res = await fetch(
            forecastUrl({ latitude: loc.latitude, longitude: loc.longitude, timeZone: tripTz.value, startDate: r.from, endDate: r.to })
          );
          if (!res.ok) throw new Error("Forecast request failed (" + res.status + ")");
          const daily = (await res.json()).daily;
          if (key !== outlookKey.value) return;
          outlook.value = daily.time.map((date, i) => {
            const code = weatherLabel(daily.weather_code[i]);
            return {
              date,
              label: dayLabel(date).split(", ")[0],
              icon: code.icon,
              text: code.text,
              hi: Math.round(daily.temperature_2m_max[i]) + "°",
              lo: Math.round(daily.temperature_2m_min[i]) + "°",
            };
          });
        } catch (err) {
          if (key === outlookKey.value) outlookError.value = err.message;
        }
      },
      { immediate: true }
    );

    const rows = computed(() => flightRows(flights.value, members.value, tripTz.value));
    const arrivals = computed(() => rows.value.filter((r) => r.direction === "arrival").length);
    const departures = computed(() => rows.value.length - arrivals.value);
    const openTodos = computed(() => todos.value.filter((t) => !isTodoDone(t)));

    const excursionCounts = computed(() => statusCounts(excursions.value));
    // My own packing list: how many items are left to pack.
    const myPacking = computed(() => progressOf(listOf(packing.value, myUid.value)));

    // Stat tiles. Each opens its page. The Trip countdown is the hero tile above them.
    const tiles = computed(() => [
      { key: "flights", label: "Flights", value: String(rows.value.length), sub: arrivals.value + " in · " + departures.value + " out", page: "Flights" },
      { key: "stays", label: "Stays", value: String(lodging.value.length), sub: lodging.value.length ? "" : "Add a stay", page: "Lodging" },
      { key: "todos", label: "Todos", value: openTodos.value.length + " open", sub: todos.value.length - openTodos.value.length + " done", page: "Todos" },
      { key: "excursions", label: "Excursions", value: String(excursions.value.length), sub: excursionCounts.value.Booked + " booked", page: "Excursions" },
      { key: "packing", label: "Packing", value: myPacking.value.left + " left", sub: myPacking.value.total ? myPacking.value.done + " of " + myPacking.value.total + " packed" : "Start your list", page: "Packing" },
    ]);

    // World clocks: the trip's time and the two US home zones. "Now" ticks once a minute (see above).
    const tripCity = computed(() => ((trip.value && trip.value.location && trip.value.location.name) || "").split(",")[0].trim());
    const clocks = computed(() => worldClocks(tripTz.value, now.value, tripCity.value));

    // Header actions: invites for owners, co-hosts and admins; add flight for anyone who can see the trip.
    return {
      trip,
      clocks,
      hero,
      forecast,
      outlook,
      outlookError,
      tiles,
      location: computed(() => (trip.value && trip.value.location && trip.value.location.name) || ""),
      // "Fri Feb 4th to Mon Feb 15th, 2027", read from the trip's calendar dates.
      datesText: computed(() => {
        const t = trip.value;
        if (!t) return "";
        const ordinal = (n) => n + (["th", "st", "nd", "rd"][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4)] || "th");
        const short = (ymd) => {
          const d = new Date(ymd + "T00:00:00Z");
          const wd = d.toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short" });
          const mon = d.toLocaleDateString("en-US", { timeZone: "UTC", month: "short" });
          return wd + " " + mon + " " + ordinal(d.getUTCDate());
        };
        const start = t.startDate || t.endDate;
        if (!start) return "Dates not set";
        const end = t.endDate || t.startDate;
        const year = start.slice(0, 4);
        return (start === end ? short(start) : short(start) + " to " + short(end)) + ", " + year;
      }),
      navigate,
    };
  },
};
