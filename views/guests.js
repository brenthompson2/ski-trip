// Guests: the members of the trip. Owners, co-hosts and admins manage roles, remove guests, and see invite codes.
// Only owners and admins can hand the trip to another member (the rules agree); members (not owners) can leave.
// Owners, co-hosts and admins create and delete invites, as the rules allow.
import { db, tripId } from "../js/store.js";
import { avatarStyle, initials } from "../js/lib/people.js";
import { reportSaveError } from "../js/status.js";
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

const { ref, computed, watch, onUnmounted } = Vue;

export default {
  name: "Guests",
  view: "views/guests.html",
  setup({ members, isAdmin, canEdit, isOwner, isMember, trip, myUid, nameOf }) {
    const newInviteCode = ref("");
    const inviteError = ref("");
    const adminError = ref("");
    const invites = ref([]);
    const transferTo = ref("");

    // Anyone who could take over ownership: every member except the current owner.
    const otherMembers = computed(() =>
      trip.value ? members.value.filter((m) => m.id !== trip.value.ownerUid) : []
    );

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
      canEdit,
      (manager) => {
        if (stopInvites) stopInvites();
        stopInvites = null;
        invites.value = [];
        if (!manager) return;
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
        reportSaveError(err, () => setRole(m, role));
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
        reportSaveError(err, () => removeGuest(m));
      }
    }

    // Order matters: the new owner's role is set first, then the trip's owner, then the old owner steps down.
    // The rules let a co-host change the owner's own member doc only while it is not the trip's owner.
    async function transferOwnership() {
      adminError.value = "";
      const target = transferTo.value;
      if (!target) return (adminError.value = "Pick a member to hand the trip to.");
      if (!confirm("Hand ownership of this trip to " + nameOf(target) + "?")) return;
      const previous = trip.value.ownerUid;
      try {
        await updateDoc(doc(db, "trips", tripId, "members", target), { role: "owner" });
        await updateDoc(doc(db, "trips", tripId), { ownerUid: target });
        if (previous !== target) {
          await updateDoc(doc(db, "trips", tripId, "members", previous), { role: "member" });
        }
        transferTo.value = "";
      } catch (err) {
        adminError.value = err.message;
      }
    }

    // Leaving: drop my uid from the trip first, so access ends before my records are removed.
    async function leaveTrip() {
      adminError.value = "";
      if (!confirm("Leave this trip? You will lose access to it.")) return;
      try {
        await updateDoc(doc(db, "trips", tripId), { memberUids: arrayRemove(myUid.value) });
        await deleteDoc(doc(db, "trips", tripId, "members", myUid.value));
        await deleteDoc(doc(db, "users", myUid.value, "memberships", tripId));
      } catch (err) {
        reportSaveError(err, () => leaveTrip());
      }
    }

    async function removeInvite(i) {
      adminError.value = "";
      try {
        await deleteDoc(doc(db, "invites", i.id));
      } catch (err) {
        reportSaveError(err, () => removeInvite(i));
      }
    }

    return {
      members,
      isAdmin,
      isOwner,
      isMember,
      myUid,
      canEdit,
      avatarStyle,
      initials,
      otherMembers,
      transferTo,
      transferOwnership,
      leaveTrip,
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
