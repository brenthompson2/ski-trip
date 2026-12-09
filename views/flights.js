// Flights: anyone in the trip can add; only the author can change or delete.
import { db, tripId, TIME_ZONES, missing } from "../js/store.js";
import { zonedToUtc } from "../js/lib/time.js";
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
  setup({ flights, myUid, nameOf }) {
    const flightForm = ref(emptyFlight());
    const editingFlightId = ref(null);
    const flightError = ref("");
    const showFlightForm = ref(false);

    // Flights sorted by departure instant, so the list reads in trip order across zones.
    const sortedFlights = computed(() =>
      flights.value
        .slice()
        .sort((a, b) => zonedToUtc(a.departLocal, a.departTz) - zonedToUtc(b.departLocal, b.departTz))
    );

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
            uid: myUid.value,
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
        flightError.value = err.message;
      }
    }

    return {
      flights,
      flightForm,
      editingFlightId,
      flightError,
      showFlightForm,
      sortedFlights,
      timeZones: TIME_ZONES,
      myUid,
      nameOf,
      editFlight,
      cancelFlightEdit,
      saveFlight,
      removeFlight,
    };
  },
};
