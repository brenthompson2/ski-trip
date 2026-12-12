// Shared state for every page: sign-in, the trips the user can open, the selected trip and its data, and joining.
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
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  arrayUnion,
  collection,
  onSnapshot,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { tripId as siteTripId } from "./site-config.js";
import { lastUpdated } from "./status.js";

const { ref, computed, watch } = Vue;

export const TIME_ZONES = [
  "Asia/Tokyo",
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "America/Anchorage",
  "Pacific/Honolulu",
  "UTC",
];

// Required-field check shared by the forms. Returns an error message or "".
export function missing(form, fields) {
  const empty = fields.filter((f) => !form[f]);
  return empty.length ? "Please fill in: " + empty.join(", ") : "";
}

// Day label such as "Sat, Feb 7", taken in the trip's dates (no time zone shift).
export const dayLabel = (d) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC", weekday: "short", month: "short", day: "numeric",
  });

const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
// Saved data stays on the device, so a trip still shows offline. Open tabs share one cache.
export const db = initializeFirestore(fbApp, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
const provider = new GoogleAuthProvider();

const LAST_TRIP_KEY = "lastTripId";

// The selected trip's id. Pages import this binding and read it when they save, so it always
// points at the trip on screen.
export let tripId = localStorage.getItem(LAST_TRIP_KEY) || siteTripId;

const user = ref(null);
const authReady = ref(false);
const authError = ref("");
const currentTripId = ref(tripId);
const trip = ref(null); // the selected trip's document, or null
const members = ref([]);
const flights = ref([]);
const lodging = ref([]);
const links = ref([]);
const todos = ref([]);
const excursions = ref([]);
const packing = ref([]);
const dataError = ref("");
// True once the selected trip's read has answered (with data or a denial), so non-members don't see a flash of the join form.
const tripLoaded = ref(false);
const membershipIds = ref([]); // trips the user belongs to
const membershipsLoaded = ref(false);
const tripNames = ref({}); // id -> name, for the trips the user belongs to
const allTrips = ref([]); // admins only: every trip in the database
const isAdmin = ref(false);
const inviteCode = ref("");
const joinError = ref("");
const joining = ref(false);

let stopUser = [];
let stopTrip = [];
let stopAllTrips = null;
const stopNames = new Map();

// A user is a member when the selected trip lists their uid. Admins can open any trip without joining.
const isMember = computed(() =>
  Boolean(user.value && trip.value && trip.value.memberUids.includes(user.value.uid))
);
const canView = computed(() => isMember.value || isAdmin.value);
const myUid = computed(() => (user.value ? user.value.uid : null));
const myRole = computed(() => {
  const m = members.value.find((x) => x.id === myUid.value);
  return m ? m.role : null;
});
const isOwner = computed(() => Boolean(trip.value && myUid.value === trip.value.ownerUid));
// Authors can change their own entries; admins, owners and co-hosts can change any entry in the trip.
const canManage = (entry) => Boolean(entry.uid === myUid.value || canEdit.value);
const canEdit = computed(() => isAdmin.value || myRole.value === "owner" || myRole.value === "cohost");
const tripTz = computed(() => (trip.value && trip.value.timezone) || "Asia/Tokyo");

const nameOf = (uid) => {
  const m = members.value.find((x) => x.id === uid);
  return m ? m.displayName : "Unknown member";
};

// The dropdown lists every trip for admins, otherwise the trips the user belongs to.
// A trip the user is a member of is listed even if its membership entry is missing.
const tripOptions = computed(() => {
  if (isAdmin.value) return allTrips.value;
  const opts = membershipIds.value.map((id) => ({ id, name: tripNames.value[id] || "Trip" }));
  if (isMember.value && !opts.some((o) => o.id === currentTripId.value)) {
    opts.unshift({ id: currentTripId.value, name: trip.value.name || "Untitled trip" });
  }
  return opts;
});

// Listeners that depend on the signed-in user: their trip list and admin flag.
function attachUser(u) {
  stopUser.forEach((stop) => stop());
  stopUser = [];
  stopNames.forEach((stop) => stop());
  stopNames.clear();
  membershipIds.value = [];
  membershipsLoaded.value = false;
  tripNames.value = {};
  isAdmin.value = false;
  if (!u) return;

  stopUser.push(
    onSnapshot(
      collection(db, "users", u.uid, "memberships"),
      (snap) => {
        membershipIds.value = snap.docs.map((d) => d.id);
        membershipsLoaded.value = true;
      },
      () => (membershipsLoaded.value = true)
    ),
    // Only admins can read their own admins/{uid} doc, so a denial means "not an admin".
    onSnapshot(
      doc(db, "admins", u.uid),
      (snap) => (isAdmin.value = snap.exists()),
      () => (isAdmin.value = false)
    )
  );
}

// A failed Firestore listener stops for good, so a failed trip listener is attached again after a pause.
// Once a read of it succeeds, its error clears.
const RETRY_MIN_MS = 3000;
const RETRY_MAX_MS = 60000;
const listenErrors = new Map(); // listener name -> error message, for the trip listeners that failed
let lastListenError = "";
let retryTimer = null;
let retryDelay = RETRY_MIN_MS;

function setListenError(key, message) {
  if (message) listenErrors.set(key, message);
  else listenErrors.delete(key);
  const next = listenErrors.size ? listenErrors.values().next().value : "";
  if (next) dataError.value = next;
  else if (dataError.value === lastListenError) dataError.value = "";
  lastListenError = next;
  if (!next) retryDelay = RETRY_MIN_MS;
}

// Only people who can see the trip get a retry; anyone else is shown the join form instead.
function scheduleRetry() {
  if (retryTimer || !canView.value) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
    attachTrip(true);
  }, retryDelay);
}

