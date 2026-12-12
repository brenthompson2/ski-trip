// Excursions: one shared event per activity. Anyone in the trip can add one; the author, owners, co-hosts
// and admins can edit or delete it. Cards filter by guest and by status.
import { db, tripId, TIME_ZONES } from "../js/store.js";
import { reportSaveError } from "../js/status.js";
import { STATUSES, statusOf, statusCounts, filterExcursions } from "../js/lib/excursions.js";
import { guestsOf } from "../js/lib/lodging.js";
import { dayOf, timeOf } from "../js/lib/flights.js";
import { avatarStyle, initials } from "../js/lib/people.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed, watch } = Vue;

// The last add request this page answered. Kept outside setup so switching Trip segments does not reopen the form.
let lastAddRequest = 0;

// The form works with separate date and time fields. The stored values are combined in saveExcursion().
const emptyExcursion = (tz) => ({
  title: "",
  place: "",
  startDate: "",
  startTime: "",
  // A single-day excursion ends on its start date; multiDay turns on a separate end date.
  multiDay: false,
  endDate: "",
  endTime: "",
  tz,
  status: "Idea",
  guestUids: [],
  notes: "",
});

// "2026-12-11" and "17:00" become "2026-12-11T17:00"; a missing time leaves just the date.
const joinLocal = (date, time) => (date ? (time ? date + "T" + time : date) : "");

