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

export default {
  name: "Packing",
  view: "views/packing.html",
  setup({ packing, members, myUid, isAdmin, nameOf }) {
    // The lists on screen: the people picked in the chips. Nobody picked means everyone.
    const picked = ref([]);
    const categoryFilter = ref([]);
    watch(picked, () => (categoryFilter.value = []), { deep: true });
    const toggleWho = (uid) =>
      (picked.value = picked.value.includes(uid) ? picked.value.filter((id) => id !== uid) : [...picked.value, uid]);

    // Only the list's owner and an admin change it. Owners and co-hosts get no extra rights here.
    const canEditList = (uid) => Boolean(uid) && (isAdmin.value || uid === myUid.value);
    const canEditItem = (item) => canEditList(item.uid);
    const isDone = (item) => isTodoDone(item);
    // The lists I can add to: mine, and every list when I am an admin.
    const ownerOptions = computed(() => members.value.filter((m) => canEditList(m.id)));
    const canAdd = computed(() => ownerOptions.value.length > 0);

    // Person chips: each member with how many items are on their list.
    const personChips = computed(() =>
      members.value.map((m) => ({
        id: m.id,
        label: firstName(m.displayName) + (m.id === myUid.value ? " (you)" : ""),
        count: listOf(packing.value, m.id).length,
      }))
    );

    const shownItems = computed(() =>
      picked.value.length ? packing.value.filter((i) => picked.value.includes(i.uid)) : packing.value
    );
    const progress = computed(() => progressOf(shownItems.value));
    const categoryChips = computed(() =>
      categoryNames(shownItems.value).map((key) => ({ key, count: shownItems.value.filter((i) => categoryOf(i) === key).length }))
    );
    const shown = computed(() => filterByCategory(shownItems.value, categoryFilter.value));
    // One person picked: their items in category sections. Otherwise every shown item in one grid, with owners.
    const onePerson = computed(() => picked.value.length === 1);
    const sections = computed(() => groupByCategory(shown.value));
    const grid = computed(() =>
      shown.value.slice().sort((a, b) => nameOf(a.uid).localeCompare(nameOf(b.uid)) || a.text.localeCompare(b.text))
    );
    const toggleCategory = (key) =>
      (categoryFilter.value = categoryFilter.value.includes(key)
        ? categoryFilter.value.filter((c) => c !== key)
        : [...categoryFilter.value, key]);
    const listName = computed(() => {
      if (!picked.value.length) return "Everyone's lists";
      return picked.value.map((uid) => nameOf(uid)).join(", ");
    });
    const categories = computed(() => categoryNames(packing.value));

    // The add and edit dialog. An add goes to the person picked in the chips (when that's a list I can change),
    // otherwise to my own list.
    const showForm = ref(false);
    const editingId = ref(null);
    const blankForm = () => ({ text: "", category: "", owner: myUid.value, error: "" });
    const form = ref(blankForm());
    const formTitle = computed(() => (editingId.value ? "Edit item" : "Add an item"));

    function openAdd() {
      if (!canAdd.value) return;
      editingId.value = null;
      const only = picked.value.length === 1 && canEditList(picked.value[0]) ? picked.value[0] : myUid.value;
      form.value = { ...blankForm(), owner: only };
      showForm.value = true;
    }
    function editItem(item) {
      editingId.value = item.id;
      form.value = { text: item.text, category: item.category || "", owner: item.uid, error: "" };
      showForm.value = true;
    }
    function closeForm() {
      showForm.value = false;
      editingId.value = null;
      form.value = blankForm();
    }
    async function savePacked() {
      const text = form.value.text.trim();
      if (!text) return (form.value.error = "Enter an item to pack.");
      const data = { text, category: form.value.category.trim() };
      try {
        if (editingId.value) {
          await updateDoc(doc(db, "trips", tripId, "packing", editingId.value), { ...data, updatedAt: serverTimestamp() });
        } else {
          if (!canEditList(form.value.owner)) return (form.value.error = "Pick a list you can add to.");
          await addDoc(collection(db, "trips", tripId, "packing"), {
            ...data,
            uid: form.value.owner,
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
      picked,
      toggleWho,
      personChips,
      shownItems,
      shown,
      progress,
      categoryChips,
      categoryFilter,
      toggleCategory,
      onePerson,
      sections,
      grid,
      categories,
      listName,
      canAdd,
      canEditItem,
      isDone,
      ownerOptions,
      showForm,
      editingId,
      form,
      formTitle,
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
