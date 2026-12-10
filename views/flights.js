// Flights: anyone in the trip can add; only the author can change or delete.
import { db, tripId, TIME_ZONES, missing } from "../js/store.js";
import { reportSaveError } from "../js/status.js";
import { zonedToUtc } from "../js/lib/time.js";
import { flightRows, filterFlightRows, sortFlightRows, dayOf, timeOf } from "../js/lib/flights.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed, watch } = Vue;

// The last add request this page has answered. Kept outside setup so switching Plan segments does not reopen the form.
let lastAddRequest = 0;

const emptyFlight = () => ({
  direction: "arrival",
  airline: "",
  flightNumber: "",
  fromAirport: "",
  toAirport: "",
  departLocal: "",
  departTz: "America/Los_Angeles",
  arriveLocal: "",
  arriveTz: "Asia/Tokyo",
  confirmation: "",
  notes: "",
});

export default {
  name: "Flights",
  view: "views/flights.html",
  // Plan (phones) bumps addRequest when its + menu picks "Add a flight"; that opens the form here.
  props: ["addRequest"],
  setup({ flights, members, myUid, nameOf, canManage, tripTz }, props) {
    const flightForm = ref(emptyFlight());
    const editingFlightId = ref(null);
    const flightError = ref("");
    const showFlightForm = ref(false);

    // Every flight, as rows. The counts and the filters read these.
    const allRows = computed(() => flightRows(flights.value, members.value, tripTz.value));
    const countOf = (pred) => allRows.value.filter(pred).length;

    // Filters: direction, Mine, guests, and a text search. They all apply together.
    const flightTextFilter = ref("");
    const flightDirFilter = ref("all");
    const flightMine = ref(false);
    const flightUserFilter = ref([]);
    const flightFiltersOpen = ref(false);
    const flightSort = ref({ key: "departs", dir: "asc" });

    const filteredRows = computed(() =>
      filterFlightRows(allRows.value, {
        text: flightTextFilter.value,
        direction: flightDirFilter.value,
        uids: flightUserFilter.value,
        mineUid: flightMine.value ? myUid.value : null,
      })
    );

    // The grid: filtered rows, sorted by the picked column.
    const allFlightsRows = computed(() =>
      sortFlightRows(filteredRows.value, flightSort.value.key, flightSort.value.dir)
    );

    // The cards: the filtered flights, split into arrivals and departures, in departure order.
    const flightGroups = computed(() => {
      const rows = sortFlightRows(filteredRows.value, "departs", "asc");
      return [
        { title: "Arrivals", empty: "No arrivals.", items: rows.filter((r) => r.direction === "arrival").map((r) => r.flight) },
        { title: "Departures", empty: "No departures.", items: rows.filter((r) => r.direction === "departure").map((r) => r.flight) },
      ];
    });

    // Chip counts and the count line count every flight, so they do not shrink as filters narrow the list.
    const arrivalCount = computed(() => countOf((r) => r.direction === "arrival"));
    const departureCount = computed(() => countOf((r) => r.direction === "departure"));
    const dirChips = computed(() => [
      { key: "all", label: "All", count: allRows.value.length },
      { key: "arrival", label: "Arrivals", count: arrivalCount.value },
      { key: "departure", label: "Departures", count: departureCount.value },
    ]);
    const mineCount = computed(() => countOf((r) => r.uid === myUid.value));
    const guestChips = computed(() =>
      members.value.map((m) => ({ id: m.id, name: m.displayName, count: countOf((r) => r.uid === m.id) }))
    );
    const countLine = computed(() => {
      const n = allRows.value.length;
      return (
        n + (n === 1 ? " flight" : " flights") + " · " + arrivalCount.value + " arriving, " + departureCount.value + " departing"
      );
    });

    // Clicking the active column flips its direction; clicking another column sorts by it ascending.
    function sortBy(key) {
      const dir = flightSort.value.key === key && flightSort.value.dir === "asc" ? "desc" : "asc";
      flightSort.value = { key, dir };
    }
    const sortArrow = (key) =>
      flightSort.value.key !== key ? "" : flightSort.value.dir === "asc" ? " ▲" : " ▼";
    // A guest chip toggles that guest in the filter. No guests selected means everyone.
    function toggleUser(uid) {
      const ids = flightUserFilter.value;
      flightUserFilter.value = ids.includes(uid) ? ids.filter((id) => id !== uid) : [...ids, uid];
    }

    function editFlight(f) {
      editingFlightId.value = f.id;
      const { id, uid, createdAt, updatedAt, ...fields } = f;
      flightForm.value = fields;
      flightError.value = "";
    }
    function cancelFlightEdit() {
      editingFlightId.value = null;
      showFlightForm.value = false;
      flightForm.value = emptyFlight();
      flightError.value = "";
    }
    function openIfRequested(n) {
      if (!n || n === lastAddRequest) return;
      lastAddRequest = n;
      editingFlightId.value = null;
      flightForm.value = emptyFlight();
      flightError.value = "";
      showFlightForm.value = true;
    }
    openIfRequested(props.addRequest);
    watch(() => props.addRequest, openIfRequested);
    async function saveFlight() {
      flightError.value = missing(flightForm.value, [
        "airline", "flightNumber", "fromAirport", "toAirport", "departLocal", "arriveLocal",
      ]);
      if (flightError.value) return;
      const f = flightForm.value;
      if (zonedToUtc(f.arriveLocal, f.arriveTz) <= zonedToUtc(f.departLocal, f.departTz)) {
        return (flightError.value = "Arrival must be after departure (check each time zone).");
      }
      try {
        if (editingFlightId.value) {
          await updateDoc(doc(db, "trips", tripId, "flights", editingFlightId.value), {
            ...f,
            updatedAt: serverTimestamp(),
          });
        } else {
          await addDoc(collection(db, "trips", tripId, "flights"), {
            ...f,
            uid: myUid.value,
            createdAt: serverTimestamp(),
          });
        }
        cancelFlightEdit();
      } catch (err) {
        flightError.value = err.message;
      }
    }
    async function removeFlight(f) {
      try {
        await deleteDoc(doc(db, "trips", tripId, "flights", f.id));
      } catch (err) {
        reportSaveError(err, () => removeFlight(f));
      }
    }

    return {
      flights,
      flightForm,
      editingFlightId,
      flightError,
      showFlightForm,
      flightGroups,
      allFlightsRows,
      filteredRows,
      flightTextFilter,
      flightDirFilter,
      flightMine,
      flightUserFilter,
      flightFiltersOpen,
      dirChips,
      mineCount,
      guestChips,
      countLine,
      sortBy,
      sortArrow,
      toggleUser,
      timeZones: TIME_ZONES,
      myUid,
      nameOf,
      canManage,
      dayOf,
      timeOf,
      tripTz,
      editFlight,
      cancelFlightEdit,
      saveFlight,
      removeFlight,
    };
  },
};
