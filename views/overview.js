// Overview: the trip details card. The travel timeline is its own component (views/timeline.js).
const { ref, computed } = Vue;

export default {
  name: "Overview",
  view: "views/overview.html",
  setup({ trip, isOwner, canEdit, nameOf }) {
    // Trip details: owners, co-hosts and admins can edit them here, through the pencil icon.
    const editing = ref(false);
    const ownerName = computed(() => (trip.value ? nameOf(trip.value.ownerUid) : ""));

    return {
      trip,
      isOwner,
      editing,
      canEditTrip: canEdit,
      ownerName,
    };
  },
};
