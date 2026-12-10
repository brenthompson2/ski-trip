// Timeline: the travel timeline. Flights and stays are laid out per member on a shared day axis.
// Not a tab of its own. The Overview page and the Plan page both show it.
import { zonedToUtc, localDate, addDays } from "../js/lib/time.js";
import { stayTz, stayLocalForTimeline, stayText } from "../js/lib/lodging.js";
import { dayLabel } from "../js/store.js";
import { initials } from "../js/lib/people.js";

const { ref, computed } = Vue;

// Roles counted in the headcount. A viewer role, when it exists, is left out.
const COUNTED_ROLES = ["owner", "cohost", "member"];

// Timeline layout, in pixels. ZOOM_DAY_PX lists the width of one day at each zoom level.
const ZOOM_DAY_PX = [40, 60, 90, 110, 150, 220, 320, 450, 640];
const ZOOM_DEFAULT = 3;
const LANE_H = 34;
const PILL_PX = 96;
const LABEL_PX = 110;

export default {
  name: "Timeline",
  view: "views/timeline.html",
  setup({ trip, flights, lodging, members, tripTz, myUid, nameOf }) {
    const selected = ref(null);

    // Each flight gives two markers (departure and arrival); each stay is a span.
    const ganttItems = computed(() => {
      const out = [];
      for (const f of flights.value) {
        out.push({
          key: f.id, kind: "flight", uid: f.uid, data: f, label: f.flightNumber,
          start: zonedToUtc(f.departLocal, f.departTz),
          end: zonedToUtc(f.arriveLocal, f.arriveTz),
          when: "Departs " + f.departLocal.replace("T", " ") + " (" + f.departTz + ") → " +
                "Arrives " + f.arriveLocal.replace("T", " ") + " (" + f.arriveTz + ")",
        });
      }
      for (const l of lodging.value) {
        const tz = stayTz(l, tripTz.value);
        out.push({
          key: l.id, kind: "lodging", uid: l.uid, data: l, label: l.propertyName,
          start: zonedToUtc(stayLocalForTimeline(l.checkInLocal, "in"), tz),
          end: zonedToUtc(stayLocalForTimeline(l.checkOutLocal, "out"), tz),
          when: stayText(l.checkInLocal) + " → " + stayText(l.checkOutLocal) + " (" + tz + ")",
        });
      }
      return out;
    });

    // Shared axis: from the day before the first item to the day after the last, in trip-local dates.
    const axis = computed(() => {
      if (!ganttItems.value.length) return null;
      const tz = tripTz.value;
      const times = ganttItems.value.flatMap((i) => [i.start, i.end ?? i.start]);
      const first = addDays(localDate(Math.min(...times), tz), -1);
      const last = addDays(localDate(Math.max(...times), tz), 1);
      const days = [];
      for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);
      return { days, startMs: zonedToUtc(first + "T00:00", tz) };
    });

    // Zoom: the day width changes with the zoom level; everything else re-lays out from it.
    const zoomIndex = ref(ZOOM_DEFAULT);
    const dayPx = computed(() => ZOOM_DAY_PX[zoomIndex.value]);
    const canZoomIn = computed(() => zoomIndex.value < ZOOM_DAY_PX.length - 1);
    const canZoomOut = computed(() => zoomIndex.value > 0);
    const zoomIn = () => canZoomIn.value && zoomIndex.value++;
    const zoomOut = () => canZoomOut.value && zoomIndex.value--;

    const xOf = (ms) => ((ms - axis.value.startMs) / 86400000) * dayPx.value;

    // One row per member. Items go into lanes so overlapping pills stack instead of hiding each other.
    const ganttRows = computed(() => {
      if (!axis.value) return [];
      return members.value.map((m) => {
        const its = ganttItems.value
          .filter((i) => i.uid === m.id)
          .map((i) => {
            const left = xOf(i.start);
            // Flight pills keep at least PILL_PX so the flight code fits; stays keep a small minimum.
            const width = i.end ? Math.max(xOf(i.end) - left, i.kind === "flight" ? PILL_PX : 24) : PILL_PX;
            return { ...i, left, width };
          })
          .sort((a, b) => a.left - b.left);
        const laneEnds = [];
        for (const it of its) {
          let lane = laneEnds.findIndex((end) => end <= it.left);
          if (lane === -1) lane = laneEnds.push(0) - 1;
          laneEnds[lane] = it.left + it.width + 6;
          it.lane = lane;
        }
        return { id: m.id, name: m.displayName, items: its, lanes: Math.max(1, laneEnds.length) };
      });
    });

    const selectItem = (it) => (selected.value = it);

    // Headcount: for each day, the counted travelers who are in the trip. A traveler is in the trip from their
    // first arrival (or stay check-in) to their last departure (or stay check-out). Stays count, since some
    // guests drive. Days run from the trip dates, widened to cover any flight or stay outside them.
    const headcount = computed(() => {
      const counted = members.value.filter((m) => COUNTED_ROLES.includes(m.role || "member"));
      if (!counted.length) return null;
      const tripStart = trip.value && trip.value.startDate;
      const tripEnd = trip.value && (trip.value.endDate || trip.value.startDate);
      const spans = counted.map((m) => {
        const starts = [];
        const ends = [];
        for (const f of flights.value) {
          if (f.uid !== m.id) continue;
          if (f.direction === "arrival") starts.push(f.arriveLocal.slice(0, 10));
          else ends.push(f.departLocal.slice(0, 10));
        }
        for (const l of lodging.value) {
          if (l.uid !== m.id) continue;
          if (l.checkInLocal) starts.push(l.checkInLocal.slice(0, 10));
          if (l.checkOutLocal) ends.push(l.checkOutLocal.slice(0, 10));
        }
        // A missing side falls back to the trip dates, so a traveler with only an arrival is still counted.
        const start = starts.length ? starts.sort()[0] : tripStart;
        const end = ends.length ? ends.sort().at(-1) : tripEnd;
        return { name: m.displayName || "Member", hasData: starts.length + ends.length > 0, start, end };
      });
      const dated = spans.filter((s) => s.start && s.end && s.hasData);
      const all = [tripStart, tripEnd, ...dated.flatMap((s) => [s.start, s.end])].filter(Boolean).sort();
      if (!all.length) return null;
      const days = [];
      for (let d = all[0]; d <= all.at(-1); d = addDays(d, 1)) days.push(d);
      const counts = days.map((d) => dated.filter((s) => s.start <= d && d <= s.end).length);
      const peak = Math.max(...counts);
      const shortDay = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
      return {
        total: counted.length,
        peak,
        range: shortDay(days[0]) + " – " + shortDay(days.at(-1)),
        days: days.map((d, i) => ({
          date: d,
          label: d.slice(8),
          count: counts[i],
          height: peak ? Math.round((counts[i] / peak) * 100) : 0,
        })),
        missing: spans.filter((s) => !s.hasData).map((s) => s.name),
      };
    });

    return {
      axis,
      ganttRows,
      dayPx,
      canZoomIn,
      canZoomOut,
      zoomIn,
      zoomOut,
      LANE_H,
      LABEL_PX,
      dayLabel,
      selected,
      selectItem,
      myUid,
      nameOf,
      lodging,
      headcount,
      initials,
    };
  },
};
