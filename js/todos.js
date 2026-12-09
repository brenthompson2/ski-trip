// Todo helpers. Open items first, then by due date, then by text.
export function sortTodos(todos) {
  return todos.slice().sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      (a.dueDate || "￿").localeCompare(b.dueDate || "￿") ||
      a.text.localeCompare(b.text)
  );
}

// One row per todo for the everyone table, with the owner's display name. Todos from people not in the trip are dropped.
export function todoRows(todos, members) {
  const names = new Map(members.map((m) => [m.id, m.displayName]));
  return todos
    .filter((t) => names.has(t.uid))
    .map((t) => ({
      id: t.id,
      uid: t.uid,
      text: t.text,
      done: t.done,
      dueDate: t.dueDate || "",
      user: names.get(t.uid),
    }));
}

// Keep rows whose name contains the text (case-insensitive) and whose status matches: "all", "open", or "done".
export function filterRows(rows, { name = "", status = "all" }) {
  const q = name.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!q || r.text.toLowerCase().includes(q)) &&
      (status === "all" || (status === "open" ? !r.done : r.done))
  );
}

// Sort by due date, "asc" or "desc". Undated rows always go last.
export function sortByDue(rows, dir) {
  const sign = dir === "desc" ? -1 : 1;
  return rows.slice().sort((a, b) => {
    if (!a.dueDate && !b.dueDate) return 0;
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return sign * a.dueDate.localeCompare(b.dueDate);
  });
}
