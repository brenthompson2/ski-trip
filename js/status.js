// Shared app status: whether the device is online, the one save-failed toast, and the offline write guard.
// Pages report a failed one-tap write with reportSaveError; forms that stay open show their own message.
const { ref } = Vue;

// navigator.onLine turns false only when the device has no network. A server that cannot be reached still counts as online.
export const online = ref(navigator.onLine);

// When the data last came from the server (not the offline cache). Shown in the offline banner.
export const lastUpdated = ref(null);
window.addEventListener("online", () => (online.value = true));
window.addEventListener("offline", () => (online.value = false));

// The save-failed toast: a message and an optional retry. A newer failure replaces the older one.
export const toast = ref(null);

export function reportSaveError(err, retry) {
  console.error(err);
  toast.value = { message: "Couldn't save that change.", retry: retry || null };
}

export function dismissToast() {
  toast.value = null;
}

// Retry closes the toast first. If the retry fails too, the toast comes back.
export async function retryToast() {
  const t = toast.value;
  toast.value = null;
  if (t && t.retry) await t.retry();
}

// Controls that change data. While offline they do nothing (see blockWhenOffline).
const WRITE_CONTROLS = [
  'button[type="submit"]',
  ".add-btn",
  ".danger-btn",
  ".icon-btn.danger",
  ".google",
  ".toast-btn",
  ".todo-check",
  'select[aria-label="Role"]',
].join(", ");

// Capture phase on the document, so a blocked click, submit or change never reaches the page's own handler.
// This also covers the keyboard: pressing Enter in a form fires the same submit event.
function blockWhenOffline(e) {
  if (online.value) return;
  const t = e.target;
  if (!(t instanceof Element)) return;
  if (e.type === "submit" || t.closest(WRITE_CONTROLS)) {
    e.preventDefault();
    e.stopPropagation();
  }
}
["click", "submit", "change"].forEach((type) => document.addEventListener(type, blockWhenOffline, true));
