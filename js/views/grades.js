// 成績・単位の画面（#grades）。時間割タブの下のボタンから開く
//   取れた単位の合計と目標までの残り、学期ごとの成績の一覧
import { TERMS, OTHER_TERM, GRADE_STATUSES } from "../constants.js";
import { state } from "../state.js";
import { openGradeDialog } from "./grade-dialog.js";

// 成績・単位の画面を container の中に表示する
export function renderGrades(container) {
  container.replaceChildren(); // 前に表示していた中身を消す
  const rerender = () => renderGrades(container);

  const back = document.createElement("a");
  back.className = "campus-back";
  back.href = "#timetable";
  back.textContent = "← 時間割にもどる";

  const entries = Object.entries(state.grades);
  container.append(back, createSummary(entries.map(([, g]) => g)));

  // 見出しと「＋ 追加」ボタン
  const header = document.createElement("div");
  header.className = "section-header";
  const title = document.createElement("h2");
  title.textContent = "学期ごとの成績";
  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "btn-small";
  addButton.textContent = "＋ 追加";
  addButton.addEventListener("click", () => openGradeDialog(null, rerender));
  header.append(title, addButton);
  container.append(header);

  if (entries.length === 0) {
    const none = document.createElement("p");
    none.className = "intensive-none";
    none.textContent = "まだ登録がありません。「＋ 追加」から、授業ごとの単位数と、取れたかどうかを登録できます。";
    container.append(none);
    return;
  }

  // 学期ごと（1年前期 → 4年後期 → その他）に、科目名の順で並べる
  for (const term of [...TERMS, OTHER_TERM]) {
    const items = entries
      .filter(([, g]) => g.termId === term.id)
      .sort(([, a], [, b]) => a.name.localeCompare(b.name, "ja"));
    if (items.length === 0) continue;

    const heading = document.createElement("h3");
    heading.className = "grade-term";
    heading.textContent = `${term.label}・取得 ${earnedCredits(items.map(([, g]) => g))}単位`;

    const list = document.createElement("ul");
    list.className = "intensive-list"; // 見た目は集中講義の一覧と同じ
    for (const [id, grade] of items) {
      list.append(createGradeItem(id, grade, rerender));
    }
    container.append(heading, list);
  }
}

// 「取得」の単位の合計
function earnedCredits(grades) {
  return grades.filter((g) => g.status === "earned").reduce((sum, g) => sum + g.credits, 0);
}

// 上のまとめ：取れた単位・目標までの残り・履修中の単位
function createSummary(grades) {
  const earned = earnedCredits(grades);
  const taking = grades.filter((g) => g.status === "taking").reduce((sum, g) => sum + g.credits, 0);
  const goal = state.settings.goalCredits;

  const box = document.createElement("div");
  box.className = "grade-summary";

  const main = document.createElement("p");
  main.className = "grade-total";
  main.textContent = `取得 ${earned} / ${goal} 単位`;

  // 目標までの進み具合（棒）
  const bar = document.createElement("div");
  bar.className = "grade-bar";
  bar.setAttribute("role", "img");
  bar.setAttribute("aria-label", `目標の${goal}単位のうち${earned}単位`);
  const fill = document.createElement("div");
  fill.style.width = `${goal > 0 ? Math.min(100, (earned / goal) * 100) : 100}%`;
  bar.append(fill);

  const rest = document.createElement("p");
  rest.className = "grade-rest";
  rest.textContent = earned >= goal ? "目標の単位数に届いています" : `目標まで、あと ${goal - earned} 単位`;
  if (taking > 0) rest.textContent += `（履修中の ${taking} 単位がすべて取れると ${earned + taking} 単位）`;

  const note = document.createElement("p");
  note.className = "grade-note";
  note.textContent = "目標の単位数は設定で変えられます。卒業に必要な単位の区分（共通科目・専門科目など）は、学生便覧で確かめてください。";

  box.append(main, bar, rest, note);
  return box;
}

// 成績1つ分の行（押すと編集のダイアログが開く）
function createGradeItem(id, grade, onChange) {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.className = `intensive-item grade-${grade.status}`;

  const name = document.createElement("span");
  name.className = "intensive-name";
  name.textContent = grade.name;
  // 単位数・状態・評価のメモ（例：「2単位・取得・A」）
  const detail = document.createElement("span");
  detail.className = "intensive-detail";
  const status = GRADE_STATUSES.find((s) => s.id === grade.status)?.label ?? "";
  detail.textContent = [`${grade.credits}単位`, status, grade.gradeNote].filter((s) => s !== "").join("・");

  button.append(name, detail);
  button.addEventListener("click", () => openGradeDialog(id, onChange));
  item.append(button);
  return item;
}
