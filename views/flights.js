// Travel (flights, trains and cars): anyone in the trip can add; only the author can change or delete.
import { db, tripId, TIME_ZONES, missing } from "../js/store.js";
import { reportSaveError } from "../js/status.js";
import { zonedToUtc } from "../js/lib/time.js";
import { flightRows, filterFlightRows, sortFlightRows, dayOf, timeOf, cityOf, TYPES, typeOf } from "../js/lib/flights.js";
import { guestsOf } from "../js/lib/lodging.js";
import { avatarStyle, initials } from "../js/lib/people.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed, watch } = Vue;

// The last add request this page has answered. Kept outside setup so switching Trip segments does not reopen the form.
let lastAddRequest = 0;

const emptyFlight = () => ({
  type: "flight",
  direction: "arrival",
  airline: "",
  flightNumber: "",
  fromAirport: "",
  toAirport: "",
  departLocal: "",
  departTz: "America/Los_Angeles",
  // The arrival is a time on the departure day, unless multiDay is set; then arriveDate says which day.
  multiDay: false,
  arriveDate: "",
  arriveTime: "",
  arriveTz: "Asia/Tokyo",
  seat: "",
  driver: "",
  guestUids: [],
  confirmation: "",
  notes: "",
});

// The labels and placeholders that change with the kind. Trains and cars have no airports.
const FIELDS = {
  flight: { carrier: "Airline", number: "Flight number", from: "From airport (e.g. SFO)", to: "To airport (e.g. CTS)", numberRequired: true },
  train: { carrier: "Railway or operator", number: "Train number", from: "From station", to: "To station", numberRequired: true },
  car: { carrier: "Rental company", number: "", from: "Pick-up place", to: "Drop-off place", numberRequired: false },
};

