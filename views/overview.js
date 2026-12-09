// Overview: the travel timeline. Flights and stays are laid out per member on a shared day axis.
import { zonedToUtc, localDate, addDays } from "../js/lib/time.js";
import { dayLabel } from "../js/store.js";

const { ref, computed } = Vue;

// Timeline layout, in pixels. ZOOM_DAY_PX lists the width of one day at each zoom level.
const ZOOM_DAY_PX = [40, 60, 90, 110, 150, 220, 320, 450, 640];
const ZOOM_DEFAULT = 3;
const LANE_H = 34;
const PILL_PX = 96;
const LABEL_PX = 110;

export default {
  name: "Overview",
  view: "views/overview.html",
  setup({ flights, lodging, members, tripTz, myUid, nameOf, trip, isOwner, canEdit }) {
    const selected = ref(null);

    // Trip details: owners, co-hosts and admins can edit them here, through the pencil icon.
    const editing = ref(false);
    const ownerName = computed(() => (trip.value ? nameOf(trip.value.ownerUid) : ""));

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
        out.push({
          key: l.id, kind: "lodging", uid: l.uid, data: l, label: l.propertyName,
          start: zonedToUtc(l.checkInLocal, l.checkInTz),
          end: zonedToUtc(l.checkOutLocal, l.checkOutTz),
          when: l.checkInLocal.replace("T", " ") + " (" + l.checkInTz + ") → " +
                l.checkOutLocal.replace("T", " ") + " (" + l.checkOutTz + ")",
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
            const width = i.end ? Math.max(xOf(i.end) - left, 24) : PILL_PX;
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
      trip,
      isOwner,
      editing,
      canEditTrip: canEdit,
      ownerName,
    };
  },
};
