// Todos: my todos are editable; everyone's are read-only, except an admin can tick any todo. Wide screens show both side by side.
import { db, tripId } from "../js/store.js";
import { reportSaveError } from "../js/status.js";
import { canonicalGroup } from "../js/lib/links.js";
import { sortTodos, todoRows, filterRows, sortRows, todoGroupNames, groupTodos } from "../js/lib/todos.js";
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
    // Null until the user picks a person; until then the filter is the current user. An empty list means everyone.
    const todoUserFilter = ref(null);
    const personFilter = computed(() => todoUserFilter.value ?? (myUid.value ? [myUid.value] : []));
    // Admins can tick anyone's todo; everyone else only their own.
    const canTick = (r) => r.uid === myUid.value || isAdmin.value;
    const todoSort = ref({ key: "dueDate", dir: "asc" });

    // Group chips: one per group in use, with its count across the trip. None selected means every group.
    const groupFilter = ref([]);
    const groupNames = computed(() => todoGroupNames(todos.value));
    const groupChips = computed(() =>
      groupNames.value.map((g) => ({ key: g, label: g, count: todos.value.filter((t) => t.group === g).length }))
    );
    function toggleGroup(g) {
      const picked = groupFilter.value;
      groupFilter.value = picked.includes(g) ? picked.filter((x) => x !== g) : [...picked, g];
    }

    const mineAll = computed(() => sortTodos(todos.value.filter((t) => t.uid === myUid.value)));
    const mineOpen = computed(() => mineAll.value.filter((t) => !t.done));
    const mineDone = computed(() => mineAll.value.filter((t) => t.done));
    const myLeft = computed(() => mineOpen.value.length);
    const myDated = computed(() => mineOpen.value.filter((t) => t.dueDate).length);
    const allOpen = computed(() => todos.value.filter((t) => !t.done).length);
    const allDone = computed(() => todos.value.length - allOpen.value);
    const everyoneRows = computed(() =>
      sortRows(
        filterRows(todoRows(todos.value, members.value), {
          name: todoNameFilter.value,
          status: todoStatusFilter.value,
          uids: personFilter.value,
          groups: groupFilter.value,
        }).filter((r) => !(hideDoneTodos.value && r.done)),
        todoSort.value.key,
        todoSort.value.dir
      )
    );

    // The lists are sectioned by group. My lists follow the group chip; the table has the same filter.
    const inGroup = (t) => !groupFilter.value.length || groupFilter.value.includes(t.group || "");
    const mineOpenGroups = computed(() => groupTodos(mineOpen.value.filter(inGroup)));
    const mineDoneGroups = computed(() => groupTodos(mineDone.value.filter(inGroup)));
    // Phones show everyone's todos in the same TO DO and DONE groups; the table filters apply to them too.
    const everyoneOpenGroups = computed(() => groupTodos(everyoneRows.value.filter((r) => !r.done)));
    const everyoneDoneGroups = computed(() => groupTodos(everyoneRows.value.filter((r) => r.done)));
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
      const mine = todos.value.filter((t) => t.uid === myUid.value);
      const done = mine.filter((t) => t.done).length;
      return { done, total: mine.length, pct: mine.length ? Math.round((done / mine.length) * 100) : 0 };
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
    // Admins edit anyone's todo from the Everyone table. The form sits above My todos, so scroll to it.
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
      personFilter,
      canTick,
      mineOpenGroups,
      mineDoneGroups,
      mineDone,
      myLeft,
      myDated,
      allOpen,
      allDone,
      myProgress,
      everyoneRows,
      everyoneOpenGroups,
      everyoneDoneGroups,
      groupNames,
      groupFilter,
      groupChips,
      toggleGroup,
      todoNameFilter,
      todoStatusFilter,
      todoUserFilter,
      userChips,
      toggleUser,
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
