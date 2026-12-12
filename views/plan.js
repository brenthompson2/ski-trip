// Plan: on phones, the trip's to-dos and packing lists behind a segmented control.
// Phones only. On desktop the sidebar lists Todos and Packing directly.
const { ref } = Vue;

// Segments: the component each one shows, and the label on the button.
const segments = [
  { name: "Todos", label: "Todos" },
  { name: "Packing", label: "Packing" },
];

export default {
  name: "Plan",
  view: "views/plan.html",
  // Not listed in the desktop sidebar (app.js uses this flag).
  phoneOnly: true,
  setup(store) {
    // A request from elsewhere (an Overview tile) picks the segment once; otherwise Todos.
    const segment = ref(store.segmentRequest || "Todos");
    store.segmentRequest = null;
    return { segments, segment };
  },
};
