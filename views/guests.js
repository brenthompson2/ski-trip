// Guests: the members of the trip. Admin-only invites, since the rules allow only admins to create them.
import { db, tripId } from "../js/store.js";
import { addDoc, collection, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref } = Vue;

export default {
  name: "Guests",
  view: "views/guests.html",
  setup({ members, isAdmin, myUid }) {
    const newInviteCode = ref("");
    const inviteError = ref("");

    async function createInvite() {
      inviteError.value = "";
      try {
        const invite = await addDoc(collection(db, "invites"), { tripId, createdAt: serverTimestamp() });
        newInviteCode.value = invite.id;
      } catch (err) {
        inviteError.value = err.message;
      }
    }

    return { members, isAdmin, myUid, newInviteCode, inviteError, createInvite };
  },
};
