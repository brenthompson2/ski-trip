// Todos: one filter bar (search, people, groups, hide completed) drives the cards and the table. It defaults to you. Admins can tick and edit anyone's todo.
import { db, tripId } from "../js/store.js";
import { reportSaveError } from "../js/status.js";
import { canonicalGroup } from "../js/lib/links.js";
import { todoRows, filterRows, sortRows, todoGroupNames, groupTodos } from "../js/lib/todos.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed, nextTick } = Vue;

const emptyTodo = () => ({ text: "", dueDate: "", group: "" });

export default {
  name: "Todos",
  view: "views/todos.html",
  setup({ todos, members, myUid, nameOf, isAdmin }) {
    const showTodoForm = ref(false);
    const editingTodoId = ref(null);
    const editingTodoUid = ref(null);
    const todoForm = ref(emptyTodo());
    const todoError = ref("");
    const hideDoneTodos = ref(false);
    const todoNameFilter = ref("");
    const todoStatusFilter = ref("all");
    // Phones fold the filters behind a button; wide screens always show them.
    const todoFiltersOpen = ref(false);
    // Null until the user picks a person; until then the filter is the current user. An empty list means everyone.
    const todoUserFilter = ref(null);
    const personFilter = computed(() => todoUserFilter.value ?? (myUid.value ? [myUid.value] : []));
    // Groups picked from the chips. None picked means every group.
    const groupFilter = ref([]);
    // Admins can tick anyone's todo; everyone else only their own.
    const canTick = (r) => r.uid === myUid.value || isAdmin.value;
    const todoSort = ref({ key: "dueDate", dir: "asc" });

    const mine = computed(() => todos.value.filter((t) => t.uid === myUid.value));
    const myLeft = computed(() => mine.value.filter((t) => !t.done).length);
    const myDated = computed(() => mine.value.filter((t) => !t.done && t.dueDate).length);
    const allOpen = computed(() => todos.value.filter((t) => !t.done).length);
    const allDone = computed(() => todos.value.length - allOpen.value);

    // Group chips: one per group in use, with its count across the trip.
    const groupNames = computed(() => todoGroupNames(todos.value));
    const groupChips = computed(() =>
      groupNames.value.map((g) => ({ key: g, label: g, count: todos.value.filter((t) => t.group === g).length }))
    );
    // Clicking a group chip toggles it. No group picked means every group.
    function toggleGroup(g) {
      const picked = groupFilter.value;
      groupFilter.value = picked.includes(g) ? picked.filter((x) => x !== g) : [...picked, g];
    }

    // The cards and the table share the search, person, group and hide-completed filters.
    const cardRows = computed(() =>
      sortRows(
        filterRows(todoRows(todos.value, members.value), {
          name: todoNameFilter.value,
          uids: personFilter.value,
          groups: groupFilter.value,
        }).filter((r) => !(hideDoneTodos.value && r.done)),
        todoSort.value.key,
        todoSort.value.dir
      )
    );
    const cardOpenGroups = computed(() => groupTodos(cardRows.value.filter((r) => !r.done)));
    const cardDoneGroups = computed(() => groupTodos(cardRows.value.filter((r) => r.done)));
    // The table adds its own status filter on top of the shared ones.
    const tableRows = computed(() => filterRows(cardRows.value, { status: todoStatusFilter.value }));

    // The filter chips: one per trip member, with how many todos they have.
    const userChips = computed(() =>
      members.value.map((m) => ({
        id: m.id,
        name: m.displayName,
        count: todos.value.filter((t) => t.uid === m.id).length,
      }))
    );

    // Progress ring for my todos: counts every todo of mine, so hiding completed ones doesn't change it.
    const myProgress = computed(() => {
      const done = mine.value.filter((t) => t.done).length;
      return { done, total: mine.value.length, pct: mine.value.length ? Math.round((done / mine.value.length) * 100) : 0 };
    });

    // Clicking the active column flips its direction; clicking another column sorts by it ascending.
    function sortBy(key) {
      const dir = todoSort.value.key === key && todoSort.value.dir === "asc" ? "desc" : "asc";
      todoSort.value = { key, dir };
    }
    const sortArrow = (key) =>
      todoSort.value.key !== key ? "" : todoSort.value.dir === "asc" ? " ▲" : " ▼";

    // Clicking a name toggles it in the filter. No names selected means everyone.
    function toggleUser(uid) {
      const ids = personFilter.value;
      todoUserFilter.value = ids.includes(uid) ? ids.filter((id) => id !== uid) : [...ids, uid];
    }

    const todoFormTitle = computed(() =>
      !editingTodoId.value ? "Add a todo"
        : editingTodoUid.value === myUid.value ? "Edit todo"
        : "Edit " + nameOf(editingTodoUid.value) + "'s todo"
    );
    function editTodo(t) {
      editingTodoId.value = t.id;
      editingTodoUid.value = t.uid;
      todoForm.value = { text: t.text, dueDate: t.dueDate || "", group: t.group || "" };
      todoError.value = "";
    }
    // Editing someone else's todo from the cards or table. The form sits above the filters, so scroll to it.
    function editAnyTodo(r) {
      const t = todos.value.find((x) => x.id === r.id);
      if (!t) return;
      editTodo(t);
      nextTick(() => document.getElementById("todo-form")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
    function cancelTodoEdit() {
      editingTodoId.value = null;
      editingTodoUid.value = null;
      showTodoForm.value = false;
      todoForm.value = emptyTodo();
      todoError.value = "";
    }
    async function saveTodo() {
      const text = todoForm.value.text.trim();
      if (!text) return (todoError.value = "Please enter the todo.");
      const group = canonicalGroup(todoForm.value.group || "", groupNames.value);
      const data = { text, dueDate: todoForm.value.dueDate || "", group };
      try {
        if (editingTodoId.value) {
          // Editing keeps the done flag and the author as they are.
          await updateDoc(doc(db, "trips", tripId, "todos", editingTodoId.value), {
            ...data,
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
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        reportSaveError(err, () => toggleTodo(t));
      }
    }
    async function removeTodo(t) {
      try {
        await deleteDoc(doc(db, "trips", tripId, "todos", t.id));
      } catch (err) {
        reportSaveError(err, () => removeTodo(t));
      }
    }

    return {
      todos,
      isAdmin,
      todoFormTitle,
      editAnyTodo,
      showTodoForm,
      editingTodoId,
      todoForm,
      todoError,
      hideDoneTodos,
      todoFiltersOpen,
      personFilter,
      canTick,
      myLeft,
      myDated,
      allOpen,
      allDone,
      myProgress,
      cardOpenGroups,
      cardDoneGroups,
      tableRows,
      todoNameFilter,
      todoStatusFilter,
      todoUserFilter,
      userChips,
      toggleUser,
      groupNames,
      groupFilter,
      groupChips,
      toggleGroup,
      sortBy,
      sortArrow,
      editTodo,
      cancelTodoEdit,
      saveTodo,
      toggleTodo,
      removeTodo,
    };
  },
};