// Listeners for the selected trip: its document and everything under it.
// Called whenever the user or the selected trip changes. A retry keeps the data already on screen.
function attachTrip(retrying = false) {
  stopTrip.forEach((stop) => stop());
  stopTrip = [];
  clearTimeout(retryTimer);
  retryTimer = null;
  if (!retrying) {
    trip.value = null;
    members.value = [];
    flights.value = [];
    lodging.value = [];
    links.value = [];
    todos.value = [];
    excursions.value = [];
    packing.value = [];
    dataError.value = "";
    listenErrors.clear();
    lastListenError = "";
    retryDelay = RETRY_MIN_MS;
    tripLoaded.value = false;
  }
  if (!user.value) return;

  const id = currentTripId.value;
  // Only people who can see the trip see errors; anyone else is shown the join form instead.
  const onError = (key) => (err) => {
    tripLoaded.value = true;
    if (canView.value) {
      setListenError(key, err.message);
      scheduleRetry();
    }
  };
  const listen = (key, target, list) =>
    onSnapshot(
      target,
      (snap) => {
        list.value = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setListenError(key, "");
        if (!snap.metadata.fromCache) lastUpdated.value = new Date();
      },
      onError(key)
    );

  stopTrip.push(
    onSnapshot(
      doc(db, "trips", id),
      (snap) => {
        trip.value = snap.exists() ? snap.data() : null;
        tripLoaded.value = true;
        setListenError("trip", "");
      },
      onError("trip")
    ),
    listen("members", collection(db, "trips", id, "members"), members),
    listen("flights", collection(db, "trips", id, "flights"), flights),
    listen("lodging", collection(db, "trips", id, "lodging"), lodging),
    listen("links", collection(db, "trips", id, "links"), links),
    listen("todos", collection(db, "trips", id, "todos"), todos),
    listen("excursions", collection(db, "trips", id, "excursions"), excursions),
    listen("packing", collection(db, "trips", id, "packing"), packing)
  );
}

// Switch the whole app to another trip, and remember the choice on this device.
function selectTrip(id) {
  currentTripId.value = id;
  tripId = id;
  localStorage.setItem(LAST_TRIP_KEY, id);
  attachTrip();
}

// Admins: keep the list of every trip while they are an admin.
watch(isAdmin, (admin) => {
  if (stopAllTrips) stopAllTrips();
  stopAllTrips = null;
  allTrips.value = [];
  if (!admin || !user.value) return;
  stopAllTrips = onSnapshot(
    collection(db, "trips"),
    (snap) => (allTrips.value = snap.docs.map((d) => ({ id: d.id, name: d.data().name || "Untitled trip" }))),
    (err) => (dataError.value = err.message)
  );
});

// One listener per trip the user belongs to, so the dropdown can show names.
watch(membershipIds, (ids) => {
  for (const [id, stop] of stopNames) {
    if (!ids.includes(id)) {
      stop();
      stopNames.delete(id);
    }
  }
  for (const id of ids) {
    if (stopNames.has(id)) continue;
    stopNames.set(
      id,
      onSnapshot(
        doc(db, "trips", id),
        (snap) => (tripNames.value = { ...tripNames.value, [id]: snap.exists() ? snap.data().name || "Untitled trip" : "" }),
        () => {}
      )
    );
  }
});

// If the selected trip can't be opened (not a member, not an admin), move to the first trip that can.
watch([tripOptions, canView, tripLoaded, membershipsLoaded], () => {
  const opts = tripOptions.value;
  if (membershipsLoaded.value && tripLoaded.value && !canView.value && opts.length) selectTrip(opts[0].id);
});

// Fires on load and on every sign-in or sign-out; Firebase restores a session on refresh.
onAuthStateChanged(auth, (u) => {
  user.value = u;
  authReady.value = true;
  attachUser(u);
  attachTrip();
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

// Join: check the invite, add my uid to its trip, write my member doc and membership, then open that trip.
async function joinTrip() {
  joinError.value = "";
  const typed = inviteCode.value.trim();
  if (!typed) return (joinError.value = "Enter an invite code.");
  if (joining.value) return;
  joining.value = true;
  try {
    // Codes are shown as XXXX-XXXX in capitals. Older codes are kept exactly as they were made, so try the typed text first.
    let invite = await getDoc(doc(db, "invites", typed));
    const short = typed.replace(/-/g, "").toUpperCase();
    if (!invite.exists() && short !== typed) invite = await getDoc(doc(db, "invites", short));
    if (!invite.exists()) return (joinError.value = "This code is no longer valid. Ask a guest for the current code.");
    const target = invite.data().tripId;

    const u = user.value;
    await updateDoc(doc(db, "trips", target), { memberUids: arrayUnion(u.uid) });
    await setDoc(doc(db, "trips", target, "members", u.uid), {
      displayName: u.displayName || u.email || "Member",
      role: "member",
    });
    await setDoc(doc(db, "users", u.uid, "memberships", target), { joinedAt: serverTimestamp() });
    inviteCode.value = "";
    selectTrip(target);
  } catch (err) {
    joinError.value = err.message;
  } finally {
    joining.value = false;
  }
}

// Everything a page reads or changes goes through this object. Its values are refs.
export const store = {
  user,
  authReady,
  authError,
  trip,
  members,
  flights,
  lodging,
  links,
  todos,
  excursions,
  packing,
  dataError,
  tripLoaded,
  membershipsLoaded,
  isAdmin,
  isMember,
  canView,
  canEdit,
  canManage,
  isOwner,
  myRole,
  myUid,
  tripTz,
  nameOf,
  currentTripId,
  tripOptions,
  allTrips,
  selectTrip,
  inviteCode,
  joinError,
  joining,
  joinTrip,
  signIn,
  logout: () => signOut(auth),
};
