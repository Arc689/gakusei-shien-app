// 課題画面（課題の一覧）
import { state } from "../state.js";
import { DUE_GROUPS, dueGroup, compareDue, dueText } from "../due.js";
import { openAssignmentDialog } from "./assignment-dialog.js";

// 課題の一覧を container の中に表示する
export function renderAssignments(container) {
  container.replaceChildren(); // 前に表示していた中身を消す

  // 見出しと「＋ 追加」ボタン
  const header = document.createElement("div");
  header.className = "section-header";
  const title = document.createElement("h2");
  title.textContent = "未完了の課題";
  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "btn-small";
  addButton.textContent = "＋ 追加";
  addButton.addEventListener("click", () => {
    openAssignmentDialog(null, () => renderAssignments(container));
  });
  header.append(title, addButton);
  container.append(header);

  // 未完了の課題を、締切の近い順に並べる
  const entries = Object.entries(state.assignments)
    .filter(([, a]) => !a.done)
    .sort(([, a], [, b]) => compareDue(a, b));

  if (entries.length === 0) {
    const none = document.createElement("p");
    none.className = "placeholder";
    none.textContent = "課題はありません。「＋ 追加」から登録できます。";
    container.append(none);
    return;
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
      list.append(createAssignmentItem(id, assignment, group.key, () => renderAssignments(container)));
    }
    container.append(heading, list);
  }
}

// 課題1つ分の行を作る。タップすると編集のダイアログが開く（ホーム画面でも使う）
//   groupKey：締切のグループ（色を変えるため）
//   onChange：保存・削除したあとに呼ぶ関数（画面を描き直すため）
export function createAssignmentItem(id, assignment, groupKey, onChange) {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.className = `assignment-item due-${groupKey}`;

  const name = document.createElement("span");
  name.className = "assignment-title";
  name.textContent = assignment.title;

  // 科目名と締切（例：「論理学・10/15（木）23:59」）
  const detail = document.createElement("span");
  detail.className = "assignment-detail";
  detail.textContent = [assignment.courseName, dueText(assignment)].filter((s) => s !== "").join("・");

  button.append(name, detail);
  button.addEventListener("click", () => openAssignmentDialog(id, onChange));
  item.append(button);
  return item;
}
