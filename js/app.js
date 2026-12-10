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
import admin from "../views/admin.js";
import tripForm from "../views/trip-form.js";

const { createApp, ref, computed, watch } = Vue;

// Tabs, in nav order. The Admin tab is hidden from anyone who is not an owner, co-host or admin.
const pages = [overview, flights, lodging, guests, weather, links, todos, admin];
// Components that are not tabs (the trip form, shown in the Overview and the header dialog).
const components = [tripForm];

// Fetch every template before mounting, so a page never renders half-loaded.
// A page whose template fails shows its own error; the other pages still work.
await Promise.all(
  [...pages, ...components].map(async (page) => {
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
    // Header dialog for "Join a trip…" or "New trip…": null when closed, else "join" or "new".
    const tripDialog = ref(null);

    const visiblePages = computed(() =>
      pages.filter((p) => !p.managerOnly || store.canEdit.value)
    );
    // If the visible tabs change (say, the Admin tab goes away), fall back to Overview.
    watch(visiblePages, (list) => {
      if (!list.some((p) => p.name === currentView.value)) currentView.value = "Overview";
    });

    // The trip dropdown's special entries open a dialog; the select itself keeps showing the current trip.
    function pickTrip(e) {
      const value = e.target.value;
      if (value === "__join" || value === "__new") {
        tripDialog.value = value === "__join" ? "join" : "new";
        e.target.value = store.currentTripId.value ?? "";
        return;
      }
      store.selectTrip(value);
    }
    const closeDialog = () => (tripDialog.value = null);

    // The sidebar shows whenever the trip view does (the same conditions as the template's v-else).
    const showSidebar = computed(
      () =>
        !!store.user.value &&
        store.membershipsLoaded.value &&
        store.tripLoaded.value &&
        (store.canView.value || store.isAdmin.value)
    );

    // Header theme button: System, Light, or Dark. The choice lives in js/theme.js.
    const theme = ref(window.TripTheme.get());
    const themeLabels = { system: "System", light: "Light", dark: "Dark" };
    const cycleTheme = () => (theme.value = window.TripTheme.next());
    async function joinFromDialog() {
      await store.joinTrip();
      if (!store.joinError.value) closeDialog();
    }

    return {
      ...store,
      title: "Japan Ski Trip Planner",
      currentView,
      userMenuOpen,
      tripDialog,
      pickTrip,
      closeDialog,
      joinFromDialog,
      showSidebar,
      theme,
      themeLabel: computed(() => themeLabels[theme.value]),
      cycleTheme,
      views: computed(() => visiblePages.value.map((p) => p.name)),
      // Closing the account panel first, so it doesn't reopen when the next user signs in.
      logout: () => {
        userMenuOpen.value = false;
        return store.logout();
      },
    };
  },
});

// Each page is a component named after its tab, so the shell can show it with <component :is>.
// Components with props (the trip form) get them passed through to their setup.
for (const page of [...pages, ...components]) {
  app.component(page.name, {
    template: page.template,
    props: page.props || [],
    setup: (props) => page.setup(store, props),
  });
}

app.mount("#app");
