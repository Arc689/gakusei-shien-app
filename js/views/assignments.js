// 課題画面（今回は枠だけ）

export function renderAssignments(container) {
  const note = document.createElement("p");
  note.className = "placeholder";
  note.textContent = "準備中です";
  container.replaceChildren(note);
}
