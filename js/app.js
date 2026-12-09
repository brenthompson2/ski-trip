// Plain objects; one file per page comes in later steps.
const { createApp, ref } = Vue;

createApp({
  setup() {
    return {
      title: "Japan Ski Trip Planner",
      tagline: "Planning the trip, together",
      views: ["Travel", "Weather", "Links", "Todos"],
      currentView: ref("Travel"),
    };
  },
}).mount("#app");
