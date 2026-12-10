// Plan: on phones, the timeline, flights and stays in one place behind a segmented control.
// Phones only. On desktop the sidebar lists Flights and Lodging directly.
const { ref } = Vue;

// Segments: the component each one shows, and the label on the button.
const segments = [
  { name: "Timeline", label: "Timeline" },
  { name: "Flights", label: "Flights" },
  { name: "Lodging", label: "Stays" },
];

export default {
  name: "Plan",
  view: "views/plan.html",
  // Not listed in the desktop sidebar (app.js uses this flag).
  phoneOnly: true,
  setup() {
    const segment = ref("Timeline");
    return { segments, segment };
  },
};
