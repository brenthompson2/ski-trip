// Loaded as a module so it can import Firebase. Vue is the classic global from index.html.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  arrayUnion,
  collection,
  onSnapshot,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { tripId } from "./site-config.js";
import { safeUrl, groupLinks, groupNames, canonicalGroup } from "./links.js";
import { sortTodos, todoRows, filterRows, sortRows } from "./todos.js";
import { zonedToUtc, localDate, addDays } from "./time.js";
import { weatherLabel, forecastUrl, hourlyForDay, linePoints, barRects } from "./weather.js";

const { createApp, ref, computed, watch } = Vue;

// Timeline layout, in pixels. ZOOM_DAY_PX lists the width of one day at each zoom level.
const ZOOM_DAY_PX = [40, 60, 90, 110, 150, 220, 320, 450, 640];
const ZOOM_DEFAULT = 3;
const LANE_H = 34;
const PILL_PX = 96;
const LABEL_PX = 110;

const TIME_ZONES = [
  "Asia/Tokyo",
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "America/Anchorage",
  "Pacific/Honolulu",
  "UTC",
];

const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);
const provider = new GoogleAuthProvider();

const emptyFlight = () => ({
  direction: "arrival",
  airline: "",
  flightNumber: "",
  fromAirport: "",
  toAirport: "",
  departLocal: "",
  departTz: "America/Los_Angeles",
  arriveLocal: "",
  arriveTz: "Asia/Tokyo",
  confirmation: "",
  notes: "",
});

const emptyLodging = () => ({
  propertyName: "",
  address: "",
  checkInLocal: "",
  checkInTz: "Asia/Tokyo",
  checkOutLocal: "",
  checkOutTz: "Asia/Tokyo",
  notes: "",
});

const emptyLink = () => ({ name: "", description: "", url: "", group: "" });
const emptyTodo = () => ({ text: "", dueDate: "" });

// Required-field check shared by the forms. Returns an error message or "".
function missing(form, fields) {
  const empty = fields.filter((f) => !form[f]);
  return empty.length ? "Please fill in: " + empty.join(", ") : "";
}

