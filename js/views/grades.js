// 成績・単位の画面（#grades）。時間割タブの下のボタンから開く
//   取れた単位の合計と目標までの残り、学期ごとの成績の一覧
import { TERMS, OTHER_TERM, GRADE_STATUSES } from "../constants.js";
import { state, currentSemester } from "../state.js";
import { loadCatalog } from "../catalog.js";
import { saveGrade, dataErrorMessage } from "../db.js";
import { openGradeDialog } from "./grade-dialog.js";

// 取り込むとき、授業の一覧で単位数がわからない授業に入れておく単位数（あとで直せる）
const UNKNOWN_CREDITS = 2;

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

  // 見出しと「時間割から取り込む」「＋ 追加」ボタン
  const header = document.createElement("div");
  header.className = "section-header";
  const title = document.createElement("h2");
  title.textContent = "学期ごとの成績";
  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "btn-small";
  addButton.textContent = "＋ 追加";
  addButton.addEventListener("click", () => openGradeDialog(null, rerender));
  const importButton = document.createElement("button");
  importButton.type = "button";
  importButton.className = "btn-small";
  importButton.textContent = "時間割から取り込む";
  importButton.addEventListener("click", () => importFromTimetable(importButton, rerender));
  const headerButtons = document.createElement("div");
  headerButtons.className = "header-buttons";
  headerButtons.append(importButton, addButton);
  header.append(title, headerButtons);
  container.append(header);

  if (entries.length === 0) {
    const none = document.createElement("p");
    none.className = "intensive-none";
    none.textContent = "まだ登録がありません。「時間割から取り込む」で今の学期の授業をまとめて入れるか、「＋ 追加」から1つずつ登録できます。";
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

// 今の学期の時間割（科目と集中講義）から、まだ成績に入っていない授業を「履修中」として取り込む
//   同じ科目名のコマは1つにまとめる（2コマ続きの授業で、単位を二重に数えないため）
//   単位数は授業の一覧（シラバス）から入れる。わからないものは UNKNOWN_CREDITS にしておく
async function importFromTimetable(button, onChange) {
  const termId = state.settings.currentTerm;
  const termLabel = TERMS.find((t) => t.id === termId)?.label ?? "";
  const have = new Set(Object.values(state.grades).filter((g) => g.termId === termId).map((g) => g.name));
  const candidates = new Map(); // 科目名 → 授業コード
  for (const c of [...Object.values(state.courses), ...Object.values(state.intensives)]) {
    if (have.has(c.name) || candidates.has(c.name)) continue;
    candidates.set(c.name, c.syllabusId ?? "");
  }
  if (candidates.size === 0) {
    alert(`${termLabel}の時間割に、まだ取り込んでいない授業はありません。`);
    return;
  }
  if (!confirm(`${termLabel}の時間割から、${candidates.size}件の授業を「履修中」として取り込みますか？\n`
    + `単位数は授業の一覧から入れます。わからないものは${UNKNOWN_CREDITS}単位にするので、あとで直してください。`)) return;

  button.disabled = true;
  let catalog = null;
  try {
    catalog = await loadCatalog(currentSemester());
  } catch {
    // 授業の一覧を読めなければ、すべて UNKNOWN_CREDITS にする
  }
  let unknown = 0;
  try {
    for (const [name, syllabusId] of candidates) {
      const found = syllabusId ? catalog?.courses.find((x) => x.code === syllabusId) : undefined;
      let credits = found?.credits;
      if (!Number.isInteger(credits)) {
        credits = UNKNOWN_CREDITS;
        unknown++;
      }
      const grade = { termId, name, credits, status: "taking", gradeNote: "", syllabusId };
      const id = await saveGrade(state.user.uid, null, grade);
      state.grades[id] = grade;
    }
  } catch (e) {
    alert(dataErrorMessage(e));
  }
  onChange();
  if (unknown > 0) {
    alert(`${unknown}件は単位数がわからなかったので、${UNKNOWN_CREDITS}単位にしました。押して直してください。`);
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
