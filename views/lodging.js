// Lodging: same pattern as flights. Anyone can add; only the author can change or delete.
// A stay has check-in and check-out dates, with optional times, and one time zone.
import { db, tripId, TIME_ZONES } from "../js/store.js";
import { reportSaveError } from "../js/status.js";
import { zonedToUtc, addDays } from "../js/lib/time.js";
import { stayTz, stayText, guestsOf, checkInZone, checkOutZone, nightsOf, zoneAbbr, shortRange } from "../js/lib/lodging.js";
import { dayOf, timeOf } from "../js/lib/flights.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed, watch, onMounted, onUnmounted } = Vue;

// The last add request this page answered. Kept outside setup so switching Plan segments does not reopen the form.
let lastAddRequest = 0;

// The form works with separate date and time fields. The stored values are combined in toStored().
const emptyLodging = (tz) => ({
  propertyName: "",
  address: "",
  checkInDate: "",
  checkInTime: "",
  checkOutDate: "",
  checkOutTime: "",
  checkInTz: tz,
  checkOutTz: tz,
  guestUids: [],
  notes: "",
});

// "2026-12-11" and "17:00" become "2026-12-11T17:00"; a missing time leaves just the date.
const joinLocal = (date, time) => (date ? (time ? date + "T" + time : date) : "");