createApp({
  setup() {
    const user = ref(null);
    const authReady = ref(false);
    const authError = ref("");
    const trip = ref(null);
    const members = ref([]);
    const flights = ref([]);
    const lodging = ref([]);
    const dataError = ref("");
    // True once the trip read has answered (with data or a denial), so non-members don't see a flash of join form.
    const tripLoaded = ref(false);

    const inviteCode = ref("");
    const joinError = ref("");

    const flightForm = ref(emptyFlight());
    const editingFlightId = ref(null);
    const flightError = ref("");
    const showFlightForm = ref(false);
    const lodgingForm = ref(emptyLodging());
    const editingLodgingId = ref(null);
    const lodgingError = ref("");
    const showLodgingForm = ref(false);
    const links = ref([]);
    const showLinkForm = ref(false);
    const editingLinkId = ref(null);
    const linkForm = ref(emptyLink());
    const linkError = ref("");
    const linkSearch = ref("");
    const todos = ref([]);
    const showTodoForm = ref(false);
    const editingTodoId = ref(null);
    const todoForm = ref(emptyTodo());
    const todoError = ref("");
    const hideDoneTodos = ref(false);
    const todoNameFilter = ref("");
    const todoStatusFilter = ref("all");
    const todoUserFilter = ref([]);
    const todoUserOpen = ref(false);
    const todoSort = ref({ key: "dueDate", dir: "asc" });
    const isAdmin = ref(false);
    const newInviteCode = ref("");
    const inviteError = ref("");
    const currentView = ref("Overview");
    const weather = ref(null);
    const weatherError = ref("");
    const weatherLoading = ref(false);
    const selectedDay = ref("");

    let stopListeners = [];

    // A user is a member when the trip lists their uid. Non-members get no trip data.
    const isMember = computed(() =>
      Boolean(user.value && trip.value && trip.value.memberUids.includes(user.value.uid))
    );
    const myUid = computed(() => (user.value ? user.value.uid : null));

    // ---- Travel timeline ----
    const tripTz = computed(() => (trip.value && trip.value.timezone) || "Asia/Tokyo");
    const selected = ref(null);

    // Each flight gives two markers (departure and arrival); each stay is a span.
    const ganttItems = computed(() => {
      const out = [];
      for (const f of flights.value) {
        out.push({
          key: f.id, kind: "flight", uid: f.uid, data: f, label: f.flightNumber,
          start: zonedToUtc(f.departLocal, f.departTz),
          end: zonedToUtc(f.arriveLocal, f.arriveTz),
          when: "Departs " + f.departLocal.replace("T", " ") + " (" + f.departTz + ") → " +
                "Arrives " + f.arriveLocal.replace("T", " ") + " (" + f.arriveTz + ")",
        });
      }
      for (const l of lodging.value) {
        out.push({
          key: l.id, kind: "lodging", uid: l.uid, data: l, label: l.propertyName,
          start: zonedToUtc(l.checkInLocal, l.checkInTz),
          end: zonedToUtc(l.checkOutLocal, l.checkOutTz),
          when: l.checkInLocal.replace("T", " ") + " (" + l.checkInTz + ") → " +
                l.checkOutLocal.replace("T", " ") + " (" + l.checkOutTz + ")",
        });
      }
      return out;
    });

    // Shared axis: from the day before the first item to the day after the last, in trip-local dates.
    const axis = computed(() => {
      if (!ganttItems.value.length) return null;
      const tz = tripTz.value;
      const times = ganttItems.value.flatMap((i) => [i.start, i.end ?? i.start]);
      const first = addDays(localDate(Math.min(...times), tz), -1);
      const last = addDays(localDate(Math.max(...times), tz), 1);
      const days = [];
      for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);
      return { days, startMs: zonedToUtc(first + "T00:00", tz) };
    });

    // Zoom: the day width changes with the zoom level; everything else re-lays out from it.
    const zoomIndex = ref(ZOOM_DEFAULT);
    const dayPx = computed(() => ZOOM_DAY_PX[zoomIndex.value]);
    const canZoomIn = computed(() => zoomIndex.value < ZOOM_DAY_PX.length - 1);
    const canZoomOut = computed(() => zoomIndex.value > 0);
    const zoomIn = () => canZoomIn.value && zoomIndex.value++;
    const zoomOut = () => canZoomOut.value && zoomIndex.value--;

    const xOf = (ms) => ((ms - axis.value.startMs) / 86400000) * dayPx.value;

    // One row per member. Items go into lanes so overlapping pills stack instead of hiding each other.
    const ganttRows = computed(() => {
      if (!axis.value) return [];
      return members.value.map((m) => {
        const its = ganttItems.value
          .filter((i) => i.uid === m.id)
          .map((i) => {
            const left = xOf(i.start);
            const width = i.end ? Math.max(xOf(i.end) - left, 24) : PILL_PX;
            return { ...i, left, width };
          })
          .sort((a, b) => a.left - b.left);
        const laneEnds = [];
        for (const it of its) {
          let lane = laneEnds.findIndex((end) => end <= it.left);
          if (lane === -1) lane = laneEnds.push(0) - 1;
          laneEnds[lane] = it.left + it.width + 6;
          it.lane = lane;
        }
        return { id: m.id, name: m.displayName, items: its, lanes: Math.max(1, laneEnds.length) };
      });
    });

    const dayLabel = (d) =>
      new Date(d + "T00:00:00Z").toLocaleDateString("en-US", {
        timeZone: "UTC", weekday: "short", month: "short", day: "numeric",
      });
    const selectItem = (it) => (selected.value = it);

    // ---- Weather ----
    // Trip dates come from the flights and lodging entries, in trip-local dates.
    const weatherRange = computed(() => {
      const tz = tripTz.value;
      const dates = [];
      for (const f of flights.value) {
        dates.push(localDate(zonedToUtc(f.departLocal, f.departTz), tz));
        dates.push(localDate(zonedToUtc(f.arriveLocal, f.arriveTz), tz));
      }
      for (const l of lodging.value) {
        dates.push(localDate(zonedToUtc(l.checkInLocal, l.checkInTz), tz));
        dates.push(localDate(zonedToUtc(l.checkOutLocal, l.checkOutTz), tz));
      }
      if (!dates.length) return null;
      dates.sort();
      return { start: dates[0], end: dates[dates.length - 1] };
    });

    // The forecast covers 16 days from today, so intersect the trip with that window.
    const forecastWindow = computed(() => {
      const r = weatherRange.value;
      if (!r) return null;
      const today = localDate(Date.now(), tripTz.value);
      const last = addDays(today, 15);
      const from = r.start > today ? r.start : today;
      const to = r.end < last ? r.end : last;
      return from <= to ? { from, to } : null;
    });

    // One row per trip day; days outside the forecast window say so.
    const weatherRows = computed(() => {
      const r = weatherRange.value;
      if (!r) return [];
      const daily = weather.value && weather.value.daily;
      const rows = [];
      for (let d = r.start; d <= r.end; d = addDays(d, 1)) {
        const i = daily ? daily.time.indexOf(d) : -1;
        if (i < 0) {
          rows.push({ date: d, label: dayLabel(d), icon: "", summary: "Forecast not available yet" });
          continue;
        }
        const code = weatherLabel(daily.weather_code[i]);
        rows.push({
          date: d,
          label: dayLabel(d),
          icon: code.icon,
          summary:
            code.text + " · " +
            Math.round(daily.temperature_2m_max[i]) + "° / " + Math.round(daily.temperature_2m_min[i]) + "°F · " +
            daily.precipitation_sum[i].toFixed(2) + " in · wind " + Math.round(daily.wind_speed_10m_max[i]) + " mph",
        });
      }
      return rows;
    });

    const hourly = computed(() => hourlyForDay(weather.value && weather.value.hourly, selectedDay.value));
    const chart = computed(() => ({
      temp: linePoints(hourly.value.map((r) => r.temp), 300, 60),
      wind: linePoints(hourly.value.map((r) => r.wind), 300, 60),
      precip: barRects(hourly.value.map((r) => r.precip), 300, 60),
    }));

    async function loadWeather() {
      const t = trip.value;
      const win = forecastWindow.value;
      weatherError.value = "";
      if (!t || !t.location || !win) return;
      weatherLoading.value = true;
      try {
        const res = await fetch(
          forecastUrl({
            latitude: t.location.latitude,
            longitude: t.location.longitude,
            timeZone: tripTz.value,
            startDate: win.from,
            endDate: win.to,
          })
        );
        if (!res.ok) throw new Error("Forecast request failed (" + res.status + ")");
        const data = await res.json();
        weather.value = data;
        selectedDay.value = data.daily.time[0] || "";
      } catch (err) {
        weatherError.value = err.message;
      } finally {
        weatherLoading.value = false;
      }
    }

    // Fetch when the tab opens, and again only if the trip, its location, or its dates change.
    let weatherKey = "";
    watch([currentView, weatherRange, trip], () => {
      const r = weatherRange.value;
      const key = JSON.stringify([tripTz.value, r, trip.value && trip.value.location]);
      if (currentView.value === "Weather" && r && key !== weatherKey) {
        weatherKey = key;
        loadWeather();
      }
    });

    // Admin-only: the rules allow only admins to create invites.
    async function createInvite() {
      inviteError.value = "";
      try {
        const invite = await addDoc(collection(db, "invites"), { tripId, createdAt: serverTimestamp() });
        newInviteCode.value = invite.id;
      } catch (err) {
        inviteError.value = err.message;
      }
    }

    // ---- Links ----
    // Groups are whatever the links use, so the picker always offers the groups already in the trip.
    const linkGroupNames = computed(() => groupNames(links.value));
    const groupedLinks = computed(() => groupLinks(links.value, linkSearch.value));

    function editLink(l) {
      editingLinkId.value = l.id;
      const { id, uid, createdAt, updatedAt, ...fields } = l;
      linkForm.value = fields;
      linkError.value = "";
    }
    function cancelLinkEdit() {
      editingLinkId.value = null;
      showLinkForm.value = false;
      linkForm.value = emptyLink();
      linkError.value = "";
    }
    async function saveLink() {
      const l = linkForm.value;
      const group = canonicalGroup(l.group || "", linkGroupNames.value);
      linkError.value = missing({ ...l, group }, ["name", "group", "url"]);
      if (linkError.value) return;
      const url = safeUrl(l.url);
      if (!url) return (linkError.value = "The link must start with https:// or http://.");
      const data = { name: l.name.trim(), description: (l.description || "").trim(), url, group };
      try {
        if (editingLinkId.value) {
          await updateDoc(doc(db, "trips", tripId, "links", editingLinkId.value), {
            ...data,
            uid: myUid.value,
            updatedAt: serverTimestamp(),
          });
        } else {
          await addDoc(collection(db, "trips", tripId, "links"), {
            ...data,
            uid: myUid.value,
            createdAt: serverTimestamp(),
          });
        }
        cancelLinkEdit();
      } catch (err) {
        linkError.value = err.message;
      }
    }
    async function removeLink(l) {
      try {
        await deleteDoc(doc(db, "trips", tripId, "links", l.id));
      } catch (err) {
        linkError.value = err.message;
      }
    }

    // ---- Todos ----
    // My todos are editable; everyone's are read-only, in one filterable table.
    const myTodos = computed(() => {
      const mine = sortTodos(todos.value.filter((t) => t.uid === myUid.value));
      return hideDoneTodos.value ? mine.filter((t) => !t.done) : mine;
    });
    const everyoneRows = computed(() =>
      sortRows(
        filterRows(todoRows(todos.value, members.value), {
          name: todoNameFilter.value,
          status: todoStatusFilter.value,
          uids: todoUserFilter.value,
        }),
        todoSort.value.key,
        todoSort.value.dir
      )
    );
    // Clicking the active column flips its direction; clicking another column sorts by it ascending.
    function sortBy(key) {
      const dir = todoSort.value.key === key && todoSort.value.dir === "asc" ? "desc" : "asc";
      todoSort.value = { key, dir };
    }
    const sortArrow = (key) =>
      todoSort.value.key !== key ? "" : todoSort.value.dir === "asc" ? " ▲" : " ▼";

    // Clicking a name toggles it in the filter. No names selected means everyone.
    function toggleUser(uid) {
      const ids = todoUserFilter.value;
      todoUserFilter.value = ids.includes(uid) ? ids.filter((id) => id !== uid) : [...ids, uid];
    }
    const userFilterLabel = computed(() => {
      const picked = members.value.filter((m) => todoUserFilter.value.includes(m.id)).map((m) => m.displayName);
      if (!picked.length) return "Everyone";
      return picked.length <= 2 ? picked.join(", ") : picked.length + " people";
    });

    function editTodo(t) {
      editingTodoId.value = t.id;
      todoForm.value = { text: t.text, dueDate: t.dueDate || "" };
      todoError.value = "";
    }
    function cancelTodoEdit() {
      editingTodoId.value = null;
      showTodoForm.value = false;
      todoForm.value = emptyTodo();
      todoError.value = "";
    }
    async function saveTodo() {
      const text = todoForm.value.text.trim();
      if (!text) return (todoError.value = "Please enter the todo.");
      const data = { text, dueDate: todoForm.value.dueDate || "" };
      try {
        if (editingTodoId.value) {
          // Editing keeps the done flag as it is.
          await updateDoc(doc(db, "trips", tripId, "todos", editingTodoId.value), {
            ...data,
            uid: myUid.value,
            updatedAt: serverTimestamp(),
          });
        } else {
          await addDoc(collection(db, "trips", tripId, "todos"), {
            ...data,
            uid: myUid.value,
            done: false,
            createdAt: serverTimestamp(),
          });
        }
        cancelTodoEdit();
      } catch (err) {
        todoError.value = err.message;
      }
    }
    async function toggleTodo(t) {
      try {
        await updateDoc(doc(db, "trips", tripId, "todos", t.id), {
          done: !t.done,
          uid: myUid.value,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        todoError.value = err.message;
      }
    }
    async function removeTodo(t) {
      try {
        await deleteDoc(doc(db, "trips", tripId, "todos", t.id));
      } catch (err) {
        todoError.value = err.message;
      }
    }

    const nameOf = (uid) => {
      const m = members.value.find((x) => x.id === uid);
      return m ? m.displayName : "Unknown member";
    };

    // Flights sorted by departure instant, so the list reads in trip order across zones.
    const sortedFlights = computed(() =>
      flights.value
        .slice()
        .sort((a, b) => zonedToUtc(a.departLocal, a.departTz) - zonedToUtc(b.departLocal, b.departTz))
    );
    const sortedLodging = computed(() =>
      lodging.value
        .slice()
        .sort((a, b) => zonedToUtc(a.checkInLocal, a.checkInTz) - zonedToUtc(b.checkInLocal, b.checkInTz))
    );

    // (Re)attach the trip listeners. Called on sign-in and again after joining, because
    // a read that failed for a non-member does not recover on its own.
    function startListeners(u) {
      stopListeners.forEach((stop) => stop());
      stopListeners = [];
      trip.value = null;
      members.value = [];
      flights.value = [];
      lodging.value = [];
      links.value = [];
      todos.value = [];
      dataError.value = "";
      tripLoaded.value = false;
      isAdmin.value = false;
      if (!u) return;

      // Only members see errors; a non-member is shown the join form instead.
      const onError = (err) => {
        tripLoaded.value = true;
        if (isMember.value) dataError.value = err.message;
      };
      const listen = (ref_, target) =>
        onSnapshot(
          target,
          (snap) => {
            const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            ref_.value = items;
          },
          onError
        );

      stopListeners.push(
        onSnapshot(
          doc(db, "trips", tripId),
          (snap) => {
            trip.value = snap.exists() ? snap.data() : null;
            tripLoaded.value = true;
          },
          onError
        ),
        listen(members, collection(db, "trips", tripId, "members")),
        listen(flights, collection(db, "trips", tripId, "flights")),
        listen(lodging, collection(db, "trips", tripId, "lodging")),
        listen(links, collection(db, "trips", tripId, "links")),
        listen(todos, collection(db, "trips", tripId, "todos"))
      );
      // Only admins can read their own admins/{uid} doc, so a denial means "not an admin".
      stopListeners.push(
        onSnapshot(
          doc(db, "admins", u.uid),
          (snap) => (isAdmin.value = snap.exists()),
          () => (isAdmin.value = false)
        )
      );
    }

    // Fires on load and on every sign-in or sign-out; Firebase restores a session on refresh.
    onAuthStateChanged(auth, (u) => {
      user.value = u;
      authReady.value = true;
      startListeners(u);
      if (u) {
        // Profile copy for the members list. A failure here shouldn't block the trip.
        setDoc(
          doc(db, "users", u.uid),
          { displayName: u.displayName || "", photoURL: u.photoURL || "" },
          { merge: true }
        ).catch((err) => (dataError.value = "Could not save profile: " + err.message));
      }
    });

    async function signIn() {
      authError.value = "";
      try {
        await signInWithPopup(auth, provider);
      } catch (err) {
        authError.value = err.message;
      }
    }

    // Join: check the invite, add my uid to the trip, then write my member doc and membership.
    async function joinTrip() {
      joinError.value = "";
      const code = inviteCode.value.trim();
      if (!code) return (joinError.value = "Enter an invite code.");
      try {
        const invite = await getDoc(doc(db, "invites", code));
        if (!invite.exists()) return (joinError.value = "That invite code was not found.");
        if (invite.data().tripId !== tripId) return (joinError.value = "That invite is for a different trip.");

        const u = user.value;
        await updateDoc(doc(db, "trips", tripId), { memberUids: arrayUnion(u.uid) });
        await setDoc(doc(db, "trips", tripId, "members", u.uid), {
          displayName: u.displayName || u.email || "Member",
          role: "member",
        });
        await setDoc(doc(db, "users", u.uid, "memberships", tripId), { joinedAt: serverTimestamp() });
        inviteCode.value = "";
        startListeners(u);
      } catch (err) {
        joinError.value = err.message;
      }
    }

    // Flights: anyone in the trip can add; only the author can change or delete.
    function editFlight(f) {
      editingFlightId.value = f.id;
      const { id, uid, createdAt, updatedAt, ...fields } = f;
      flightForm.value = fields;
      flightError.value = "";
    }
    function cancelFlightEdit() {
      editingFlightId.value = null;
      showFlightForm.value = false;
      flightForm.value = emptyFlight();
      flightError.value = "";
    }
    async function saveFlight() {
      flightError.value = missing(flightForm.value, [
        "airline", "flightNumber", "fromAirport", "toAirport", "departLocal", "arriveLocal",
      ]);
      if (flightError.value) return;
      const f = flightForm.value;
      if (zonedToUtc(f.arriveLocal, f.arriveTz) <= zonedToUtc(f.departLocal, f.departTz)) {
        return (flightError.value = "Arrival must be after departure (check each time zone).");
      }
      try {
        if (editingFlightId.value) {
          await updateDoc(doc(db, "trips", tripId, "flights", editingFlightId.value), {
            ...f,
            uid: myUid.value,
            updatedAt: serverTimestamp(),
          });
        } else {
          await addDoc(collection(db, "trips", tripId, "flights"), {
            ...f,
            uid: myUid.value,
            createdAt: serverTimestamp(),
          });
        }
        cancelFlightEdit();
      } catch (err) {
        flightError.value = err.message;
      }
    }
    async function removeFlight(f) {
      try {
        await deleteDoc(doc(db, "trips", tripId, "flights", f.id));
      } catch (err) {
        flightError.value = err.message;
      }
    }

    // Lodging: same pattern as flights.
    function editLodging(l) {
      editingLodgingId.value = l.id;
      const { id, uid, createdAt, updatedAt, ...fields } = l;
      lodgingForm.value = fields;
      lodgingError.value = "";
    }
    function cancelLodgingEdit() {
      editingLodgingId.value = null;
      showLodgingForm.value = false;
      lodgingForm.value = emptyLodging();
      lodgingError.value = "";
    }
    async function saveLodging() {
      lodgingError.value = missing(lodgingForm.value, [
        "propertyName", "checkInLocal", "checkOutLocal",
      ]);
      if (lodgingError.value) return;
      const l = lodgingForm.value;
      if (zonedToUtc(l.checkOutLocal, l.checkOutTz) <= zonedToUtc(l.checkInLocal, l.checkInTz)) {
        return (lodgingError.value = "Check-out must be after check-in (check each time zone).");
      }
      try {
        if (editingLodgingId.value) {
          await updateDoc(doc(db, "trips", tripId, "lodging", editingLodgingId.value), {
            ...l,
            uid: myUid.value,
            updatedAt: serverTimestamp(),
          });
        } else {
          await addDoc(collection(db, "trips", tripId, "lodging"), {
            ...l,
            uid: myUid.value,
            createdAt: serverTimestamp(),
          });
        }
        cancelLodgingEdit();
      } catch (err) {
        lodgingError.value = err.message;
      }
    }
    async function removeLodging(l) {
      try {
        await deleteDoc(doc(db, "trips", tripId, "lodging", l.id));
      } catch (err) {
        lodgingError.value = err.message;
      }
    }

    return {
      title: "Japan Ski Trip Planner",
      tagline: "Planning the trip, together",
      views: ["Overview", "Flights", "Lodging", "Guests", "Weather", "Links", "Todos"],
      currentView,
      weatherRows,
      weatherError,
      weatherLoading,
      weatherRange,
      forecastWindow,
      selectedDay,
      hourly,
      chart,
      loadWeather,
      user,
      authReady,
      authError,
      trip,
      members,
      flights,
      lodging,
      isMember,
      tripLoaded,
      nameOf,
      axis,
      ganttRows,
      dayLabel,
      selected,
      selectItem,
      dayPx,
      canZoomIn,
      canZoomOut,
      zoomIn,
      zoomOut,
      LANE_H,
      LABEL_PX,
      myUid,
      dataError,
      inviteCode,
      joinError,
      joinTrip,
      sortedFlights,
      sortedLodging,
      flightForm,
      editingFlightId,
      flightError,
      showFlightForm,
      showLodgingForm,
      links,
      showLinkForm,
      editingLinkId,
      linkForm,
      linkError,
      linkSearch,
      linkGroupNames,
      todos,
      showTodoForm,
      editingTodoId,
      todoForm,
      todoError,
      hideDoneTodos,
      myTodos,
      everyoneRows,
      todoNameFilter,
      todoStatusFilter,
      todoUserFilter,
      todoUserOpen,
      toggleUser,
      userFilterLabel,
      sortBy,
      sortArrow,
      editTodo,
      cancelTodoEdit,
      saveTodo,
      toggleTodo,
      removeTodo,
      groupedLinks,
      safeUrl,
      editLink,
      cancelLinkEdit,
      saveLink,
      removeLink,
      isAdmin,
      newInviteCode,
      inviteError,
      createInvite,
      saveFlight,
      editFlight,
      cancelFlightEdit,
      removeFlight,
      lodgingForm,
      editingLodgingId,
      lodgingError,
      saveLodging,
      editLodging,
      cancelLodgingEdit,
      removeLodging,
      timeZones: TIME_ZONES,
      signIn,
      logout: () => signOut(auth),
    };
  },
}).mount("#app");
