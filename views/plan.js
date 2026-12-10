// Plan: on phones, the timeline, flights and stays in one place behind a segmented control.
// Phones only. On desktop the sidebar lists Flights and Lodging directly.
const { ref } = Vue;

// The + menu: each choice opens the segment where that item is added.
const addChoices = [
  { label: "Add a flight", segment: "Flights" },
  { label: "Add a stay", segment: "Lodging" },
];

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
  setup(store) {
    // A request from elsewhere (the Overview's Flights or Stays tiles) picks the segment once; otherwise Timeline.
    const segment = ref(store.planSegmentRequest || "Timeline");
    store.planSegmentRequest = null;
    const addOpen = ref(false);
    // Bumped each time "Add a flight" is picked, so the Flights segment opens its form.
    const addSeq = ref(0);
    const choose = (name) => {
      segment.value = name;
      addOpen.value = false;
      if (name === "Flights") addSeq.value++;
    };
    return { segments, segment, addChoices, addOpen, addSeq, choose };
  },
};