export default {
  name: "Lodging",
  view: "views/lodging.html",
  // Plan (phones) bumps addRequest when its + menu picks "Add a stay"; that opens the form here.
  props: ["addRequest"],
  setup({ lodging, flights, trip, members, myUid, nameOf, canManage, canEdit, tripTz }, props) {
    const defaultTz = () => (trip.value && trip.value.timezone) || "Asia/Tokyo";
    // Stays: the author and admins can change a stay, and so can owners and co-hosts (the rules agree).
    const canEditStay = (l) => canManage(l) || canEdit.value;
    // A new stay starts with its author as the guest.
    const freshForm = () => ({ ...emptyLodging(defaultTz()), guestUids: myUid.value ? [myUid.value] : [] });
    const lodgingForm = ref(freshForm());
    const editingLodgingId = ref(null);
    const lodgingError = ref("");
    // The stay form's problems, keyed by field: the summary lists them, and each field shows its own.
    const lodgingFieldErrors = ref({});
    const lodgingErrorList = computed(() => Object.values(lodgingFieldErrors.value));
    const lodgingSummary = computed(() => {
      const n = lodgingErrorList.value.length;
      return n === 1 ? "1 thing to fix before saving." : n + " things to fix before saving.";
    });
    const showLodgingForm = ref(false);

    function openIfRequested(n) {
      if (!n || n === lastAddRequest) return;
      lastAddRequest = n;
      editingLodgingId.value = null;
      lodgingForm.value = freshForm();
      lodgingError.value = "";
      lodgingFieldErrors.value = {};
      showLodgingForm.value = true;
    }
    openIfRequested(props.addRequest);
    watch(() => props.addRequest, openIfRequested);
    // Inside Plan (phones) the Plan + menu is the add button, so this page hides its own.
    const embedded = props.addRequest !== undefined;

    const sortedLodging = computed(() =>
      lodging.value
        .slice()
        .sort((a, b) => (a.checkInLocal || "").localeCompare(b.checkInLocal || ""))
    );

    // Nights covered: one segment per night of the trip (from the trip's start date up to, not including,
    // its end date). A night is covered when a stay checks in on or before it and checks out after it.
    // Dates are compared as YYYY-MM-DD strings, in each stay's own local dates.
    const nights = computed(() => {
      const t = trip.value;
      if (!t || !t.startDate || !t.endDate) return null;
      // The range starts at the trip's dates and grows to cover any flight or stay outside them.
      const dates = [t.startDate, t.endDate];
      for (const f of flights.value) dates.push(f.departLocal.slice(0, 10), f.arriveLocal.slice(0, 10));
      for (const l of lodging.value) {
        if (l.checkInLocal) dates.push(l.checkInLocal.slice(0, 10));
        if (l.checkOutLocal) dates.push(l.checkOutLocal.slice(0, 10));
      }
      const sorted = dates.filter(Boolean).sort();
      const list = [];
      for (let d = sorted[0]; d < sorted.at(-1); d = addDays(d, 1)) list.push(d);
      if (!list.length) return null;
      const days = list.map((date) => ({
        date,
        covered: lodging.value.some(
          (l) => l.checkInLocal && l.checkOutLocal &&
            l.checkInLocal.slice(0, 10) <= date && date < l.checkOutLocal.slice(0, 10)
        ),
      }));
      // Runs of uncovered nights, each called out with its dates.
      const gaps = [];
      let run = null;
      for (const d of days) {
        if (d.covered) {
          run = null;
          continue;
        }
        if (!run) {
          run = { key: d.date, from: d.date, to: d.date };
          gaps.push(run);
        }
        run.to = d.date;
      }
      return {
        days,
        count: days.filter((d) => d.covered).length,
        total: days.length,
        rangeLabel: shortRange(days[0].date, days.at(-1).date),
        gaps: gaps.map((g) => ({ key: g.key, label: "No stay for " + shortRange(g.from, g.to) })),
      };
    });
    const nightsNeedDates = computed(() => Boolean(trip.value) && !(trip.value.startDate && trip.value.endDate));

    function editLodging(l) {
      editingLodgingId.value = l.id;
      const [checkInDate, checkInTime = ""] = (l.checkInLocal || "").split("T");
      const [checkOutDate, checkOutTime = ""] = (l.checkOutLocal || "").split("T");
      lodgingForm.value = {
        propertyName: l.propertyName || "",
        address: l.address || "",
        checkInDate,
        checkInTime,
        checkOutDate,
        checkOutTime,
        checkInTz: checkInZone(l, defaultTz()),
        checkOutTz: checkOutZone(l, defaultTz()),
        guestUids: guestsOf(l),
        notes: l.notes || "",
      };
      lodgingError.value = "";
    }
    function cancelLodgingEdit() {
      editingLodgingId.value = null;
      showLodgingForm.value = false;
      lodgingForm.value = freshForm();
      lodgingError.value = "";
      lodgingFieldErrors.value = {};
    }
    // The guest names on a stay: shown on hover (mouse), kept open by a tap, closed by a second tap or a tap elsewhere.
    const pinnedGuests = ref("");
    const hoverGuestsId = ref("");
    const shownGuests = computed(() => pinnedGuests.value || hoverGuestsId.value);
    const hoverGuests = (id, e) => {
      if (e.pointerType === "mouse") hoverGuestsId.value = id;
    };
    const leaveGuests = (e) => {
      if (e.pointerType === "mouse") hoverGuestsId.value = "";
    };
    const tapGuests = (id) => {
      pinnedGuests.value = pinnedGuests.value === id ? "" : id;
      hoverGuestsId.value = "";
    };
    const closeGuestsOutside = (e) => {
      if (e.target.closest && e.target.closest(".guest-wrap")) return;
      pinnedGuests.value = "";
      hoverGuestsId.value = "";
    };
    onMounted(() => document.addEventListener("click", closeGuestsOutside));
    onUnmounted(() => document.removeEventListener("click", closeGuestsOutside));

    function toggleGuest(uid) {
      const ids = lodgingForm.value.guestUids;
      lodgingForm.value.guestUids = ids.includes(uid) ? ids.filter((id) => id !== uid) : [...ids, uid];
    }
    async function saveLodging() {
      const f = lodgingForm.value;
      const errors = {};
      if (!f.propertyName.trim()) errors.propertyName = "Enter a name for this stay.";
      if (!f.checkInDate) errors.checkInDate = "Pick a check-in date.";
      if (!f.checkOutDate) errors.checkOutDate = "Pick a check-out date.";
      // A stay is at least one night, so check-out must fall on a later date than check-in.
      else if (f.checkInDate && f.checkOutDate <= f.checkInDate) errors.checkOutDate = "Check-out must be after check-in.";
      if (!f.guestUids.length) errors.guests = "Pick at least one guest.";
      lodgingFieldErrors.value = errors;
      if (Object.keys(errors).length) return;
      const data = {
        propertyName: f.propertyName.trim(),
        address: f.address.trim(),
        checkInLocal: joinLocal(f.checkInDate, f.checkInTime),
        checkOutLocal: joinLocal(f.checkOutDate, f.checkOutTime),
        checkInTz: f.checkInTz,
        checkOutTz: f.checkOutTz,
        tz: f.checkInTz,
        guestUids: f.guestUids,
        notes: f.notes,
      };
      try {
        if (editingLodgingId.value) {
          await updateDoc(doc(db, "trips", tripId, "lodging", editingLodgingId.value), {
            ...data,
            updatedAt: serverTimestamp(),
          });
        } else {
          await addDoc(collection(db, "trips", tripId, "lodging"), {
            ...data,
            uid: myUid.value,
            createdAt: serverTimestamp(),
          });
        }
        cancelLodgingEdit();
      } catch (err) {
        lodgingError.value = err.message;
      }
    }
    async function removeLodging(l) {
      try {
        await deleteDoc(doc(db, "trips", tripId, "lodging", l.id));
      } catch (err) {
        reportSaveError(err, () => removeLodging(l));
      }
    }

    return {
      lodging,
      lodgingForm,
      editingLodgingId,
      lodgingError,
      lodgingFieldErrors,
      lodgingErrorList,
      lodgingSummary,
      showLodgingForm,
      embedded,
      sortedLodging,
      nights,
      nightsNeedDates,
      timeZones: TIME_ZONES,
      checkInZone,
      checkOutZone,
      shownGuests,
      hoverGuests,
      leaveGuests,
      tapGuests,
      nightsOf,
      zoneAbbr,
      dayOf,
      timeOf,
      tripTz,
      members,
      toggleGuest,
      guestsOf,
      myUid,
      nameOf,
      canManage,
      canEditStay,
      stayTz,
      stayText,
      defaultTz,
      editLodging,
      cancelLodgingEdit,
      saveLodging,
      removeLodging,
    };
  },
};
