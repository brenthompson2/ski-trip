// Weather: a 16-day forecast for the trip's dates, from Open-Meteo.
import { zonedToUtc, localDate, addDays } from "../js/lib/time.js";
import { weatherLabel, forecastUrl, hourlyForDay, hourlySummary, hourTicks, chartAxes, linePoints, barRects } from "../js/lib/weather.js";
import { dayLabel } from "../js/store.js";

const { ref, computed, watch, onMounted, onUnmounted } = Vue;

// Kept outside setup so the forecast survives switching tabs. It refetches only when the trip changes.
const weather = ref(null);
const selectedDay = ref("");
let weatherKey = "";

export default {
  name: "Weather",
  view: "views/weather.html",
  setup({ trip, flights, lodging, tripTz }) {
    const weatherError = ref("");
    const weatherLoading = ref(false);
    // The forecast needs coordinates; a location name alone is not enough.
    const hasCoords = computed(() =>
      Boolean(trip.value && trip.value.location && trip.value.location.latitude != null)
    );

    // The trip's own dates are the base range. Flights and lodging can extend it, so the range
    // runs from the earliest date to the latest across all of them.
    const weatherRange = computed(() => {
      const tz = tripTz.value;
      const dates = [];
      if (trip.value && trip.value.startDate) dates.push(trip.value.startDate);
      if (trip.value && trip.value.endDate) dates.push(trip.value.endDate);
      for (const f of flights.value) {
        dates.push(localDate(zonedToUtc(f.departLocal, f.departTz), tz));
        dates.push(localDate(zonedToUtc(f.arriveLocal, f.arriveTz), tz));
      }
      for (const l of lodging.value) {
        // A stay's dates are already calendar dates, so the date part is what counts.
        if (l.checkInLocal) dates.push(l.checkInLocal.slice(0, 10));
        if (l.checkOutLocal) dates.push(l.checkOutLocal.slice(0, 10));
      }
      if (!dates.length) return null;
      dates.sort();
      return { start: dates[0], end: dates[dates.length - 1] };
    });

    // The forecast covers 16 days from today, so intersect the trip with that window.
    const forecastWindow = computed(() => {
      const r = weatherRange.value;
      if (!r) return null;
      const today = localDate(Date.now(), tripTz.value);
      const last = addDays(today, 15);
      const from = r.start > today ? r.start : today;
      const to = r.end < last ? r.end : last;
      return from <= to ? { from, to } : null;
    });

    // Before the window opens, the forecast starts 15 days before the trip's first day.
    const opensOn = computed(() => {
      const r = weatherRange.value;
      if (!r || forecastWindow.value) return "";
      return r.start > localDate(Date.now(), tripTz.value) ? addDays(r.start, -15) : "";
    });
    // Before the window opens: the "N days till open" pill, worded as the Overview's forecast card is.
    const opensText = computed(() => {
      if (!opensOn.value) return "";
      const days = Math.round((Date.parse(opensOn.value + "T00:00:00Z") - Date.parse(localDate(Date.now(), tripTz.value) + "T00:00:00Z")) / 86400000);
      return days === 1 ? "1 day till open" : days + " days till open";
    });
    // Under the title: the place and the trip's dates, e.g. "Sapporo, Japan · Feb 4 – Feb 15, 2027".
    const headerText = computed(() => {
      const t = trip.value;
      if (!t || !t.startDate) return "";
      const md = (ymd) => new Date(ymd + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
      const end = t.endDate || t.startDate;
      const dates = (t.startDate === end ? md(t.startDate) : md(t.startDate) + " – " + md(end)) + ", " + t.startDate.slice(0, 4);
      const place = (t.location && t.location.name) || "";
      return place ? place + " · " + dates : dates;
    });
    // The trip's dates are all in the past, so there is no forecast to wait for.
    const tripEnded = computed(() => {
      const r = weatherRange.value;
      return Boolean(r) && !forecastWindow.value && r.end < localDate(Date.now(), tripTz.value);
    });

    // One row per trip day for the strip; days outside the forecast window are marked unavailable.
    const weatherRows = computed(() => {
      const r = weatherRange.value;
      if (!r) return [];
      const daily = weather.value && weather.value.daily;
      const rows = [];
      for (let d = r.start; d <= r.end; d = addDays(d, 1)) {
        const i = daily ? daily.time.indexOf(d) : -1;
        if (i < 0) {
          rows.push({ date: d, label: dayLabel(d), available: false, icon: "", text: "Forecast not available yet", hi: "—", lo: "—", precip: "", wind: "" });
          continue;
        }
        const code = weatherLabel(daily.weather_code[i]);
        rows.push({
          date: d,
          label: dayLabel(d),
          available: true,
          icon: code.icon,
          text: code.text,
          hi: Math.round(daily.temperature_2m_max[i]) + "°",
          lo: Math.round(daily.temperature_2m_min[i]) + "°",
          precip: daily.precipitation_sum[i].toFixed(2) + " in",
          wind: Math.round(daily.wind_speed_10m_max[i]) + " mph",
        });
      }
      return rows;
    });

    // The day behind the summary card: the selected day's row, when it has a forecast.
    const selectedRow = computed(() => weatherRows.value.find((r) => r.date === selectedDay.value && r.available) || null);

    // Tooltip for a day tile, placed under the strip and centred on the tile. Hover shows it for a mouse.
    // A tap pins it; a second tap on the same tile, or a tap anywhere else, closes it.
    const wxWrap = ref(null);
    const hoverDay = ref("");
    const pinnedDay = ref("");
    const tipPos = ref(0);
    const tipRow = computed(() => weatherRows.value.find((r) => r.date === (pinnedDay.value || hoverDay.value)) || null);
    function placeTip(e) {
      const w = wxWrap.value.getBoundingClientRect();
      const b = e.currentTarget.getBoundingClientRect();
      tipPos.value = Math.min(Math.max(0, b.left - w.left + b.width / 2 - 90), w.width - 180);
    }
    function showTip(d, e) {
      if (e.pointerType !== "mouse") return;
      placeTip(e);
      hoverDay.value = d;
    }
    function hideTip(e) {
      if (e.pointerType === "mouse") hoverDay.value = "";
    }
    function tapTile(d, e) {
      selectedDay.value = d;
      if (pinnedDay.value === d) {
        pinnedDay.value = "";
        hoverDay.value = "";
        return;
      }
      placeTip(e);
      pinnedDay.value = d;
    }
    const closeTipOutside = (e) => {
      if (e.target.closest && (e.target.closest(".wx-tile") || e.target.closest(".charts"))) return;
      pinnedDay.value = "";
      hoverDay.value = "";
      hoverIndex.value = null;
    };
    onMounted(() => document.addEventListener("click", closeTipOutside));
    onUnmounted(() => document.removeEventListener("click", closeTipOutside));

    const hourly = computed(() => hourlyForDay(weather.value && weather.value.hourly, selectedDay.value));
    const summary = computed(() => hourlySummary(hourly.value));
    const ticks = computed(() => hourTicks(hourly.value));
    const axes = computed(() => chartAxes(hourly.value));

    // The hour under the pointer or finger. All three charts share it, so the lines line up.
    const hoverIndex = ref(null);
    const cursorX = computed(() => {
      const n = hourly.value.length;
      if (hoverIndex.value == null || n < 2) return null;
      return ((hoverIndex.value * 300) / (n - 1)).toFixed(1);
    });
    const readout = computed(() => {
      const r = hourly.value[hoverIndex.value];
      if (!r) return "Move over a chart, or tap it, to read one hour.";
      return (
        r.hour + " · " + Math.round(r.temp) + "°F · " + r.precip.toFixed(2) + " in · " + Math.round(r.wind) + " mph"
      );
    });
    function point(e) {
      const n = hourly.value.length;
      if (n < 2) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
      const i = Math.round(x * (n - 1));
      // A click on the hour already shown closes the tooltip.
      if (e.type === "pointerdown" && hoverIndex.value === i) {
        hoverIndex.value = null;
        return;
      }
      hoverIndex.value = i;
    }
    // One tooltip for all three charts, placed at the hour under the cursor.
    const hourTip = computed(() => {
      const r = hourly.value[hoverIndex.value];
      if (!r) return null;
      const n = hourly.value.length;
      return {
        hour: r.hour,
        temp: Math.round(r.temp) + "°F",
        precip: r.precip.toFixed(2) + " in",
        wind: Math.round(r.wind) + " mph",
        pct: (hoverIndex.value / (n - 1)) * 100,
      };
    });
    // A finger lifting keeps the last hour read; a mouse leaving clears it.
    function leave(e) {
      if (e.pointerType !== "touch") hoverIndex.value = null;
    }
    watch(selectedDay, () => {
      hoverIndex.value = null;
    });
    const chart = computed(() => ({
      temp: linePoints(hourly.value.map((r) => r.temp), 300, 60),
      wind: linePoints(hourly.value.map((r) => r.wind), 300, 60),
      precip: barRects(hourly.value.map((r) => r.precip), 300, 60),
    }));

    async function loadWeather() {
      const t = trip.value;
      const win = forecastWindow.value;
      weatherError.value = "";
      if (!t || !hasCoords.value || !win) return;
      weatherLoading.value = true;
      try {
        const res = await fetch(
          forecastUrl({
            latitude: t.location.latitude,
            longitude: t.location.longitude,
            timeZone: tripTz.value,
            startDate: win.from,
            endDate: win.to,
          })
        );
        if (!res.ok) throw new Error("Forecast request failed (" + res.status + ")");
        const data = await res.json();
        weather.value = data;
        selectedDay.value = data.daily.time[0] || "";
      } catch (err) {
        weatherError.value = err.message;
      } finally {
        weatherLoading.value = false;
      }
    }

    // Runs when the tab opens, and again only if the trip, its location, or its dates change.
    watch(
      [weatherRange, trip],
      () => {
        const r = weatherRange.value;
        const key = JSON.stringify([tripTz.value, r, trip.value && trip.value.location]);
        if (r && key !== weatherKey) {
          weatherKey = key;
          loadWeather();
        }
      },
      { immediate: true }
    );

    return {
      weather,
      weatherRows,
      weatherError,
      weatherLoading,
      weatherRange,
      forecastWindow,
      opensOn,
      opensText,
      headerText,
      selectedRow,
      tripTz,
      tripEnded,
      selectedDay,
      hourly,
      summary,
      ticks,
      axes,
      hoverIndex,
      cursorX,
      readout,
      point,
      leave,
      chart,
      loadWeather,
      trip,
      hasCoords,
      dayLabel,
      wxWrap,
      tipRow,
      tipPos,
      showTip,
      hideTip,
      tapTile,
      hourTip,
    };
  },
};
