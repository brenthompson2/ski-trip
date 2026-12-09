// Guests: the members of the trip. Admins also manage roles, remove guests, and see invite codes.
// Invites can only be created by admins, since the rules allow only admins to write them.
import { db, tripId } from "../js/store.js";
import {
  addDoc,
  arrayRemove,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, watch, onUnmounted } = Vue;

export default {
  name: "Guests",
  view: "views/guests.html",
  setup({ members, isAdmin, myUid }) {
    const newInviteCode = ref("");
    const inviteError = ref("");
    const adminError = ref("");
    const invites = ref([]);

    async function createInvite() {
      inviteError.value = "";
      try {
        const invite = await addDoc(collection(db, "invites"), { tripId, createdAt: serverTimestamp() });
        newInviteCode.value = invite.id;
      } catch (err) {
        inviteError.value = err.message;
      }
    }

    // Admins see this trip's invite codes live. Non-admins never subscribe, since the rules refuse them.
    let stopInvites = null;
    watch(
      isAdmin,
      (admin) => {
        if (stopInvites) stopInvites();
        stopInvites = null;
        invites.value = [];
        if (!admin) return;
        stopInvites = onSnapshot(
          query(collection(db, "invites"), where("tripId", "==", tripId)),
          (snap) => (invites.value = snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
          (err) => (adminError.value = err.message)
        );
      },
      { immediate: true }
    );
    onUnmounted(() => stopInvites && stopInvites());

    // Created time for an invite; a fresh invite has no time yet until the server confirms it.
    const inviteTime = (i) => (i.createdAt ? i.createdAt.toDate().toLocaleString() : "just now");

    async function setRole(m, role) {
      adminError.value = "";
      try {
        await updateDoc(doc(db, "trips", tripId, "members", m.id), { role });
      } catch (err) {
        adminError.value = err.message;
      }
    }

    // Order matters: the uid leaves the trip first, so the guest loses access before their records go.
    async function removeGuest(m) {
      if (!confirm("Remove " + m.displayName + " from the trip?")) return;
      adminError.value = "";
      try {
        await updateDoc(doc(db, "trips", tripId), { memberUids: arrayRemove(m.id) });
        await deleteDoc(doc(db, "trips", tripId, "members", m.id));
        await deleteDoc(doc(db, "users", m.id, "memberships", tripId));
      } catch (err) {
        adminError.value = err.message;
      }
    }

    async function removeInvite(i) {
      adminError.value = "";
      try {
        await deleteDoc(doc(db, "invites", i.id));
      } catch (err) {
        adminError.value = err.message;
      }
    }

    return {
      members,
      isAdmin,
      myUid,
      newInviteCode,
      inviteError,
      adminError,
      invites,
      inviteTime,
      createInvite,
      setRole,
      removeGuest,
      removeInvite,
    };
  },
};
