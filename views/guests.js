// Guests: the travelers, the trip's invite code, ownership, and leaving.
// Owners, co-hosts and admins manage roles and the invite code; only owners and admins hand the trip over (the rules agree).
// Members who are not the owner can leave. The owner can leave only after handing the trip over.
import { db, tripId } from "../js/store.js";
import { avatarStyle, initials } from "../js/lib/people.js";
import { reportSaveError } from "../js/status.js";
import { tripDays, guestSpan, arrivalLine, dayCells, dayHead } from "../js/lib/guests.js";
import { guestsOf } from "../js/lib/lodging.js";
import {
  arrayRemove,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed, watch, onUnmounted } = Vue;

// Invite codes: eight characters with no look-alikes (0/O, 1/I/L), shown as XXXX-XXXX.
const CODE_CHARS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const newCode = () =>
  Array.from({ length: 8 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
// Role names as the guests page shows them.
const ROLE_LABEL = { owner: "Owner", cohost: "Cohost", member: "Member" };
const roleLabel = (role) => ROLE_LABEL[role] || role;
const shortCode = (id) => (id.length === 8 ? id.slice(0, 4) + "-" + id.slice(4) : id);
// Newest first. An invite still being written has no time yet, so it counts as newest.
const newestMs = (i) => (i.createdAt ? i.createdAt.toMillis() : Infinity);
const byNewest = (a, b) => (newestMs(a) === newestMs(b) ? 0 : newestMs(a) > newestMs(b) ? -1 : 1);

export default {
  name: "Guests",
  view: "views/guests.html",
  setup({ members, flights, lodging, todos, isAdmin, canEdit, isOwner, isMember, trip, myUid, nameOf }) {
    const inviteError = ref("");
    const adminError = ref("");
    const invites = ref([]);
    const transferTo = ref("");
    const copied = ref(false);
    // Leaving needs the trip's name typed in, as deleting a trip does. The button stays disabled until it matches.
    const leaveName = ref("");
    const canLeave = () => !!trip.value && leaveName.value === trip.value.name;

    // Anyone who could take over ownership: every member except the current owner.
    const otherMembers = computed(() =>
      trip.value ? members.value.filter((m) => m.id !== trip.value.ownerUid) : []
    );

    // Admins, owners and co-hosts see this trip's invite codes live. Others never subscribe, since the rules refuse them.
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

    // One code per trip: the newest invite. Older ones are removed by refreshInvite.
    const currentInvite = computed(() => [...invites.value].sort(byNewest)[0] || null);
    const inviteCodeText = computed(() => (currentInvite.value ? shortCode(currentInvite.value.id) : ""));
    const createdText = computed(() => {
      const i = currentInvite.value;
      if (!i) return "";
      if (!i.createdAt) return "Creating…";
      return "Created " + i.createdAt.toDate().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    });

    // A new code replaces every code the trip has, so the old one stops working.
    async function refreshInvite() {
      inviteError.value = "";
      const id = newCode();
      try {
        await setDoc(doc(db, "invites", id), { tripId, createdAt: serverTimestamp() });
        for (const i of invites.value) {
          if (i.id !== id) await deleteDoc(doc(db, "invites", i.id));
        }
      } catch (err) {
        inviteError.value = err.message;
      }
    }

    async function copyCode() {
      try {
        await navigator.clipboard.writeText(inviteCodeText.value);
        copied.value = true;
        setTimeout(() => (copied.value = false), 1500);
      } catch (err) {
        inviteError.value = "Couldn't copy the code. Select it and copy it by hand.";
      }
    }

    // Counts for each traveler's card.
    const flightCount = (m) => flights.value.filter((f) => guestsOf(f).includes(m.id)).length;
    const todoCount = (m) => todos.value.filter((t) => t.uid === m.id).length;

    // The count line: travelers, and who has no flights yet, worded as the Plan page's note is.
    const missingNames = computed(() => members.value.filter((m) => flightCount(m) === 0).map((m) => m.displayName));
    // Guest by day: one row per traveler, one column per day of the trip.
    const days = computed(() => tripDays(trip.value, flights.value, lodging.value));
    const dayHeads = computed(() => days.value.map((d) => ({ date: d, head: dayHead(d) })));
    const guestRows = computed(() =>
      members.value.map((m) => {
        const span = guestSpan(m.id, flights.value, lodging.value, trip.value);
        return { id: m.id, name: m.displayName, line: arrivalLine(span), cells: dayCells(span, days.value) };
      })
    );

    const countLine = computed(() => {
      const n = members.value.length;
      const base = n + " traveler" + (n === 1 ? "" : "s");
      if (!missingNames.value.length) return base;
      const verb = missingNames.value.length === 1 ? " hasn't" : " haven't";
      return base + " · " + missingNames.value.join(", ") + verb + " added travel yet";
    });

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
      if (!target) return (adminError.value = "Pick a guest to hand the trip to.");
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
      if (!canLeave()) return;
      try {
        await updateDoc(doc(db, "trips", tripId), { memberUids: arrayRemove(myUid.value) });
        await deleteDoc(doc(db, "trips", tripId, "members", myUid.value));
        await deleteDoc(doc(db, "users", myUid.value, "memberships", tripId));
      } catch (err) {
        reportSaveError(err, () => leaveTrip());
      }
    }

    return {
      trip,
      members,
      isAdmin,
      isOwner,
      isMember,
      myUid,
      canEdit,
      avatarStyle,
      initials,
      roleLabel,
      otherMembers,
      transferTo,
      transferOwnership,
      leaveTrip,
      leaveName,
      canLeave,
      currentInvite,
      inviteCodeText,
      createdText,
      copied,
      copyCode,
      refreshInvite,
      inviteError,
      adminError,
      flightCount,
      todoCount,
      countLine,
      setRole,
      removeGuest,
      dayHeads,
      guestRows,
      days,
    };
  },
};
