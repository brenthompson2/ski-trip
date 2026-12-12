// Timeline: the travel timeline. Flights, trains, cars and stays are laid out per member on a shared day axis.
// Not a tab of its own. The Overview page shows it.
import { zonedToUtc, localDate, addDays } from "../js/lib/time.js";
import { stayLocalForTimeline, stayText, guestsOf, checkInZone, checkOutZone, nightsOf } from "../js/lib/lodging.js";
import { dayOf, timeOf, TYPES, typeOf } from "../js/lib/flights.js";
import { dayLabel } from "../js/store.js";
import { initials, avatarStyle } from "../js/lib/people.js";
import { excursionSpan, statusOf } from "../js/lib/excursions.js";

const { ref, computed, onMounted, onUnmounted } = Vue;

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
  // show: "headcount" (the who's-in-the-trip chart), "grid" (the gantt), "list" (the day list),
  // or "all" (the gantt and the day list, for phones).
  // guestsLink: whether the headcount shows its "View guests" link (the Guests page itself turns it off).
  props: ["show", "guestsLink"],
  setup({ trip, flights, lodging, excursions, members, tripTz, myUid, nameOf, navigate }, props) {
    const mode = computed(() => props.show || "all");
    // Excursions that are still on: a canceled one is left off the chart and the day list.
    const planned = computed(() => excursions.value.filter((e) => statusOf(e) !== "Canceled"));
    const showHeadcount = computed(() => mode.value === "headcount");
    const showGrid = computed(() => mode.value === "grid" || mode.value === "all");
    const showList = computed(() => mode.value === "list" || mode.value === "all");
    const listPhoneOnly = computed(() => mode.value === "all");
    const selected = ref(null);

    // Each flight gives two markers (departure and arrival); each stay is a span.
    const ganttItems = computed(() => {
      const out = [];
      for (const f of flights.value) {
        // One lane entry per traveler, as stays and excursions have.
        for (const uid of guestsOf(f)) {
          out.push({
            key: f.id + uid, kind: "flight", uid, data: f, label: f.flightNumber || f.airline,
            start: zonedToUtc(f.departLocal, f.departTz),
            end: zonedToUtc(f.arriveLocal, f.arriveTz),
            when: "Departs " + f.departLocal.replace("T", " ") + " (" + f.departTz + ") → " +
                  "Arrives " + f.arriveLocal.replace("T", " ") + " (" + f.arriveTz + ")",
          });
        }
      }
      for (const l of lodging.value) {
        const inTz = checkInZone(l, tripTz.value);
        const outTz = checkOutZone(l, tripTz.value);
        // A stay appears on each guest's row.
        for (const uid of guestsOf(l)) {
          out.push({
            key: l.id + uid, kind: "lodging", uid, data: l, label: l.propertyName,
            start: zonedToUtc(stayLocalForTimeline(l.checkInLocal, "in"), inTz),
            end: zonedToUtc(stayLocalForTimeline(l.checkOutLocal, "out"), outTz),
            when: stayText(l.checkInLocal) + " " + inTz + " → " + stayText(l.checkOutLocal) + " " + outTz,
          });
        }
      }
      for (const e of planned.value) {
        const { tz, start, end } = excursionSpan(e, tripTz.value);
        // An excursion appears on each attendee's row.
        for (const uid of guestsOf(e)) {
          out.push({
            key: e.id + uid, kind: "excursion", uid, data: e, label: e.title, start, end,
            when: statusOf(e) + " · " + e.startLocal.replace("T", " ") +
                  (e.endLocal ? " → " + e.endLocal.replace("T", " ") : "") + " " + tz,
          });
        }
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

    // The details dialog for the selected item: a tag, a title, labelled rows, and everyone it involves.
    const detail = computed(() => {
      const s = selected.value;
      if (!s) return null;
      const d = s.data;
      const people = (ids) => ids.map((id) => ({ id, name: nameOf(id) }));
      const tz = tripTz.value;
      if (s.kind === "flight") {
        const rows = [
          { label: "Departs", value: dayOf(d.departLocal) + " · " + timeOf(d.departLocal, d.departTz, "") },
          { label: "Arrives", value: dayOf(d.arriveLocal) + " · " + timeOf(d.arriveLocal, d.arriveTz, "") },
          { label: TYPES[typeOf(d)].label, value: [d.airline, d.flightNumber].filter(Boolean).join(" ") + " · " + d.fromAirport + " → " + d.toAirport },
          ...(d.seat ? [{ label: "Seat", value: d.seat }] : []),
          ...(d.driver ? [{ label: "Driver", value: d.driver }] : []),
        ];
        if (d.confirmation && guestsOf(d).includes(myUid.value)) rows.push({ label: "Confirmation", value: d.confirmation });
        return { tag: TYPES[typeOf(d)].label, title: d.flightNumber || d.airline, rows, people: people(guestsOf(d)), peopleLabel: "Travelers" };
      }
      if (s.kind === "excursion") {
        const { tz: ownTz } = excursionSpan(d, tz);
        const timed = d.startLocal.includes("T");
        let when = dayOf(d.startLocal) + (timed ? " · " + timeOf(d.startLocal, ownTz, tz) : "");
        if (d.endLocal) {
          const endPart = [d.endLocal.slice(0, 10) === d.startLocal.slice(0, 10) ? "" : dayOf(d.endLocal),
            d.endLocal.includes("T") ? timeOf(d.endLocal, ownTz, tz) : ""].filter(Boolean).join(" · ");
          if (endPart) when += " → " + endPart;
        }
        const rows = [{ label: "When", value: when }];
        if (d.place) rows.push({ label: "Where", value: d.place });
        return { tag: "Excursion", title: d.title, rows, status: statusOf(d), people: people(guestsOf(d)), peopleLabel: "Who's going", note: d.notes };
      }
      // A stay.
      const inTz = checkInZone(d, tz);
      const outTz = checkOutZone(d, tz);
      const rows = [];
      if (d.checkInLocal) rows.push({ label: "Check in", value: dayOf(d.checkInLocal) + (d.checkInLocal.includes("T") ? " · " + timeOf(d.checkInLocal, inTz, tz) : "") });
      if (d.checkOutLocal) rows.push({ label: "Check out", value: dayOf(d.checkOutLocal) + (d.checkOutLocal.includes("T") ? " · " + timeOf(d.checkOutLocal, outTz, tz) : "") });
      const nights = nightsOf(d);
      if (nights) rows.push({ label: "Nights", value: nights + (nights === 1 ? " night" : " nights") });
      if (d.address) rows.push({ label: "Address", value: d.address });
      return { tag: "Stay", title: d.propertyName, rows, people: people(guestsOf(d)), peopleLabel: "Who's staying", note: d.notes };
    });

    // Every day the trip covers: the trip dates, widened to any flight or stay outside them.
    // The headcount and the day list both use it.
    const dayRange = computed(() => {
      const dates = [];
      if (trip.value) dates.push(trip.value.startDate, trip.value.endDate || trip.value.startDate);
      for (const f of flights.value) dates.push(f.departLocal.slice(0, 10), f.arriveLocal.slice(0, 10));
      for (const l of lodging.value) dates.push(l.checkInLocal?.slice(0, 10), l.checkOutLocal?.slice(0, 10));
      const valid = dates.filter(Boolean).sort();
      if (!valid.length) return [];
      const days = [];
      for (let d = valid[0]; d <= valid.at(-1); d = addDays(d, 1)) days.push(d);
      return days;
    });

    // Day list (phones, under the grid): each flight shows on its departure and arrival days, and each stay
    // on its check-in and check-out days. Times show their zone name only when it differs from the trip's.
    const zoneName = (tz, ms) => {
      if (tz === tripTz.value) return "";
      const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" })
        .formatToParts(new Date(ms)).find((p) => p.type === "timeZoneName");
      return " " + (part ? part.value : tz);
    };
    const clock = (local) =>
      new Date(local + ":00Z").toLocaleTimeString("en-US", { timeZone: "UTC", hour: "numeric", minute: "2-digit" });
    const entries = computed(() => {
      const out = [];
      for (const f of flights.value) {
        const dep = zonedToUtc(f.departLocal, f.departTz);
        const arr = zonedToUtc(f.arriveLocal, f.arriveTz);
        // The first traveler's avatar stands for the trip; the names of everyone travelling are in the text.
        const guest = guestsOf(f)[0];
        const guestNames = guestsOf(f).map((g) => nameOf(g)).join(", ");
        out.push({
          key: f.id + "d", kind: "flight", icon: TYPES[typeOf(f)].icon, uid: guest, ms: dep, date: f.departLocal.slice(0, 10),
          title: (f.flightNumber || f.airline) + " · " + f.fromAirport + " → " + f.toAirport,
          sub: "Departs " + clock(f.departLocal) + zoneName(f.departTz, dep) + " · " + guestNames,
        });
        out.push({
          key: f.id + "a", kind: "flight", icon: TYPES[typeOf(f)].icon, uid: guest, ms: arr, date: f.arriveLocal.slice(0, 10),
          title: (f.flightNumber || f.airline) + " arrives · " + f.toAirport,
          sub: "Arrives " + clock(f.arriveLocal) + zoneName(f.arriveTz, arr) + " · " + guestNames,
        });
      }
      for (const l of lodging.value) {
        const inTz = checkInZone(l, tripTz.value);
        const outTz = checkOutZone(l, tripTz.value);
        // The first guest's avatar stands for the stay; the names of all guests are in the text.
        const guest = guestsOf(l)[0];
        const guestNames = guestsOf(l).map((g) => nameOf(g)).join(", ");
        if (l.checkInLocal) {
          const ms = zonedToUtc(stayLocalForTimeline(l.checkInLocal, "in"), inTz);
          out.push({
            key: l.id + "i", kind: "lodging", uid: guest, ms, date: l.checkInLocal.slice(0, 10), title: l.propertyName,
            sub: "Check in" + (l.checkInLocal.includes("T") ? " " + clock(l.checkInLocal) : "") + zoneName(inTz, ms) + " · " + guestNames,
          });
        }
        if (l.checkOutLocal) {
          const ms = zonedToUtc(stayLocalForTimeline(l.checkOutLocal, "out"), outTz);
          out.push({
            key: l.id + "o", kind: "lodging", uid: guest, ms, date: l.checkOutLocal.slice(0, 10), title: l.propertyName,
            sub: "Check out" + (l.checkOutLocal.includes("T") ? " " + clock(l.checkOutLocal) : "") + zoneName(outTz, ms) + " · " + guestNames,
          });
        }
      }
      for (const e of planned.value) {
        const { tz, start } = excursionSpan(e, tripTz.value);
        // The first attendee's avatar stands for the excursion; the names of everyone going are in the text.
        const guestNames = guestsOf(e).map((g) => nameOf(g)).join(", ");
        const timed = e.startLocal.includes("T");
        out.push({
          key: e.id + "x", kind: "excursion", uid: guestsOf(e)[0], ms: start, date: e.startLocal.slice(0, 10), title: e.title,
          sub: (timed ? "Starts " + clock(e.startLocal) + zoneName(tz, start) : "Time not set") +
               " · " + statusOf(e) + (e.place ? " · " + e.place : "") + " · " + guestNames,
        });
      }
      return out.sort((a, b) => a.ms - b.ms);
    });

    // The day list: the headcount's days, plus any day an excursion falls on outside them.
    const listDays = computed(() => {
      const dates = [...dayRange.value];
      for (const e of planned.value) dates.push(e.startLocal.slice(0, 10), (e.endLocal || e.startLocal).slice(0, 10));
      const valid = dates.filter(Boolean).sort();
      if (!valid.length) return [];
      const days = [];
      for (let d = valid[0]; d <= valid.at(-1); d = addDays(d, 1)) days.push(d);
      return days;
    });

    // One block per day, with runs of two or more empty days folded into one quiet row.
    // A single empty day stays a day with "Nothing planned".
    const expandedQuiet = ref([]);
    const toggleQuiet = (key) =>
      (expandedQuiet.value = expandedQuiet.value.includes(key)
        ? expandedQuiet.value.filter((k) => k !== key)
        : [...expandedQuiet.value, key]);
    const dayBlocks = computed(() => {
      const byDate = new Map();
      for (const e of entries.value) byDate.set(e.date, [...(byDate.get(e.date) || []), e]);
      const start = trip.value && trip.value.startDate;
      const dayNo = (d) => (start ? Math.round((Date.parse(d) - Date.parse(start)) / 86400000) + 1 : 0);
      const blocks = [];
      let run = null;
      for (const d of listDays.value) {
        const items = byDate.get(d) || [];
        if (items.length) {
          run = null;
          blocks.push({ type: "day", key: d, date: d, label: dayLabel(d), dayNo: dayNo(d), items });
          continue;
        }
        if (!run) {
          run = { type: "quiet", key: "q" + d, from: d, to: d, days: [] };
          blocks.push(run);
        }
        run.to = d;
        run.days.push(d);
      }
      return blocks.map((b) => {
        if (b.type !== "quiet") return b;
        if (b.days.length >= 2) {
          return { ...b, label: dayLabel(b.from) + " – " + dayLabel(b.to) + " · " + b.days.length + " quiet days" };
        }
        return { type: "day", key: b.days[0], date: b.days[0], label: dayLabel(b.days[0]), dayNo: dayNo(b.days[0]), items: [] };
      });
    });

    // Headcount: for each day, the counted travelers who are in the trip. A traveler is in the trip from their
    // first arrival (or stay check-in) to their last departure (or stay check-out). Stays count, since some
    // guests drive. Days run from the trip dates, widened to cover any flight or stay outside them.
    // Tooltip for a headcount day: shows on hover, and stays open when tapped. It is placed over the card, centred on the day.
    const hcCard = ref(null);
    const hcHover = ref(null);
    const hcPinned = ref(null);
    const tipAt = (date, ev) => {
      const card = hcCard.value.getBoundingClientRect();
      const btn = ev.currentTarget.getBoundingClientRect();
      const left = Math.min(Math.max(0, btn.left - card.left + btn.width / 2 - 80), card.width - 170);
      return { date, left };
    };
    const showHcTip = (d, ev) => (hcHover.value = tipAt(d, ev));
    const hideHcTip = () => (hcHover.value = null);
    // A second tap on the same day closes it. Tapping anywhere outside a day column also closes it.
    const pinHcDay = (d, ev) => {
      if (hcPinned.value?.date === d) {
        hcPinned.value = null;
        hcHover.value = null;
      } else {
        hcPinned.value = tipAt(d, ev);
      }
    };
    const hcTip = computed(() => {
      const t = hcPinned.value || hcHover.value;
      const day = t && headcount.value && headcount.value.days.find((x) => x.date === t.date);
      return day ? { ...t, day } : null;
    });
    const closeHcTipOutside = (e) => {
      if (e.target.closest && e.target.closest(".hc-col")) return;
      hcPinned.value = null;
      hcHover.value = null;
    };
    onMounted(() => document.addEventListener("click", closeHcTipOutside));
    onUnmounted(() => document.removeEventListener("click", closeHcTipOutside));

    const headcount = computed(() => {
      const counted = members.value.filter((m) => COUNTED_ROLES.includes(m.role || "member"));
      if (!counted.length) return null;
      const tripStart = trip.value && trip.value.startDate;
      const tripEnd = trip.value && (trip.value.endDate || trip.value.startDate);
      const spans = counted.map((m) => {
        const starts = [];
        const ends = [];
        for (const f of flights.value) {
          if (!guestsOf(f).includes(m.id)) continue;
          // Transfers happen inside the trip, so they do not widen the span.
          if (f.direction === "arrival") starts.push(f.arriveLocal.slice(0, 10));
          else if (f.direction === "departure") ends.push(f.departLocal.slice(0, 10));
        }
        for (const l of lodging.value) {
          if (!guestsOf(l).includes(m.id)) continue;
          if (l.checkInLocal) starts.push(l.checkInLocal.slice(0, 10));
          if (l.checkOutLocal) ends.push(l.checkOutLocal.slice(0, 10));
        }
        // A missing side falls back to the trip dates, so a traveler with only an arrival is still counted.
        const start = starts.length ? starts.sort()[0] : tripStart;
        const end = ends.length ? ends.sort().at(-1) : tripEnd;
        return { name: m.displayName || "Member", hasData: starts.length + ends.length > 0, start, end };
      });
      const dated = spans.filter((s) => s.start && s.end && s.hasData);
      const days = dayRange.value;
      if (!days.length) return null;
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
          names: dated.filter((s) => s.start <= d && d <= s.end).map((s) => s.name),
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
      showGuestsLink: computed(() => props.guestsLink !== false),
      selected,
      detail,
      selectItem,
      myUid,
      nameOf,
      lodging,
      headcount,
      showHeadcount,
      navigate,
      initials,
      avatarStyle,
      dayBlocks,
      expandedQuiet,
      toggleQuiet,
      showGrid,
      showList,
      listPhoneOnly,
      hcCard,
      hcTip,
      hcPinned,
      showHcTip,
      hideHcTip,
      pinHcDay,
      statusOf,
      dayLabel,
    };
  },
};
