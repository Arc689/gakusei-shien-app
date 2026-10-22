// 締切画面（課題・試験・手続き・就活などの一覧）
import { state } from "../state.js";
import { DUE_GROUPS, dueGroup, compareDue, dueText } from "../due.js";
import { saveAssignment, dataErrorMessage } from "../db.js";
import { openAssignmentDialog } from "./assignment-dialog.js";
import { ASSIGNMENT_KINDS, DEFAULT_ASSIGNMENT_KIND } from "../constants.js";

// 「完了済み」を開いているか（ほかのタブに移って戻ってきても、開いたままにするため）
let doneOpen = false;

// 絞り込みの種類（"all" ＝すべて、または ASSIGNMENT_KINDS の id）。ほかのタブに移っても、そのままにする
let kindFilter = "all";

// 種類（ないものは「課題」）
function kindOf(assignment) {
  return assignment.kind ?? DEFAULT_ASSIGNMENT_KIND;
}

// 締切の一覧を container の中に表示する
export function renderAssignments(container) {
  container.replaceChildren(); // 前に表示していた中身を消す

  // 見出しと「＋ 追加」ボタン
  const header = document.createElement("div");
  header.className = "section-header";
  const title = document.createElement("h2");
  title.textContent = "未完了";
  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "btn-small";
  addButton.textContent = "＋ 追加";
  addButton.addEventListener("click", () => {
    openAssignmentDialog(null, () => renderAssignments(container));
  });
  header.append(title, addButton);
  container.append(header);

  const rerender = () => renderAssignments(container);
  const everything = Object.entries(state.assignments);
  container.append(createFilter(everything, rerender));

  // 絞り込んだもの（未完了・完了済みの両方に効く）
  const all = everything.filter(([, a]) => kindFilter === "all" || kindOf(a) === kindFilter);

  // 未完了の課題を、締切の近い順に並べる
  const entries = all
    .filter(([, a]) => !a.done)
    .sort(([, a], [, b]) => compareDue(a, b));

  if (entries.length === 0) {
    const none = document.createElement("p");
    none.className = "placeholder";
    none.textContent = everything.length === 0
      ? "締切はありません。「＋ 追加」から、課題・試験・手続き・就活などを登録できます。"
      : kindFilter === "all" ? "未完了のものはありません。" : "この種類の未完了のものはありません。";
    container.append(none);
  }

  // グループ（期限切れ・今日・明日…）ごとに表示する
  const now = new Date();
  for (const group of DUE_GROUPS) {
    const items = entries.filter(([, a]) => dueGroup(a, now) === group.key);
    if (items.length === 0) continue;

    const heading = document.createElement("h3");
    heading.className = `due-heading due-${group.key}`;
    heading.textContent = `${group.label}（${items.length}）`;

    const list = document.createElement("ul");
    list.className = "assignment-list";
    for (const [id, assignment] of items) {
      list.append(createAssignmentItem(id, assignment, group.key, rerender));
    }
    container.append(heading, list);
  }

  // 完了済みの課題（たたんでおき、押すと開く）。締切が新しい順
  const done = all
    .filter(([, a]) => a.done)
    .sort(([, a], [, b]) => compareDue(b, a));
  if (done.length > 0) {
    const details = document.createElement("details");
    details.className = "done-section";
    details.open = doneOpen;
    details.addEventListener("toggle", () => {
      doneOpen = details.open;
    });

    const summary = document.createElement("summary");
    summary.textContent = `完了済み（${done.length}）`;

    const list = document.createElement("ul");
    list.className = "assignment-list";
    for (const [id, assignment] of done) {
      list.append(createAssignmentItem(id, assignment, "done", rerender));
    }
    details.append(summary, list);
    container.append(details);
  }
}

// 絞り込みのボタン（すべて・課題・試験・手続き・就活・その他）。それぞれ未完了の件数も出す
function createFilter(entries, onChange) {
  const bar = document.createElement("div");
  bar.className = "kind-filter";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "種類で絞り込み");
  const open = entries.filter(([, a]) => !a.done);
  const choices = [{ id: "all", short: "すべて" }, ...ASSIGNMENT_KINDS];
  for (const kind of choices) {
    const count = kind.id === "all" ? open.length : open.filter(([, a]) => kindOf(a) === kind.id).length;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = count > 0 ? `${kind.short} ${count}` : kind.short;
    button.setAttribute("aria-pressed", String(kindFilter === kind.id));
    button.addEventListener("click", () => {
      kindFilter = kind.id;
      onChange();
    });
    bar.append(button);
  }
  return bar;
}

// 完了／未完了を切り替えて保存する
// 先に画面を変えて、保存に失敗したら元に戻す（すぐに画面が変わるようにするため）
async function toggleDone(id, onChange) {
  const before = state.assignments[id];
  const after = { ...before, done: !before.done };
  state.assignments[id] = after;
  onChange();
  try {
    await saveAssignment(state.user.uid, id, after);
  } catch (e) {
    state.assignments[id] = before;
    onChange();
    alert(dataErrorMessage(e));
  }
}

// 課題1つ分の行を作る（ホーム画面でも使う）
//   左のチェックで完了／未完了を切り替え、それ以外の部分をタップすると編集のダイアログが開く
//   groupKey：締切のグループ（色を変えるため）。完了済みは "done"
//   onChange：保存・削除したあとに呼ぶ関数（画面を描き直すため）
export function createAssignmentItem(id, assignment, groupKey, onChange) {
  const item = document.createElement("li");
  item.className = `assignment-row due-${groupKey}`;

  // 完了のチェック
  const check = document.createElement("input");
  check.type = "checkbox";
  check.className = "assignment-check";
  check.checked = assignment.done;
  check.setAttribute("aria-label", `「${assignment.title}」を${assignment.done ? "未完了に戻す" : "完了にする"}`);
  check.addEventListener("change", () => toggleDone(id, onChange));

  // チェック欄を包む枠。スマホで押しやすいように、押せる範囲を広くする（見た目の大きさは同じ）
  const checkArea = document.createElement("label");
  checkArea.className = "assignment-check-area";
  checkArea.append(check);

  const button = document.createElement("button");
  button.type = "button";
  button.className = `assignment-item due-${groupKey}`;

  const name = document.createElement("span");
  name.className = "assignment-title";
  // 種類の印（例：[就活]）＋ 名前
  const kind = ASSIGNMENT_KINDS.find((k) => k.id === assignment.kind)
    ?? ASSIGNMENT_KINDS.find((k) => k.id === DEFAULT_ASSIGNMENT_KIND);
  const kindBadge = document.createElement("span");
  kindBadge.className = `kind-badge kind-${kind.id}`;
  kindBadge.textContent = kind.short;
  name.append(kindBadge, assignment.title);

  // 科目名と締切（例：「論理学・10/15（木）23:59」）
  const detail = document.createElement("span");
  detail.className = "assignment-detail";
  detail.textContent = [assignment.courseName, dueText(assignment)].filter((s) => s !== "").join("・");

  button.append(name, detail);
  button.addEventListener("click", () => openAssignmentDialog(id, onChange));
  item.append(checkArea, button);
  return item;
}
