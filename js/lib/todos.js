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
      group: t.group || "",
      user: names.get(t.uid),
    }));
}

// Distinct group names in use, sorted A to Z. Ungrouped todos (group "") are not listed.
export function todoGroupNames(todos) {
  return [...new Set(todos.map((t) => t.group).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

// Sections in group order, with ungrouped todos last under "". Groups with no todos are dropped.
export function groupTodos(rows) {
  return [...todoGroupNames(rows), ""]
    .map((group) => ({ group, items: rows.filter((r) => (r.group || "") === group) }))
    .filter((g) => g.items.length);
}

// Keep rows matching all filters:
//  name: text contained in the todo name (case-insensitive)
//  status: "all", "open", or "done"
//  uids: owner uids to keep; an empty list keeps everyone
//  groups: group names to keep; an empty list keeps every group
export function filterRows(rows, { name = "", status = "all", uids = [], groups = [] } = {}) {
  const q = name.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!q || r.text.toLowerCase().includes(q)) &&
      (status === "all" || (status === "open" ? !r.done : r.done)) &&
      (!uids.length || uids.includes(r.uid)) &&
      (!groups.length || groups.includes(r.group))
  );
}

// Sort by a column: "done" (open first when asc), "text", "user", or "dueDate".
// Undated rows always go last, whichever way the due date is sorted.
export function sortRows(rows, key, dir) {
  const sign = dir === "desc" ? -1 : 1;
  const compare = {
    done: (a, b) => Number(a.done) - Number(b.done),
    text: (a, b) => a.text.localeCompare(b.text),
    user: (a, b) => a.user.localeCompare(b.user),
    dueDate: (a, b) => a.dueDate.localeCompare(b.dueDate),
  }[key];
  return rows.slice().sort((a, b) => {
    if (key === "dueDate" && (!a.dueDate || !b.dueDate)) {
      return (a.dueDate ? 0 : 1) - (b.dueDate ? 0 : 1);
    }
    return sign * compare(a, b) || a.text.localeCompare(b.text);
  });
}
