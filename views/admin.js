// Admin: delete the selected trip. Shown to owners, co-hosts and admins.
import { db, tripId } from "../js/store.js";
import { collection, deleteDoc, doc, getDocs, query, where } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref } = Vue;

// Subcollections of a trip, deleted before the trip doc itself.
const SUBCOLLECTIONS = ["members", "flights", "lodging", "links", "todos", "itinerary"];

export default {
  name: "Admin",
  view: "views/admin.html",
  managerOnly: true, // shown only to owners, co-hosts and admins
  setup({ trip, selectTrip, tripOptions }) {
    const tripError = ref("");

    // Children first, so a failure part way leaves the trip doc and its members still visible for a retry.
    async function deleteTrip() {
      tripError.value = "";
      if (!confirm("Delete this trip and everything in it? This cannot be undone.")) return;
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
        // Move the view to another trip, if there is one.
        const next = tripOptions.value.find((o) => o.id !== id);
        if (next) selectTrip(next.id);
      } catch (err) {
        tripError.value = err.message;
      }
    }

    return { trip, tripError, deleteTrip };
  },
};
