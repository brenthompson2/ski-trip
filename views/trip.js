// Trip: on phones, flights, stays and excursions behind a segmented control.
// Phones only. On desktop the sidebar lists each of them directly.
const { ref } = Vue;

// The + menu: each choice opens the segment where that item is added.
const addChoices = [
  { label: "Add a flight", segment: "Flights" },
  { label: "Add a stay", segment: "Lodging" },
  { label: "Add an excursion", segment: "Excursions" },
];

// Segments: the component each one shows, and the label on the button.
const segments = [
  { name: "Flights", label: "Flights" },
  { name: "Lodging", label: "Stays" },
  { name: "Excursions", label: "Excursions" },
];

let addCounter = 0;

export default {
  name: "Trip",
  view: "views/trip.html",
  // Not listed in the desktop sidebar (app.js uses this flag).
  phoneOnly: true,
  setup(store) {
    // A request from elsewhere (an Overview tile) picks the segment once; otherwise Flights.
    const segment = ref(store.segmentRequest || "Flights");
    store.segmentRequest = null;
    const addOpen = ref(false);
    // The last add request: which segment it is for, and a number that is unique for the session.
    // The number is kept outside setup, so a remounted Trip never reuses one.
    const addReq = ref({ segment: "", seq: 0 });
    const choose = (name) => {
      segment.value = name;
      addOpen.value = false;
      if (name === "Flights" || name === "Lodging" || name === "Excursions") addReq.value = { segment: name, seq: ++addCounter };
    };
    return { segments, segment, addChoices, addOpen, addReq, choose };
  },
};
