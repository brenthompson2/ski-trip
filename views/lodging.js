// Lodging: same pattern as flights. Anyone can add; only the author can change or delete.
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
  setup({ lodging, myUid, nameOf }) {
    const lodgingForm = ref(emptyLodging());
    const editingLodgingId = ref(null);
    const lodgingError = ref("");
    const showLodgingForm = ref(false);

    const sortedLodging = computed(() =>
      lodging.value
        .slice()
        .sort((a, b) => zonedToUtc(a.checkInLocal, a.checkInTz) - zonedToUtc(b.checkInLocal, b.checkInTz))
    );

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
            uid: myUid.value,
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
      timeZones: TIME_ZONES,
      myUid,
      nameOf,
      editLodging,
      cancelLodgingEdit,
      saveLodging,
      removeLodging,
    };
  },
};
