// Loaded as a module so it can import Firebase. Vue is the classic global from index.html.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { firebaseConfig } from "./firebase-config.js";

const { createApp, ref } = Vue;

const auth = getAuth(initializeApp(firebaseConfig));
const provider = new GoogleAuthProvider();

createApp({
  setup() {
    const user = ref(null);
    const authReady = ref(false);
    const authError = ref("");

    // Fires on load and on every sign-in or sign-out; Firebase restores a session on refresh.
    onAuthStateChanged(auth, (u) => {
      user.value = u;
      authReady.value = true;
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
      signIn,
      logout: () => signOut(auth),
    };
  },
}).mount("#app");
