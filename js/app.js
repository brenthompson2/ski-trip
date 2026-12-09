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
  setDoc,
  collection,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
import { tripId } from "./site-config.js";

const { createApp, ref } = Vue;

const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);
const provider = new GoogleAuthProvider();

createApp({
  setup() {
    const user = ref(null);
    const authReady = ref(false);
    const authError = ref("");
    const trip = ref(null);
    const members = ref([]);
    const dataError = ref("");

    let stopListeners = [];

    // Fires on load and on every sign-in or sign-out; Firebase restores a session on refresh.
    onAuthStateChanged(auth, async (u) => {
      user.value = u;
      authReady.value = true;

      stopListeners.forEach((stop) => stop());
      stopListeners = [];
      trip.value = null;
      members.value = [];
      dataError.value = "";
      if (!u) return;

      // Profile copy for the members list. A failure here shouldn't block the trip.
      setDoc(
        doc(db, "users", u.uid),
        { displayName: u.displayName || "", photoURL: u.photoURL || "" },
        { merge: true }
      ).catch((err) => (dataError.value = "Could not save profile: " + err.message));

      // Rules decide what this user can read. A non-member gets a permissions error here.
      const onError = (err) => (dataError.value = err.message);
      stopListeners.push(
        onSnapshot(
          doc(db, "trips", tripId),
          (snap) => (trip.value = snap.exists() ? snap.data() : null),
          onError
        ),
        onSnapshot(
          collection(db, "trips", tripId, "members"),
          (snap) => (members.value = snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
          onError
        )
      );
    });

    async function signIn() {
      authError.value = "";
      try {
        await signInWithPopup(auth, provider);
      } catch (err) {
        authError.value = err.message;
      }
    }

    return {
      title: "Japan Ski Trip Planner",
      tagline: "Planning the trip, together",
      views: ["Travel", "Weather", "Links", "Todos"],
      currentView: ref("Travel"),
      user,
      authReady,
      authError,
      trip,
      members,
      dataError,
      signIn,
      logout: () => signOut(auth),
    };
  },
}).mount("#app");
