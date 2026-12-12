// Packing: one list per person. Everyone reads every list. Only the list's owner and an admin add, edit,
// tick or delete items on it. Items are grouped by category.
import { db, tripId } from "../js/store.js";
import { reportSaveError } from "../js/status.js";
import { categoryOf, categoryNames, groupByCategory, listOf, progressOf, filterByCategory } from "../js/lib/packing.js";
import { isTodoDone } from "../js/lib/todos.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed, watch } = Vue;

const firstName = (name) => (name || "Member").split(" ")[0];
// Each list's chip reads "Brendan (you)"; the grid and the form name the owner in full.

export default {
  name: "Packing",
  view: "views/packing.html",
  setup({ packing, members, myUid, isAdmin, nameOf }) {
    // Whose list is on screen: a member's id, or "all" for every list.
    const who = ref(myUid.value || "all");
    const categoryFilter = ref([]);
    watch(who, () => (categoryFilter.value = []));

    // The list an add goes to: the chosen person's, or mine when every list is showing.
    const listOwner = computed(() => (who.value === "all" ? myUid.value : who.value));
    // Only the list's owner and an admin change it. Owners and co-hosts get no extra rights here.
    const canEditList = (uid) => Boolean(uid) && (isAdmin.value || uid === myUid.value);
    const canEdit = computed(() => canEditList(listOwner.value));
    const canEditItem = (item) => canEditList(item.uid);
    const isDone = (item) => isTodoDone(item);

    // Person chips: everyone, then each member with how many items are on their list.
    const personChips = computed(() => [
      { id: "all", label: "Everyone", count: packing.value.length },
      ...members.value.map((m) => ({
        id: m.id,
        label: firstName(m.displayName) + (m.id === myUid.value ? " (you)" : ""),
        count: listOf(packing.value, m.id).length,
      })),
    ]);

    const inList = computed(() => listOf(packing.value, who.value));
    const progress = computed(() => progressOf(inList.value));
    const categoryChips = computed(() =>
      categoryNames(inList.value).map((key) => ({ key, count: inList.value.filter((i) => categoryOf(i) === key).length }))
    );
    const shown = computed(() => filterByCategory(inList.value, categoryFilter.value));
    const sections = computed(() => groupByCategory(shown.value));
    // Every list at once: items sorted by owner, then by text.
    const everyone = computed(() =>
      shown.value.slice().sort((a, b) => nameOf(a.uid).localeCompare(nameOf(b.uid)) || a.text.localeCompare(b.text))
    );
    const categories = computed(() => categoryNames(packing.value));
    const toggleCategory = (key) =>
      (categoryFilter.value = categoryFilter.value.includes(key)
        ? categoryFilter.value.filter((c) => c !== key)
        : [...categoryFilter.value, key]);
    const listName = computed(() => (who.value === "all" ? "Everyone's lists" : nameOf(who.value)));

    // The add and edit dialog.
    const showForm = ref(false);
    const editingId = ref(null);
    const form = ref({ text: "", category: "", error: "" });
    const formTitle = computed(() => (editingId.value ? "Edit item" : "Add an item"));
    const formOwner = computed(() => nameOf(listOwner.value));

    function openAdd() {
      if (!canEdit.value) return;
      editingId.value = null;
      form.value = { text: "", category: "", error: "" };
      showForm.value = true;
    }
    function editItem(item) {
      editingId.value = item.id;
      form.value = { text: item.text, category: item.category || "", error: "" };
      showForm.value = true;
    }
    function closeForm() {
      showForm.value = false;
      editingId.value = null;
      form.value = { text: "", category: "", error: "" };
    }
    async function savePacked() {
      const text = form.value.text.trim();
      if (!text) return (form.value.error = "Enter an item to pack.");
      const data = { text, category: form.value.category.trim() };
      try {
        if (editingId.value) {
          await updateDoc(doc(db, "trips", tripId, "packing", editingId.value), { ...data, updatedAt: serverTimestamp() });
        } else {
          await addDoc(collection(db, "trips", tripId, "packing"), {
            ...data,
            uid: listOwner.value,
            done: false,
            createdAt: serverTimestamp(),
          });
        }
        closeForm();
      } catch (err) {
        form.value.error = err.message;
      }
    }
    async function setPacked(item, packed) {
      if (!canEditItem(item)) return;
      try {
        await updateDoc(doc(db, "trips", tripId, "packing", item.id), { done: packed, updatedAt: serverTimestamp() });
      } catch (err) {
        reportSaveError(err, () => setPacked(item, packed));
      }
    }
    async function removeItem(item) {
      try {
        await deleteDoc(doc(db, "trips", tripId, "packing", item.id));
      } catch (err) {
        reportSaveError(err, () => removeItem(item));
      }
    }

    return {
      packing,
      who,
      personChips,
      inList,
      progress,
      categoryChips,
      categoryFilter,
      toggleCategory,
      sections,
      everyone,
      categories,
      listName,
      canEdit,
      canEditItem,
      isDone,
      showForm,
      editingId,
      form,
      formTitle,
      formOwner,
      openAdd,
      editItem,
      closeForm,
      savePacked,
      setPacked,
      removeItem,
      categoryOf,
      nameOf,
    };
  },
};
