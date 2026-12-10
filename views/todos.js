// Todos: my todos are editable; everyone's are read-only, in one filterable table.
import { db, tripId } from "../js/store.js";
import { reportSaveError } from "../js/status.js";
import { sortTodos, todoRows, filterRows, sortRows } from "../js/lib/todos.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

const { ref, computed, nextTick } = Vue;

const emptyTodo = () => ({ text: "", dueDate: "" });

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
    const todoUserFilter = ref([]);
    const todoUserOpen = ref(false);
    const todoSort = ref({ key: "dueDate", dir: "asc" });

    const myTodos = computed(() => {
      const mine = sortTodos(todos.value.filter((t) => t.uid === myUid.value));
      return hideDoneTodos.value ? mine.filter((t) => !t.done) : mine;
    });
    const everyoneRows = computed(() =>
      sortRows(
        filterRows(todoRows(todos.value, members.value), {
          name: todoNameFilter.value,
          status: todoStatusFilter.value,
          uids: todoUserFilter.value,
        }).filter((r) => !(hideDoneTodos.value && r.done)),
        todoSort.value.key,
        todoSort.value.dir
      )
    );

    // Progress ring for my todos: counts every todo of mine, so hiding completed ones doesn't change it.
    const myProgress = computed(() => {
      const mine = todos.value.filter((t) => t.uid === myUid.value);
      const done = mine.filter((t) => t.done).length;
      return { done, total: mine.length, pct: mine.length ? Math.round((done / mine.length) * 100) : 0 };
    });

    // Phones: everyone else's todos as a read-only list, grouped by person. (Desktop uses the table.)
    const otherPeople = computed(() =>
      members.value
        .filter((m) => m.id !== myUid.value)
        .map((m) => ({
          id: m.id,
          name: m.displayName,
          items: sortTodos(todos.value.filter((t) => t.uid === m.id)).filter((t) => !(hideDoneTodos.value && t.done)),
        }))
        .filter((g) => g.items.length)
    );
    // Clicking the active column flips its direction; clicking another column sorts by it ascending.
    function sortBy(key) {
      const dir = todoSort.value.key === key && todoSort.value.dir === "asc" ? "desc" : "asc";
      todoSort.value = { key, dir };
    }
    const sortArrow = (key) =>
      todoSort.value.key !== key ? "" : todoSort.value.dir === "asc" ? " ▲" : " ▼";

    // Clicking a name toggles it in the filter. No names selected means everyone.
    function toggleUser(uid) {
      const ids = todoUserFilter.value;
      todoUserFilter.value = ids.includes(uid) ? ids.filter((id) => id !== uid) : [...ids, uid];
    }
    const userFilterLabel = computed(() => {
      const picked = members.value.filter((m) => todoUserFilter.value.includes(m.id)).map((m) => m.displayName);
      if (!picked.length) return "Everyone";
      return picked.length <= 2 ? picked.join(", ") : picked.length + " people";
    });

    const todoFormTitle = computed(() =>
      !editingTodoId.value ? "Add a todo"
        : editingTodoUid.value === myUid.value ? "Edit todo"
        : "Edit " + nameOf(editingTodoUid.value) + "'s todo"
    );
    function editTodo(t) {
      editingTodoId.value = t.id;
      editingTodoUid.value = t.uid;
      todoForm.value = { text: t.text, dueDate: t.dueDate || "" };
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
      const data = { text, dueDate: todoForm.value.dueDate || "" };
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
      myTodos,
      myProgress,
      otherPeople,
      everyoneRows,
      todoNameFilter,
      todoStatusFilter,
      todoUserFilter,
      todoUserOpen,
      toggleUser,
      userFilterLabel,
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
