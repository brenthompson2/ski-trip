// Bootstrap: load every page's template, register the pages, then mount the shell.
// Loaded as a module; Vue is the classic global from index.html.
import { store } from "./store.js";
import { online, lastUpdated, toast, dismissToast, retryToast } from "./status.js";
import { applyPalette } from "./palette.js";
import { initials } from "./lib/people.js";
import overview from "../views/overview.js";
import flights from "../views/flights.js";
import lodging from "../views/lodging.js";
import guests from "../views/guests.js";
import weather from "../views/weather.js";
import links from "../views/links.js";
import todos from "../views/todos.js";
import tripForm from "../views/trip-form.js";
import plan from "../views/plan.js";
import trip from "../views/trip.js";
import excursions from "../views/excursions.js";
import packing from "../views/packing.js";
import timeline from "../views/timeline.js";
import editTrip from "../views/edit-trip.js";
import { resolveView } from "./lib/nav.js";

const { createApp, ref, computed, watch } = Vue;

// Pages, in sidebar order. Trip and Plan are phone-only tabs (see views/trip.js and views/plan.js).
const pages = [overview, plan, trip, flights, lodging, excursions, guests, weather, links, todos, packing];
// Components that are not pages (the trip form, shown in the Overview and the header dialog;
// the timeline, shown in the Overview and the Trip page).
const components = [tripForm, timeline, editTrip];

// Phone bottom bar. Each tab opens a page; More holds the pages that have no tab of their own.
const PHONE_TABS = ["Overview", "Trip", "Plan", "Links", "More"];
const TAB_OF = {
  Overview: "Overview", Trip: "Trip", Plan: "Plan", Links: "Links",
  Flights: "Trip", Lodging: "Trip", Excursions: "Trip",
  Todos: "Plan", Packing: "Plan",
  Weather: "More", Guests: "More",
};
const MORE_PAGES = ["Weather", "Guests"];
// The icon above each phone tab label, from the sprite in index.html.
const TAB_ICON = { Overview: "overview", Trip: "trip", Plan: "plan", Links: "links", More: "more" };

