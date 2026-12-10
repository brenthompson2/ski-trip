// Light, dark, or follow the device (System). Classic script, loaded in <head> before the
// stylesheet so the right theme is applied before anything paints.
//
// The choice is stored on this device only. It sets data-theme on <html> to "light" or "dark"
// (System is resolved here), and css/styles.css reads that attribute.
(function () {
  var KEY = "trips-theme";
  var NEXT = { system: "light", light: "dark", dark: "system" };
  var media = window.matchMedia("(prefers-color-scheme: dark)");

  function readPreference() {
    try {
      var saved = localStorage.getItem(KEY);
      return saved === "light" || saved === "dark" ? saved : "system";
    } catch (err) {
      return "system"; // storage can be blocked (private mode, sandboxed frames)
    }
  }

  var preference = readPreference();

  function apply() {
    var resolved = preference === "system" ? (media.matches ? "dark" : "light") : preference;
    document.documentElement.setAttribute("data-theme", resolved);
  }

  // Set the preference ("system", "light" or "dark"). Returns it, or does nothing if unknown.
  function set(value) {
    if (!(value in NEXT)) return preference;
    preference = value;
    try {
      localStorage.setItem(KEY, preference);
    } catch (err) {
      // Not saved; the choice still applies for this page view.
    }
    apply();
    return preference;
  }

  // Cycle System -> Light -> Dark -> System. Returns the new preference.
  function next() {
    return set(NEXT[preference]);
  }

  // When the device switches between light and dark, follow it if the user chose System.
  media.addEventListener("change", function () {
    if (preference === "system") apply();
  });

  apply();

  window.TripTheme = {
    get: function () { return preference; },
    set: set,
    next: next,
  };
})();
