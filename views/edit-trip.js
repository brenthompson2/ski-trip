// Edit trip: the trip details form, and the Danger zone where the owner can delete the trip.
// Opened in a dialog from the sidebar (wide screens) or More (phones). Owners, co-hosts and
// admins can edit; only the owner sees the Danger zone.
import { db, tripId } from "../js/store.js";
import { collection, deleteDoc, doc, getDocs, query, where } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed } = Vue;

// Subcollections of a trip, deleted before the trip doc itself.
const SUBCOLLECTIONS = ["members", "flights", "lodging", "excursions", "packing", "links", "todos", "itinerary"];

export default {
  name: "EditTrip",
  view: "views/edit-trip.html",
  props: ["done"],
  setup({ trip, isOwner, selectTrip, tripOptions, members, flights, todos }, props) {
    const confirmName = ref("");
    const tripError = ref("");
    // The confirmation sheet opened from the Danger zone.
    const sheetOpen = ref(false);
    const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    // What deleting removes, as the sheet lists it.
    const countLines = computed(() => [
      plural(members.value.length, "guest"),
      `${plural(flights.value.length, "booking")} and ${plural(todos.value.length, "todo")}`,
      "Lodging, excursions, packing, links and invite codes",
    ]);

    // The delete button stays disabled until the typed name matches the trip name exactly.
    // Children first, so a failure part way leaves the trip doc and its members still visible for a retry.
    async function deleteTrip() {
      tripError.value = "";
      if (!trip.value || confirmName.value !== trip.value.name) return;
      const id = tripId;
      try {
        const memberIds = (await getDocs(collection(db, "trips", id, "members"))).docs.map((d) => d.id);
        for (const sub of SUBCOLLECTIONS) {
          const snap = await getDocs(collection(db, "trips", id, sub));
          for (const d of snap.docs) await deleteDoc(d.ref);
        }
        const invites = await getDocs(query(collection(db, "invites"), where("tripId", "==", id)));
        for (const d of invites.docs) await deleteDoc(d.ref);
        for (const uid of memberIds) await deleteDoc(doc(db, "users", uid, "memberships", id));
        await deleteDoc(doc(db, "trips", id));
        sheetOpen.value = false;
        props.done();
        // Move the view to another trip, if there is one.
        const next = tripOptions.value.find((o) => o.id !== id);
        if (next) selectTrip(next.id);
      } catch (err) {
        tripError.value = err.message;
      }
    }

    const canDelete = () => !!trip.value && confirmName.value === trip.value.name;

    return { trip, isOwner, confirmName, canDelete, tripError, deleteTrip, done: props.done, sheetOpen, countLines };
  },
};
