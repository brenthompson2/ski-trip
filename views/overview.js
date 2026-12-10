// Overview: the trip details card. The travel timeline is its own component (views/timeline.js).
// Editing the trip is in Edit trip details (views/edit-trip.js), not here.
const { computed } = Vue;

export default {
  name: "Overview",
  view: "views/overview.html",
  setup({ trip, isOwner, canEdit, nameOf }) {
    const ownerName = computed(() => (trip.value ? nameOf(trip.value.ownerUid) : ""));

    return {
      trip,
      isOwner,
      canEditTrip: canEdit,
      ownerName,
    };
  },
};
