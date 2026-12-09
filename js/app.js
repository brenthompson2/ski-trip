// Bootstrap: load every page's template, register the pages, then mount the shell.
// Loaded as a module; Vue is the classic global from index.html.
import { store } from "./store.js";
import overview from "../views/overview.js";
import flights from "../views/flights.js";
import lodging from "../views/lodging.js";
import guests from "../views/guests.js";
import weather from "../views/weather.js";
import links from "../views/links.js";
import todos from "../views/todos.js";
import trip from "../views/trip.js";

const { createApp, ref, computed } = Vue;

const pages = [overview, flights, lodging, guests, weather, links, todos, trip];

// Fetch every template before mounting, so a page never renders half-loaded.
// A page whose template fails shows its own error; the other pages still work.
await Promise.all(
  pages.map(async (page) => {
    try {
      const res = await fetch(page.view);
      if (!res.ok) throw new Error("HTTP " + res.status);
      page.template = await res.text();
    } catch (err) {
      page.template =
        '<p class="error">Could not load ' + page.name + " (" + err.message +
        "). Check that the site is served, not opened as a file.</p>";
    }
  })
);

const app = createApp({
  setup() {
    const currentView = ref("Overview");
    const userMenuOpen = ref(false);
    return {
      ...store,
      title: "Japan Ski Trip Planner",
      currentView,
      userMenuOpen,
      views: pages.map((p) => p.name),
      // Closing the account panel first, so it doesn't reopen when the next user signs in.
      logout: () => {
        userMenuOpen.value = false;
        return store.logout();
      },
      // The header's trip dropdown: reads the selected trip and switches it.
      selectedTripId: computed({
        get: () => store.currentTripId.value,
        set: (id) => store.selectTrip(id),
      }),
    };
  },
});

// Each page is a component named after its tab, so the shell can show it with <component :is>.
for (const page of pages) {
  app.component(page.name, { template: page.template, setup: () => page.setup(store) });
}

app.mount("#app");