export default {
  name: "Excursions",
  view: "views/excursions.html",
  // Trip (phones) bumps addRequest when its + menu picks "Add an excursion"; that opens the form here.
  props: ["addRequest"],
  setup({ excursions, trip, members, myUid, isMember, nameOf, canManage, tripTz }, props) {
    const defaultTz = () => (trip.value && trip.value.timezone) || "Asia/Tokyo";
    // A new excursion starts with its author as one of the people going, when the author is in the trip.
    const freshForm = () => ({ ...emptyExcursion(defaultTz()), guestUids: myUid.value && isMember.value ? [myUid.value] : [] });
    const form = ref(freshForm());
    const editingId = ref(null);
    const error = ref("");
    // The form's problems, keyed by field: the summary lists them, and each field shows its own.
    const fieldErrors = ref({});
    const errorList = computed(() => Object.values(fieldErrors.value));
    const summary = computed(() => {
      const n = errorList.value.length;
      return n === 1 ? "1 thing to fix before saving." : n + " things to fix before saving.";
    });
    const showForm = ref(false);

    function openIfRequested(n) {
      if (!n || n === lastAddRequest) return;
      lastAddRequest = n;
      editingId.value = null;
      form.value = freshForm();
      error.value = "";
      fieldErrors.value = {};
      showForm.value = true;
    }
    openIfRequested(props.addRequest);
    watch(() => props.addRequest, openIfRequested);
    // Inside Trip (phones) the Trip + menu is the add button, so this page hides its own.
    const embedded = props.addRequest !== undefined;

    // Filters: a guest chip keeps the excursions that guest is going to; a status chip keeps that status.
    // Nothing chosen shows everything.
    const guestFilter = ref([]);
    const statusFilter = ref([]);
    const toggle = (list, value) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
    const toggleGuestFilter = (uid) => (guestFilter.value = toggle(guestFilter.value, uid));
    const toggleStatusFilter = (s) => (statusFilter.value = toggle(statusFilter.value, s));
    const counts = computed(() => statusCounts(excursions.value));
    // Chip counts cover every excursion, so they do not shrink as filters narrow the list.
    const guestCounts = computed(() =>
      members.value.map((m) => ({ id: m.id, name: m.displayName, count: excursions.value.filter((e) => guestsOf(e).includes(m.id)).length }))
    );
    const countLine = computed(() => {
      const n = excursions.value.length;
      return n + (n === 1 ? " excursion" : " excursions") + " · " + counts.value.Booked + " booked · " + (counts.value.Idea + counts.value.Planned) + " still ideas";
    });
    // The search matches the name, the place, and the names of the people going. Empty matches everything.
    const textFilter = ref("");
    const filtersOpen = ref(false);
    const visible = computed(() => {
      const q = textFilter.value.trim().toLowerCase();
      return filterExcursions(excursions.value, { guests: guestFilter.value, statuses: statusFilter.value })
        .filter((e) => !q || [e.title, e.place, ...guestsOf(e).map((id) => nameOf(id))].join(" ").toLowerCase().includes(q))
        .slice()
        .sort((a, b) => (a.startLocal || "").localeCompare(b.startLocal || ""));
    });
    const filtering = computed(() => guestFilter.value.length > 0 || statusFilter.value.length > 0 || textFilter.value.trim() !== "");

    // The form's fields, filled from a stored excursion. Edit and Copy both start from this.
    function formFrom(e) {
      const [startDate, startTime = ""] = (e.startLocal || "").split("T");
      const [endDate, endTime = ""] = (e.endLocal || "").split("T");
      return {
        title: e.title || "",
        place: e.place || "",
        startDate,
        startTime,
        multiDay: !!endDate && endDate !== startDate,
        endDate: endDate || "",
        endTime,
        tz: e.tz || defaultTz(),
        status: statusOf(e),
        guestUids: guestsOf(e),
        notes: e.notes || "",
      };
    }
    function editExcursion(e) {
      editingId.value = e.id;
      form.value = formFrom(e);
      error.value = "";
    }
    // Copy opens the add form, filled from this excursion. Saving adds a new excursion with its author as you.
    function copyExcursion(e) {
      editingId.value = null;
      form.value = formFrom(e);
      error.value = "";
      fieldErrors.value = {};
      showForm.value = true;
    }
    function cancelEdit() {
      editingId.value = null;
      showForm.value = false;
      form.value = freshForm();
      error.value = "";
      fieldErrors.value = {};
    }
    function toggleGuest(uid) {
      form.value.guestUids = toggle(form.value.guestUids, uid);
    }
    // "Select all" in the form: everyone in the trip is going.
    const allGuestsSelected = computed(
      () => members.value.length > 0 && members.value.every((m) => form.value.guestUids.includes(m.id))
    );
    function selectAllGuests() {
      form.value.guestUids = members.value.map((m) => m.id);
    }
    // The line under a card's avatars: "All 3 guests" when everyone is going, otherwise the names.
    const guestLine = (e) => {
      const ids = guestsOf(e);
      if (members.value.length > 0 && ids.length === members.value.length) return "All " + ids.length + " guests";
      return ids.map((id) => nameOf(id)).join(", ");
    };

    async function saveExcursion() {
      const f = form.value;
      const errors = {};
      if (!f.title.trim()) errors.title = "Enter a name for this excursion.";
      if (!f.startDate) errors.startDate = "Pick a date.";
      if (f.multiDay && !f.endDate) errors.endDate = "Pick an end date, or untick multi-day.";
      if (f.multiDay && f.endDate && f.startDate && f.endDate < f.startDate) errors.endDate = "The end can't be before the start.";
      if (!f.multiDay && f.startTime && f.endTime && f.endTime <= f.startTime) errors.endTime = "The end time must be after the start.";
      if (!f.guestUids.length) errors.guests = "Pick at least one person.";
      fieldErrors.value = errors;
      if (Object.keys(errors).length) return;
      const data = {
        title: f.title.trim(),
        place: f.place.trim(),
        startLocal: joinLocal(f.startDate, f.startTime),
        // A single-day excursion keeps the start date as its end, so the timeline gives it the default 09:00 to 17:00.
        endLocal: joinLocal(f.multiDay ? f.endDate : f.startDate, f.endTime),
        tz: f.tz,
        status: f.status,
        guestUids: f.guestUids,
        notes: f.notes,
      };
      try {
        if (editingId.value) {
          await updateDoc(doc(db, "trips", tripId, "excursions", editingId.value), {
            ...data,
            updatedAt: serverTimestamp(),
          });
        } else {
          await addDoc(collection(db, "trips", tripId, "excursions"), {
            ...data,
            uid: myUid.value,
            createdAt: serverTimestamp(),
          });
        }
        cancelEdit();
      } catch (err) {
        error.value = err.message;
      }
    }
    async function removeExcursion(e) {
      try {
        await deleteDoc(doc(db, "trips", tripId, "excursions", e.id));
      } catch (err) {
        reportSaveError(err, () => removeExcursion(e));
      }
    }

    // An end is shown when it is on another day, or has a time; a single-day excursion without one shows none.
    const showEnd = (e) => !!e.endLocal && (e.endLocal.slice(0, 10) !== e.startLocal.slice(0, 10) || e.endLocal.includes("T"));
    // A one-day excursion has no end day, so its card shows the day once, with the time range.
    const oneDay = (e) => !e.endLocal || e.endLocal.slice(0, 10) === e.startLocal.slice(0, 10);
    const timeRange = (e) => {
      const tz = e.tz || defaultTz();
      let s = timeOf(e.startLocal, tz, tripTz.value);
      if (e.endLocal && e.endLocal.includes("T")) s += " – " + timeOf(e.endLocal, tz, tripTz.value);
      return s;
    };

    return {
      excursions,
      showEnd,
      oneDay,
      timeRange,
      visible,
      counts,
      guestCounts,
      countLine,
      textFilter,
      filtersOpen,
      filtering,
      guestFilter,
      statusFilter,
      toggleGuestFilter,
      toggleStatusFilter,
      statuses: STATUSES,
      form,
      editingId,
      error,
      fieldErrors,
      errorList,
      summary,
      showForm,
      embedded,
      allGuestsSelected,
      selectAllGuests,
      guestLine,
      timeZones: TIME_ZONES,
      members,
      toggleGuest,
      guestsOf,
      statusOf,
      avatarStyle,
      initials,
      dayOf,
      timeOf,
      tripTz,
      myUid,
      nameOf,
      canManage,
      defaultTz,
      editExcursion,
      copyExcursion,
      cancelEdit,
      saveExcursion,
      removeExcursion,
    };
  },
};
