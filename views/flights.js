// Flights: anyone in the trip can add; only the author can change or delete.
import { db, tripId, TIME_ZONES, missing } from "../js/store.js";
import { reportSaveError } from "../js/status.js";
import { zonedToUtc } from "../js/lib/time.js";
import { flightRows, filterFlightRows, sortFlightRows } from "../js/lib/flights.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed } = Vue;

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
  setup({ flights, members, myUid, nameOf, canManage }) {
    const flightForm = ref(emptyFlight());
    const editingFlightId = ref(null);
    const flightError = ref("");
    const showFlightForm = ref(false);

    // My flights are the cards, in departure order across zones.
    const myFlights = computed(() =>
      flights.value
        .filter((f) => f.uid === myUid.value)
        .slice()
        .sort((a, b) => zonedToUtc(a.departLocal, a.departTz) - zonedToUtc(b.departLocal, b.departTz))
    );

    // On wide screens the cards split into two columns: arrivals on the left, departures on the right.
    const flightGroups = computed(() => [
      { title: "Arrivals", empty: "No arrivals yet.", items: myFlights.value.filter((f) => f.direction === "arrival") },
      { title: "Departures", empty: "No departures yet.", items: myFlights.value.filter((f) => f.direction === "departure") },
    ]);

    // All flights grid: sorted by departure unless a column is picked; filters narrow the rows.
    const flightTextFilter = ref("");
    const flightDirFilter = ref("all");
    const flightUserFilter = ref([]);
    const flightUserOpen = ref(false);
    const flightSort = ref({ key: "departs", dir: "asc" });
    const allFlightsRows = computed(() =>
      sortFlightRows(
        filterFlightRows(flightRows(flights.value, members.value), {
          text: flightTextFilter.value,
          direction: flightDirFilter.value,
          uids: flightUserFilter.value,
        }),
        flightSort.value.key,
        flightSort.value.dir
      )
    );
    // Clicking the active column flips its direction; clicking another column sorts by it ascending.
    function sortBy(key) {
      const dir = flightSort.value.key === key && flightSort.value.dir === "asc" ? "desc" : "asc";
      flightSort.value = { key, dir };
    }
    const sortArrow = (key) =>
      flightSort.value.key !== key ? "" : flightSort.value.dir === "asc" ? " ▲" : " ▼";
    // Clicking a name toggles it in the filter. No names selected means everyone.
    function toggleUser(uid) {
      const ids = flightUserFilter.value;
      flightUserFilter.value = ids.includes(uid) ? ids.filter((id) => id !== uid) : [...ids, uid];
    }
    const userFilterLabel = computed(() => {
      const picked = members.value.filter((m) => flightUserFilter.value.includes(m.id)).map((m) => m.displayName);
      if (!picked.length) return "Everyone";
      return picked.length <= 2 ? picked.join(", ") : picked.length + " people";
    });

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
      myFlights,
      flightGroups,
      allFlightsRows,
      flightTextFilter,
      flightDirFilter,
      flightUserFilter,
      flightUserOpen,
      sortBy,
      sortArrow,
      toggleUser,
      userFilterLabel,
      timeZones: TIME_ZONES,
      myUid,
      nameOf,
      canManage,
      editFlight,
      cancelFlightEdit,
      saveFlight,
      removeFlight,
    };
  },
};
