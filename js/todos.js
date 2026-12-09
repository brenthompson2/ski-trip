// Todo helpers: ordering and per-person groups. Open items first, then by due date, then by text.
export function sortTodos(todos) {
  return todos.slice().sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      (a.dueDate || "￿").localeCompare(b.dueDate || "￿") ||
      a.text.localeCompare(b.text)
  );
}

// One group per member, sorted by name: open and done counts, plus the items to show.
// hideDone drops completed items from the list but not from the counts.
export function todosByMember(todos, members, hideDone) {
  return members
    .map((m) => {
      const mine = sortTodos(todos.filter((t) => t.uid === m.id));
      const open = mine.filter((t) => !t.done).length;
      return {
        uid: m.id,
        name: m.displayName,
        open,
        done: mine.length - open,
        items: hideDone ? mine.filter((t) => !t.done) : mine,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