// Fetch every template before mounting, so a page never renders half-loaded.
// A page whose template fails shows its own error; the other pages still work.
await Promise.all(
  [...pages, ...components].map(async (page) => {
    try {
      // Revalidate each template so a reload never shows an older copy from the browser cache.
      const res = await fetch(page.view, { cache: "no-cache" });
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

    // Pages use this to open another page (for example, the Overview's tiles and header buttons).
    // On phones, Flights, Stays, Excursions, Todos and Packing are segments of the Trip and Plan tabs.
    store.navigate = (view) => {
      const phone = window.matchMedia("(max-width: 899px)").matches;
      const target = resolveView(view, phone);
      store.segmentRequest = target.segment;
      currentView.value = target.view;
    };

    // The account button shows the user's initials, on phone and desktop.
    const userInitials = computed(() => initials(store.user.value && (store.user.value.displayName || store.user.value.email)));

    const visiblePages = computed(() => pages);
    // If the visible pages change, fall back to Overview.
    // "More" is a shell screen, not a page, so it is not checked.
    watch(visiblePages, (list) => {
      if (currentView.value !== "More" && !list.some((p) => p.name === currentView.value)) {
        currentView.value = "Overview";
      }
    });

    // Phone bottom bar: which tab the current screen belongs to, and where a tap goes.
    const activeTab = computed(() => TAB_OF[currentView.value] ?? null);
    const openTab = (tab) => (currentView.value = tab);
    const moreItems = computed(() =>
      MORE_PAGES.filter((name) => visiblePages.value.some((p) => p.name === name))
    );

    const closeDialog = () => (tripDialog.value = null);

    // The offline banner's "Last updated": "today, 4:12 PM", or the date and time for an older sync.
    const lastUpdatedText = computed(() => {
      const d = lastUpdated.value;
      if (!d) return "";
      const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      if (d.toDateString() === new Date().toDateString()) return "today, " + time;
      return d.toLocaleDateString([], { month: "short", day: "numeric" }) + ", " + time;
    });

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
    const setTheme = (value) => (theme.value = window.TripTheme.set(value));

    // Opening a trip dialog starts clean: an error from an earlier attempt does not carry over.
    const openTripDialog = (kind) => {
      store.joinError.value = "";
      tripDialog.value = kind;
    };

    // Edit trip dialog: details and the Danger zone. Shown to owners, co-hosts and admins.
    const editTripOpen = ref(false);
    const openEditTrip = () => (editTripOpen.value = true);
    // Closing (Close, backdrop, Cancel or after a save) puts back the trip's saved palette, undoing any preview.
    const closeEditTrip = () => {
      applyPalette(store.trip.value && store.trip.value.palette);
      editTripOpen.value = false;
    };

    // Everyone on the trip sees the trip's palette. It changes when the trip loads, and when the user switches trips.
    watch(
      () => (store.trip.value ? store.trip.value.palette : null),
      (palette) => applyPalette(palette),
      { immediate: true }
    );
    const switchTrip = (id) => {
      store.selectTrip(id);
      currentView.value = "Overview";
    };
    const openSwitchTrip = () => {
      userMenuOpen.value = false;
      tripQuery.value = "";
      switchTripOpen.value = true;
    };
    const closeSwitchTrip = () => (switchTripOpen.value = false);
    const pickSwitchTrip = (id) => {
      closeSwitchTrip();
      switchTrip(id);
    };
    async function joinFromDialog() {
      await store.joinTrip();
      if (!store.joinError.value) closeDialog();
    }

    // Phone More page: the account panel (appearance and the account's details) and the trip-in-focus summary.
    const accountOpen = ref(false);
    // Switch trip popup: a search box over the full trip list. Opened from the phone trip card and both desktop popovers.
    const switchTripOpen = ref(false);
    const tripQuery = ref("");
    const filteredTrips = computed(() => {
      const q = tripQuery.value.trim().toLowerCase();
      return store.tripOptions.value.filter((t) => t.name.toLowerCase().includes(q));
    });
    const userName = computed(() => (store.user.value && (store.user.value.displayName || store.user.value.email)) || "");
    const tripRole = computed(() => {
      if (store.isOwner.value) return "Owner";
      if (store.myRole.value === "cohost") return "Co-host";
      if (store.isMember.value) return "Member";
      return "Admin";
    });
    const tripName = computed(() => (store.trip.value && store.trip.value.name) || "");
    const tripMeta = computed(() => {
      const t = store.trip.value;
      if (!t || !t.startDate) return tripRole.value;
      const md = (ymd) => new Date(ymd + "T00:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
      const end = t.endDate || t.startDate;
      const range = t.startDate === end ? md(t.startDate) : md(t.startDate) + " – " + md(end);
      return range + ", " + t.startDate.slice(0, 4) + " · " + tripRole.value;
    });
    // The subtitle under each "This trip" row.
    const moreSub = computed(() => ({
      Guests: String(store.members.value.length),
      Weather: "Forecast and charts",
    }));

    return {
      ...store,
      accountOpen,
      switchTripOpen,
      tripQuery,
      filteredTrips,
      openSwitchTrip,
      closeSwitchTrip,
      pickSwitchTrip,
      userName,
      tripRole,
      tripName,
      tripMeta,
      moreSub,
      tabIcon: TAB_ICON,
      online,
      lastUpdatedText,
      toast,
      dismissToast,
      retryToast,
      title: "Trips by BT",
      currentView,
      userMenuOpen,
      userInitials,
      tripDialog,
      closeDialog,
      joinFromDialog,
      showSidebar,
      theme,
      themeLabel: computed(() => themeLabels[theme.value]),
      cycleTheme,
      setTheme,
      themeOptions: [
        { value: "system", label: "System", icon: "system" },
        { value: "light", label: "Light", icon: "light" },
        { value: "dark", label: "Dark", icon: "dark" },
      ],
      openTripDialog,
      switchTrip,
      editTripOpen,
      openEditTrip,
      closeEditTrip,
      // Desktop sidebar: every page except the phone-only ones.
      views: computed(() => visiblePages.value.filter((p) => !p.phoneOnly).map((p) => p.name)),
      phoneTabs: PHONE_TABS,
      activeTab,
      openTab,
      moreItems,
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

// Escape closes the topmost dialog (the last one in the page, so a sheet over a dialog goes first).
// Each dialog closes on a click on its own backdrop, so Escape sends that same click.
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  const backdrops = document.querySelectorAll(".dialog-backdrop");
  const top = backdrops[backdrops.length - 1];
  if (top) top.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
