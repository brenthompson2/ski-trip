// Todo helpers. A todo has one or more guests (`guestUids`, the people it is for). Each guest ticks their own box
// (`doneUids`). The todo is done when every guest has ticked. Older todos have no guest list or per-guest ticks:
// their author is the only guest, and `done` stands for them.

// The people a todo is for: `guestUids`, or the author for todos saved before guests existed.
export function guestsOfTodo(t) {
  if (Array.isArray(t.guestUids) && t.guestUids.length) return t.guestUids;
  return t.uid ? [t.uid] : [];
}

// Has this guest ticked the todo?
export function doneFor(t, uid) {
  return Array.isArray(t.doneUids) ? t.doneUids.includes(uid) : Boolean(t.done);
}

// Done when every guest has ticked it.
export function isTodoDone(t) {
  const guests = guestsOfTodo(t);
  return guests.length > 0 && guests.every((uid) => doneFor(t, uid));
}

// Open items first, then by due date, then by text.
export function sortTodos(todos) {
  return todos.slice().sort(
    (a, b) =>
      Number(isTodoDone(a)) - Number(isTodoDone(b)) ||
      (a.dueDate || "￿").localeCompare(b.dueDate || "￿") ||
      a.text.localeCompare(b.text)
  );
}

// One row per todo for the cards and the table. `guests` lists each guest who is in the trip, with their name and
// whether they have ticked it. Todos whose guests are all gone from the trip are dropped. A guest who has left the
// trip does not hold the todo open: it is done when everyone still in the trip has ticked it.
export function todoRows(todos, members) {
  const names = new Map(members.map((m) => [m.id, m.displayName]));
  return todos
    .map((t) => {
      const guests = guestsOfTodo(t).filter((uid) => names.has(uid));
      return {
        id: t.id,
        uid: t.uid,
        text: t.text,
        dueDate: t.dueDate || "",
        group: t.group || "",
        guestUids: guests,
        guests: guests.map((uid) => ({ uid, name: names.get(uid), done: doneFor(t, uid) })),
        done: guests.length > 0 && guests.every((uid) => doneFor(t, uid)),
        user: guests.map((uid) => names.get(uid)).join(", "),
      };
    })
    .filter((r) => r.guestUids.length);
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
//  uids: people to keep; a todo stays if any of them is a guest. An empty list keeps everyone
//  groups: group names to keep; an empty list keeps every group
export function filterRows(rows, { name = "", status = "all", uids = [], groups = [] } = {}) {
  const q = name.trim().toLowerCase();
  return rows.filter(
    (r) =>
      (!q || r.text.toLowerCase().includes(q)) &&
      (status === "all" || (status === "open" ? !r.done : r.done)) &&
      (!uids.length || r.guestUids.some((uid) => uids.includes(uid))) &&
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
