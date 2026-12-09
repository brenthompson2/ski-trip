// Trip form: name, timezone, location, and optional coordinates. Used to create a trip (header dialog)
// and to edit the selected trip (Overview). Not a tab, so it is registered as a component with props.
import { db, tripId, TIME_ZONES } from "../js/store.js";
import { collection, doc, serverTimestamp, setDoc, updateDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref } = Vue;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const emptyForm = () => ({ name: "", startDate: "", endDate: "", timezone: "Asia/Tokyo", locationName: "", latitude: "", longitude: "" });

export default {
  name: "TripForm",
  view: "views/trip-form.html",
  props: ["mode", "done"],
  setup(store, props) {
    const { user, trip, selectTrip } = store;

    // Edit starts from the trip on screen; create starts empty.
    const initial = () => {
      if (props.mode !== "edit" || !trip.value) return emptyForm();
      const t = trip.value;
      const loc = t.location || {};
      return {
        name: t.name || "",
        startDate: t.startDate || "",
        endDate: t.endDate || "",
        timezone: t.timezone || "Asia/Tokyo",
        locationName: loc.name || "",
        latitude: loc.latitude ?? "",
        longitude: loc.longitude ?? "",
      };
    };
    const form = ref(initial());
    const formError = ref("");

    // Latitude and longitude are optional, but if one is given the other must be too.
    function readForm() {
      const f = form.value;
      const name = f.name.trim();
      if (!name) return { error: "Give the trip a name." };
      // Dates are optional (YYYY-MM-DD from the date inputs); when both are given, the end can't be before the start.
      const startDate = f.startDate || "";
      const endDate = f.endDate || "";
      if ((startDate && !DATE_RE.test(startDate)) || (endDate && !DATE_RE.test(endDate))) {
        return { error: "Enter the dates as real calendar dates." };
      }
      if (startDate && endDate && endDate < startDate) return { error: "The end date can't be before the start date." };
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
      return { data: { name, startDate: startDate || null, endDate: endDate || null, timezone: f.timezone, location } };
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

    async function save() {
      formError.value = "";
      const { data, error } = readForm();
      if (error) return (formError.value = error);
      try {
        if (props.mode === "edit") {
          await updateDoc(doc(db, "trips", tripId), data);
        } else {
          await createTrip(data);
        }
        props.done();
      } catch (err) {
        formError.value = err.message;
      }
    }

    return {
      form,
      formError,
      save,
      cancel: () => props.done(),
      timeZones: TIME_ZONES,
    };
  },
};
