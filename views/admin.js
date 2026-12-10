// Admin: temporary. Deleting a trip moved to Edit trip details (views/edit-trip.js).
// This page is removed in plan 02 step 23.
export default {
  name: "Admin",
  view: "views/admin.html",
  managerOnly: true, // shown only to owners, co-hosts and admins
  setup() {
    return {};
  },
};
