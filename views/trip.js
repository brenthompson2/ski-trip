// Trip: the selected trip's details. Admins create and delete trips. Admins and co-hosts edit details.
// Owners hand ownership to someone else; members can leave; anyone can join another trip with an invite.
import { db, tripId, TIME_ZONES } from "../js/store.js";
import {
  arrayRemove,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed } = Vue;

const emptyForm = () => ({ name: "", timezone: "Asia/Tokyo", locationName: "", latitude: "", longitude: "" });

// Subcollections of a trip, deleted before the trip doc itself.
const SUBCOLLECTIONS = ["members", "flights", "lodging", "links", "todos", "itinerary"];

export default {
  name: "Trip",
  view: "views/trip.html",
  setup(store) {
    const { user, trip, members, myUid, isAdmin, isMember, isOwner, canEdit, selectTrip, nameOf, inviteCode, joinError, joinTrip } = store;

    const form = ref(emptyForm());
    const formMode = ref(null); // "create", "edit", or null when the form is closed
    const tripError = ref("");
    const transferTo = ref("");

    const ownerName = computed(() => (trip.value ? nameOf(trip.value.ownerUid) : ""));
    // Anyone who could take over ownership: every member except the current owner.
    const otherMembers = computed(() =>
      trip.value ? members.value.filter((m) => m.id !== trip.value.ownerUid) : []
    );

    function openCreate() {
      form.value = emptyForm();
      formMode.value = "create";
      tripError.value = "";
    }
    function openEdit() {
      const t = trip.value;
      const loc = t.location || {};
      form.value = {
        name: t.name || "",
        timezone: t.timezone || "Asia/Tokyo",
        locationName: loc.name || "",
        latitude: loc.latitude ?? "",
        longitude: loc.longitude ?? "",
      };
      formMode.value = "edit";
      tripError.value = "";
    }
    function closeForm() {
      formMode.value = null;
    }

    // Latitude and longitude are optional, but if one is given the other must be too.
    function readForm() {
      const f = form.value;
      const name = f.name.trim();
      if (!name) return { error: "Give the trip a name." };
      const location = { name: f.locationName.trim() };
      const latText = String(f.latitude).trim();
      const lonText = String(f.longitude).trim();
      if (latText || lonText) {
        if (!latText || !lonText) return { error: "Enter both latitude and longitude, or neither." };
        const lat = Number(latText);
        const lon = Number(lonText);
        if (!(lat >= -90 && lat <= 90) || !(lon >= -180 && lon <= 180)) {
          return { error: "Latitude must be between -90 and 90, and longitude between -180 and 180." };
        }
        location.latitude = lat;
        location.longitude = lon;
      }
      return { data: { name, timezone: f.timezone, location } };
    }

    async function createTrip(data) {
      const u = user.value;
      const ref_ = doc(collection(db, "trips"));
      await setDoc(ref_, { ...data, ownerUid: u.uid, memberUids: [u.uid], createdAt: serverTimestamp() });
      await setDoc(doc(db, "trips", ref_.id, "members", u.uid), {
        displayName: u.displayName || u.email || "Admin",
        role: "owner",
      });
      await setDoc(doc(db, "users", u.uid, "memberships", ref_.id), { joinedAt: serverTimestamp() });
      selectTrip(ref_.id);
    }

    async function saveForm() {
      tripError.value = "";
      const { data, error } = readForm();
      if (error) return (tripError.value = error);
      try {
        if (formMode.value === "edit") {
          await updateDoc(doc(db, "trips", tripId), data);
        } else {
          await createTrip(data);
        }
        formMode.value = null;
      } catch (err) {
        tripError.value = err.message;
      }
    }

    // Order matters: the new owner is set first, so the old owner can then step down.
    async function transferOwnership() {
      tripError.value = "";
      const target = transferTo.value;
      if (!target) return (tripError.value = "Pick a member to hand the trip to.");
      if (!confirm("Hand ownership of this trip to " + nameOf(target) + "?")) return;
      const previous = trip.value.ownerUid;
      try {
        await updateDoc(doc(db, "trips", tripId), { ownerUid: target });
        await updateDoc(doc(db, "trips", tripId, "members", target), { role: "owner" });
        if (previous !== target) {
          await updateDoc(doc(db, "trips", tripId, "members", previous), { role: "member" });
        }
        transferTo.value = "";
      } catch (err) {
        tripError.value = err.message;
      }
    }

    // Leaving: drop my uid from the trip first, so access ends before my records are removed.
    async function leaveTrip() {
      tripError.value = "";
      if (!confirm("Leave this trip? You will lose access to it.")) return;
      const id = tripId;
      const uid = myUid.value;
      try {
        await updateDoc(doc(db, "trips", id), { memberUids: arrayRemove(uid) });
        await deleteDoc(doc(db, "trips", id, "members", uid));
        await deleteDoc(doc(db, "users", uid, "memberships", id));
      } catch (err) {
        tripError.value = err.message;
      }
    }

    // Admin only. Children first, so a failure part way leaves the trip doc and its members still visible for a retry.
    async function deleteTrip() {
      tripError.value = "";
      if (!isAdmin.value) return (tripError.value = "Only admins can delete trips.");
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
      } catch (err) {
        tripError.value = err.message;
      }
    }

    return {
      trip,
      members,
      isAdmin,
      isMember,
      isOwner,
      canEdit,
      ownerName,
      otherMembers,
      form,
      formMode,
      tripError,
      transferTo,
      timeZones: TIME_ZONES,
      openCreate,
      openEdit,
      closeForm,
      saveForm,
      transferOwnership,
      leaveTrip,
      deleteTrip,
      inviteCode,
      joinError,
      joinTrip,
    };
  },
};
