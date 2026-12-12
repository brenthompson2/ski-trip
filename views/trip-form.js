// Trip form: name, timezone, location, and optional coordinates. Used to create a trip (header dialog)
// and to edit the selected trip (Overview). Not a tab, so it is registered as a component with props.
import { db, tripId, TIME_ZONES } from "../js/store.js";
import { TYPES, typeOf } from "../js/lib/flights.js";
import { PALETTES, DEFAULT_PALETTE, paletteOf, applyPalette } from "../js/palette.js";
import { collection, doc, serverTimestamp, setDoc, updateDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed, watch } = Vue;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// The device's timezone, so a new trip defaults to where the planner is; UTC when it is not in the list.
const deviceTz = () => {
  const z = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return TIME_ZONES.includes(z) ? z : "UTC";
};

const emptyForm = () => ({
  name: "", startDate: "", endDate: "", timezone: deviceTz(), locationName: "", latitude: "", longitude: "",
  palette: DEFAULT_PALETTE,
});

// Every problem with the form, keyed by field. Checking all fields at once lets the summary count them.
function validate(f) {
  const errors = {};
  const name = f.name.trim();
  if (!name) errors.name = "Give the trip a name.";

  // Dates are optional (YYYY-MM-DD from the date inputs); when both are given, the end can't be before the start.
  const startDate = f.startDate || "";
  const endDate = f.endDate || "";
  if (startDate && !DATE_RE.test(startDate)) errors.startDate = "Enter a real calendar date.";
  if (endDate && !DATE_RE.test(endDate)) errors.endDate = "Enter a real calendar date.";
  if (!errors.startDate && !errors.endDate && startDate && endDate && endDate < startDate) {
    errors.endDate = "The end date can't be before the start date.";
  }

  // Latitude and longitude are optional, but if one is given the other must be too.
  const latText = String(f.latitude).trim();
  const lonText = String(f.longitude).trim();
  if (latText || lonText) {
    if (!latText) errors.latitude = "Enter a latitude, or clear the longitude.";
    if (!lonText) errors.longitude = "Enter a longitude, or clear the latitude.";
    const lat = Number(latText);
    const lon = Number(lonText);
    if (latText && !(lat >= -90 && lat <= 90)) errors.latitude = "Latitude must be between -90 and 90.";
    if (lonText && !(lon >= -180 && lon <= 180)) errors.longitude = "Longitude must be between -180 and 180.";
  }
  return errors;
}

export default {
  name: "TripForm",
  view: "views/trip-form.html",
  props: ["mode", "done"],
  setup(store, props) {
    const { user, trip, selectTrip, flights, lodging } = store;

    // Edit starts from the trip on screen; create starts empty.
    const initial = () => {
      if (props.mode !== "edit" || !trip.value) return emptyForm();
      const t = trip.value;
      const loc = t.location || {};
      return {
        name: t.name || "",
        startDate: t.startDate || "",
        endDate: t.endDate || "",
        timezone: t.timezone || deviceTz(),
        locationName: loc.name || "",
        latitude: loc.latitude ?? "",
        longitude: loc.longitude ?? "",
        palette: paletteOf(t.palette),
      };
    };
    const form = ref(initial());
    const fieldErrors = ref({});
    const saveError = ref("");
    const saving = ref(false);
    // Edit only: flights and stays that fall outside the new dates. Saving shows them once; a second save goes ahead.
    const outsideItems = ref([]);
    watch(() => [form.value.startDate, form.value.endDate], () => (outsideItems.value = []));
    function outsideOf(f) {
      const start = f.startDate || "";
      const end = f.endDate || "";
      if (props.mode !== "edit" || (!start && !end)) return [];
      const outside = (v) => {
        const d = (v || "").slice(0, 10);
        return !!d && ((start && d < start) || (end && d > end));
      };
      const list = [];
      for (const x of flights.value) {
        if (outside(x.departLocal) || outside(x.arriveLocal)) {
          list.push(TYPES[typeOf(x)].label + " " + ([x.airline, x.flightNumber].filter(Boolean).join(" ") || "(no number)"));
        }
      }
      for (const x of lodging.value) {
        if (outside(x.checkInLocal) || outside(x.checkOutLocal)) list.push("Stay at " + (x.propertyName || "(no name)"));
      }
      return list;
    }

    // Owners and co-hosts see the trip colors. Everyone else leaves palette out of their saves.
    const showPalette = computed(
      () => props.mode === "edit" && (store.isOwner.value || store.myRole.value === "cohost")
    );
    // Choosing a palette previews it on the whole page at once. Cancel puts the saved one back.
    function choosePalette(id) {
      form.value.palette = id;
      applyPalette(id);
    }

    // The summary at the top of the form: how many things to fix, then each message.
    const errorList = computed(() => Object.values(fieldErrors.value));
    const summary = computed(() => {
      const n = errorList.value.length;
      return n === 1 ? "1 thing to fix before saving." : n + " things to fix before saving.";
    });

    function readForm() {
      const f = form.value;
      const data = {
        name: f.name.trim(),
        startDate: f.startDate || null,
        endDate: f.endDate || null,
        timezone: f.timezone,
        location: {
          name: f.locationName.trim(),
          ...(String(f.latitude).trim()
            ? { latitude: Number(f.latitude), longitude: Number(f.longitude) }
            : {}),
        },
      };
      if (props.mode === "create" || showPalette.value) data.palette = paletteOf(f.palette);
      return data;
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
      if (saving.value) return;
      saveError.value = "";
      const errors = validate(form.value);
      fieldErrors.value = errors;
      if (Object.keys(errors).length) return;
      const outside = outsideOf(form.value);
      if (outside.length && !outsideItems.value.length) {
        outsideItems.value = outside;
        return;
      }
      saving.value = true;
      try {
        const data = readForm();
        if (props.mode === "edit") {
          await updateDoc(doc(db, "trips", tripId), data);
        } else {
          await createTrip(data);
        }
        if (data.palette) applyPalette(data.palette);
        props.done();
      } catch (err) {
        // The dialog stays open with what was typed, so nothing is lost.
        saveError.value = err.message;
      } finally {
        saving.value = false;
      }
    }

    return {
      form,
      fieldErrors,
      errorList,
      summary,
      saveError,
      saving,
      outsideItems,
      save,
      cancel: () => {
        applyPalette(trip.value && trip.value.palette);
        props.done();
      },
      timeZones: TIME_ZONES,
      palettes: PALETTES,
      showPalette,
      choosePalette,
    };
  },
};