export default {
  name: "Travel",
  view: "views/flights.html",
  // Trip (phones) bumps addRequest when its + menu picks "Add travel"; that opens the form here.
  props: ["addRequest"],
  setup({ flights, members, myUid, nameOf, canManage, tripTz }, props) {
    // A new item starts with its author as the traveler, when the author is in the trip.
    const freshFlight = () => ({
      ...emptyFlight(),
      guestUids: members.value.some((m) => m.id === myUid.value) ? [myUid.value] : [],
    });
    const flightForm = ref(freshFlight());
    const editingFlightId = ref(null);
    const flightError = ref("");
    const showFlightForm = ref(false);

    // Every flight, as rows. The counts and the filters read these.
    const allRows = computed(() => flightRows(flights.value, members.value, tripTz.value));
    const countOf = (pred) => allRows.value.filter(pred).length;

    // Filters: direction, guests, and a text search. They all apply together.
    const flightTextFilter = ref("");
    const flightDirFilter = ref([]);
    // Unset means "me" (the default); a picked list replaces it, and an empty list shows everyone.
    const flightUserFilter = ref(null);
    const personFilter = computed(() =>
      flightUserFilter.value ?? (members.value.some((m) => m.id === myUid.value) ? [myUid.value] : [])
    );
    const flightTypeFilter = ref([]);
    const flightFiltersOpen = ref(false);
    const flightSort = ref({ key: "departs", dir: "asc" });

    const filteredRows = computed(() =>
      filterFlightRows(allRows.value, {
        text: flightTextFilter.value,
        directions: flightDirFilter.value,
        types: flightTypeFilter.value,
        uids: personFilter.value,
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
        { title: "Transfers", empty: "No transfers.", items: rows.filter((r) => r.direction === "transfer").map((r) => r.flight) },
        { title: "Departures", empty: "No departures.", items: rows.filter((r) => r.direction === "departure").map((r) => r.flight) },
      ];
    });

    // Chip counts and the count line count every flight, so they do not shrink as filters narrow the list.
    const arrivalCount = computed(() => countOf((r) => r.direction === "arrival"));
    const departureCount = computed(() => countOf((r) => r.direction === "departure"));
    const transferCount = computed(() => countOf((r) => r.direction === "transfer"));
    const typeChips = computed(() =>
      Object.entries(TYPES).map(([key, t]) => ({ key, label: t.label + "s", count: countOf((r) => r.type === key) }))
    );
    const fieldSet = computed(() => FIELDS[typeOf(flightForm.value)]);
    const dirChips = computed(() => [
      { key: "arrival", label: "Arrivals", count: arrivalCount.value },
      { key: "transfer", label: "Transfers", count: transferCount.value },
      { key: "departure", label: "Departures", count: departureCount.value },
    ]);
    const guestChips = computed(() =>
      members.value.map((m) => ({ id: m.id, name: m.displayName, count: countOf((r) => r.travelers.includes(m.id)) }))
    );
    const countLine = computed(() => {
      const n = allRows.value.length;
      return n + (n === 1 ? " booking" : " bookings") + " · " + arrivalCount.value + " arriving, " + transferCount.value + " transferring, " + departureCount.value + " departing";
    });

    // Clicking the active column flips its direction; clicking another column sorts by it ascending.
    function sortBy(key) {
      const dir = flightSort.value.key === key && flightSort.value.dir === "asc" ? "desc" : "asc";
      flightSort.value = { key, dir };
    }
    const sortArrow = (key) =>
      flightSort.value.key !== key ? "" : flightSort.value.dir === "asc" ? " ▲" : " ▼";
    // A chip toggles its value in a filter. No chips selected in a group means everything in it.
    const toggleIn = (list, value) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
    const toggleDir = (key) => (flightDirFilter.value = toggleIn(flightDirFilter.value, key));

    // The traveler picker in the form, as the stay form has it.
    const toggleTraveler = (uid) => (flightForm.value.guestUids = toggleIn(flightForm.value.guestUids, uid));
    const allTravelersSelected = computed(
      () => members.value.length > 0 && members.value.every((m) => flightForm.value.guestUids.includes(m.id))
    );
    function selectAllTravelers() {
      flightForm.value.guestUids = members.value.map((m) => m.id);
    }
    // Under a card's avatars: "All 3 guests" when everyone is in, otherwise the names.
    const travelerLine = (f) => {
      const ids = guestsOf(f);
      if (members.value.length > 0 && ids.length === members.value.length) return "All " + ids.length + " guests";
      return ids.map((id) => nameOf(id)).join(", ");
    };
    const toggleType = (key) => (flightTypeFilter.value = toggleIn(flightTypeFilter.value, key));
    function toggleUser(uid) {
      flightUserFilter.value = toggleIn(personFilter.value, uid);
    }

    function editFlight(f) {
      editingFlightId.value = f.id;
      const { id, uid, createdAt, updatedAt, arriveLocal, ...stored } = f;
      const arriveDate = (arriveLocal || "").slice(0, 10);
      flightForm.value = {
        ...emptyFlight(),
        ...stored,
        type: typeOf(f),
        guestUids: guestsOf(f),
        multiDay: arriveDate !== (f.departLocal || "").slice(0, 10),
        arriveDate,
        arriveTime: (arriveLocal || "").slice(11, 16),
      };
      flightError.value = "";
    }
    function cancelFlightEdit() {
      editingFlightId.value = null;
      showFlightForm.value = false;
      flightForm.value = freshFlight();
      flightError.value = "";
    }
    function openIfRequested(n) {
      if (!n || n === lastAddRequest) return;
      lastAddRequest = n;
      editingFlightId.value = null;
      flightForm.value = freshFlight();
      flightError.value = "";
      showFlightForm.value = true;
    }
    openIfRequested(props.addRequest);
    watch(() => props.addRequest, openIfRequested);
    // Inside Plan (phones) the Plan + menu is the add button, so this page hides its own header row.
    const embedded = props.addRequest !== undefined;
    async function saveFlight() {
      const need = ["airline", "fromAirport", "toAirport", "departLocal", "arriveTime"];
      if (flightForm.value.multiDay) need.push("arriveDate");
      if (fieldSet.value.numberRequired) need.push("flightNumber");
      flightError.value = missing(flightForm.value, need);
      if (!flightError.value && !flightForm.value.guestUids.length) flightError.value = "Pick at least one traveler.";
      if (flightError.value) return;
      const { multiDay, arriveDate, arriveTime, ...f } = flightForm.value;
      f.arriveLocal = (multiDay ? arriveDate : f.departLocal.slice(0, 10)) + "T" + arriveTime;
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
      members,
      allTravelersSelected,
      selectAllTravelers,
      toggleTraveler,
      travelerLine,
      guestsOf,
      flightForm,
      editingFlightId,
      flightError,
      showFlightForm,
      flightGroups,
      allFlightsRows,
      filteredRows,
      flightTextFilter,
      flightDirFilter,
      flightTypeFilter,
      personFilter,
      typeChips,
      fieldSet,
      toggleType,
      types: TYPES,
      typeOf,
      flightFiltersOpen,
      dirChips,
      embedded,
      guestChips,
      countLine,
      sortBy,
      sortArrow,
      toggleUser,
      toggleDir,
      timeZones: TIME_ZONES,
      myUid,
      nameOf,
      canManage,
      dayOf,
      timeOf,
      cityOf,
      avatarStyle,
      initials,
      tripTz,
      editFlight,
      cancelFlightEdit,
      saveFlight,
      removeFlight,
    };
  },
};
