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

let addCounter = 0;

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
    // The last add request: which segment it is for, and a number that is unique for the session.
    // The number is kept outside setup, so a remounted Plan never reuses one.
    const addReq = ref({ segment: "", seq: 0 });
    const choose = (name) => {
      segment.value = name;
      addOpen.value = false;
      if (name === "Flights" || name === "Lodging") addReq.value = { segment: name, seq: ++addCounter };
    };
    return { segments, segment, addChoices, addOpen, addReq, choose };
  },
};
