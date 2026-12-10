// Overview: the hero card (countdown, location, travelers) and the trip details.
// The travel timeline is its own component (views/timeline.js). It shows here on wide screens only;
// on phones it is the Timeline segment of the Plan page.
// Editing the trip is in Edit trip details (views/edit-trip.js), not here.
import { localDate } from "../js/lib/time.js";

const { ref, computed, onUnmounted } = Vue;

const DAY_MS = 86400000;

// A YYYY-MM-DD date as a day number, so two dates can be subtracted.
const dayNumber = (ymd) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
};

const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");

// A stable pastel colour per traveller, so their avatar keeps its colour. These are the only
// colours in the app that are not theme tokens: they identify people, not the theme (see the handoff).
const avatarStyle = (id) => {
  const hue = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0);
  return { background: `hsl(${hue} 70% 88%)`, color: `hsl(${hue} 40% 25%)` };
};

const initials = (name) =>
  (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

export default {
  name: "Overview",
  view: "views/overview.html",
  setup({ trip, isOwner, canEdit, nameOf, members, tripTz }) {
    const ownerName = computed(() => (trip.value ? nameOf(trip.value.ownerUid) : ""));

    // "Now" ticks once a minute so the countdown moves over midnight without a reload.
    const now = ref(Date.now());
    const timer = setInterval(() => (now.value = Date.now()), 60000);
    onUnmounted(() => clearInterval(timer));

    // Countdown, in the trip's own timezone: before, during, or after the trip, or no dates yet.
    const hero = computed(() => {
      const t = trip.value;
      if (!t) return null;
      if (!t.startDate) return { state: "nodates", text: "Set the trip dates to start the countdown" };
      const today = dayNumber(localDate(now.value, tripTz.value));
      const start = dayNumber(t.startDate);
      const end = dayNumber(t.endDate || t.startDate);
      if (today < start) {
        const days = start - today;
        return { state: "before", text: days === 1 ? "Tomorrow" : plural(days, "day") + " to go" };
      }
      if (today <= end) {
        return { state: "during", text: "Day " + (today - start + 1) + " of " + (end - start + 1) };
      }
      return { state: "after", text: "Trip finished" };
    });

    const datesText = computed(() => {
      const t = trip.value;
      if (!t) return "";
      if (t.startDate && t.endDate) return t.startDate + " to " + t.endDate;
      return t.startDate || t.endDate || "Dates not set";
    });

    const travelers = computed(() =>
      members.value.map((m) => ({
        id: m.id,
        name: m.displayName || "Member",
        photo: m.photoURL || "",
        initials: initials(m.displayName),
        style: avatarStyle(m.id),
      }))
    );

    return {
      trip,
      isOwner,
      canEditTrip: canEdit,
      ownerName,
      hero,
      datesText,
      travelers,
      location: computed(() => (trip.value && trip.value.location && trip.value.location.name) || ""),
    };
  },
};
