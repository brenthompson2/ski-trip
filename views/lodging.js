// Lodging: same pattern as flights. Anyone can add; only the author can change or delete.
import { db, tripId, TIME_ZONES, missing, dayLabel } from "../js/store.js";
import { zonedToUtc, addDays } from "../js/lib/time.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed } = Vue;

const emptyLodging = () => ({
  propertyName: "",
  address: "",
  checkInLocal: "",
  checkInTz: "Asia/Tokyo",
  checkOutLocal: "",
  checkOutTz: "Asia/Tokyo",
  notes: "",
});

export default {
  name: "Lodging",
  view: "views/lodging.html",
  setup({ lodging, trip, myUid, nameOf, canManage }) {
    const lodgingForm = ref(emptyLodging());
    const editingLodgingId = ref(null);
    const lodgingError = ref("");
    const showLodgingForm = ref(false);

    const sortedLodging = computed(() =>
      lodging.value
        .slice()
        .sort((a, b) => zonedToUtc(a.checkInLocal, a.checkInTz) - zonedToUtc(b.checkInLocal, b.checkInTz))
    );

    // Nights covered: one segment per night of the trip (from the trip's start date up to, not including,
    // its end date). A night is covered when a stay checks in on or before it and checks out after it.
    // Dates are compared as YYYY-MM-DD strings, in each stay's own local dates.
    const nights = computed(() => {
      const t = trip.value;
      if (!t || !t.startDate || !t.endDate) return null;
      const list = [];
      for (let d = t.startDate; d < t.endDate; d = addDays(d, 1)) list.push(d);
      if (!list.length) return null;
      const days = list.map((date) => ({
        date,
        label: dayLabel(date),
        covered: lodging.value.some(
          (l) => l.checkInLocal && l.checkOutLocal &&
            l.checkInLocal.slice(0, 10) <= date && date < l.checkOutLocal.slice(0, 10)
        ),
      }));
      return { days, count: days.filter((d) => d.covered).length, total: days.length };
    });
    const nightsNeedDates = computed(() => Boolean(trip.value) && !(trip.value.startDate && trip.value.endDate));

    function editLodging(l) {
      editingLodgingId.value = l.id;
      const { id, uid, createdAt, updatedAt, ...fields } = l;
      lodgingForm.value = fields;
      lodgingError.value = "";
    }
    function cancelLodgingEdit() {
      editingLodgingId.value = null;
      showLodgingForm.value = false;
      lodgingForm.value = emptyLodging();
      lodgingError.value = "";
    }
    async function saveLodging() {
      lodgingError.value = missing(lodgingForm.value, [
        "propertyName", "checkInLocal", "checkOutLocal",
      ]);
      if (lodgingError.value) return;
      const l = lodgingForm.value;
      if (zonedToUtc(l.checkOutLocal, l.checkOutTz) <= zonedToUtc(l.checkInLocal, l.checkInTz)) {
        return (lodgingError.value = "Check-out must be after check-in (check each time zone).");
      }
      try {
        if (editingLodgingId.value) {
          await updateDoc(doc(db, "trips", tripId, "lodging", editingLodgingId.value), {
            ...l,
            updatedAt: serverTimestamp(),
          });
        } else {
          await addDoc(collection(db, "trips", tripId, "lodging"), {
            ...l,
            uid: myUid.value,
            createdAt: serverTimestamp(),
          });
        }
        cancelLodgingEdit();
      } catch (err) {
        lodgingError.value = err.message;
      }
    }
    async function removeLodging(l) {
      try {
        await deleteDoc(doc(db, "trips", tripId, "lodging", l.id));
      } catch (err) {
        lodgingError.value = err.message;
      }
    }

    return {
      lodging,
      lodgingForm,
      editingLodgingId,
      lodgingError,
      showLodgingForm,
      sortedLodging,
      nights,
      nightsNeedDates,
      timeZones: TIME_ZONES,
      myUid,
      nameOf,
      canManage,
      editLodging,
      cancelLodgingEdit,
      saveLodging,
      removeLodging,
    };
  },
};
