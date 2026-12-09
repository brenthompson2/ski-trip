// Shared state for every page: sign-in, the trip, its members and data, and joining.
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
  updateDoc,
  arrayUnion,
  collection,
  onSnapshot,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { tripId } from "./site-config.js";

const { ref, computed } = Vue;

export { tripId };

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
export const db = getFirestore(fbApp);
const provider = new GoogleAuthProvider();

const user = ref(null);
const authReady = ref(false);
const authError = ref("");
const trip = ref(null);
const members = ref([]);
const flights = ref([]);
const lodging = ref([]);
const links = ref([]);
const todos = ref([]);
const dataError = ref("");
// True once the trip read has answered (with data or a denial), so non-members don't see a flash of join form.
const tripLoaded = ref(false);
const isAdmin = ref(false);
const inviteCode = ref("");
const joinError = ref("");

let stopListeners = [];

// A user is a member when the trip lists their uid. Non-members get no trip data.
const isMember = computed(() =>
  Boolean(user.value && trip.value && trip.value.memberUids.includes(user.value.uid))
);
const myUid = computed(() => (user.value ? user.value.uid : null));
const tripTz = computed(() => (trip.value && trip.value.timezone) || "Asia/Tokyo");
// Authors can change their own entries; admins can change any entry in the trip.
const canManage = (entry) => Boolean(entry.uid === myUid.value || isAdmin.value);

const nameOf = (uid) => {
  const m = members.value.find((x) => x.id === uid);
  return m ? m.displayName : "Unknown member";
};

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
        ref_.value = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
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
  dataError,
  tripLoaded,
  isAdmin,
  isMember,
  myUid,
  tripTz,
  nameOf,
  canManage,
  inviteCode,
  joinError,
  joinTrip,
  signIn,
  logout: () => signOut(auth),
};
