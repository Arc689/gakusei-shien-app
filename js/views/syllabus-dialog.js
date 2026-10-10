// 「シラバスを見る」ダイアログ
// 授業コードから、シラバスの詳細（data/syllabus/*/授業コード.json）を読み込んで表示する
import { DAY_NAMES, SYLLABUS_SITE_URL } from "../constants.js";
import { loadSyllabus } from "../catalog.js";
import { currentSemester } from "../state.js";
import { createButton } from "./form-parts.js";

// 本文の見出し（シラバスの 1〜9 の順）
const SECTIONS = [
  { key: "overview", label: "1．授業の概要" },
  { key: "goals", label: "2．到達目標" },
  { key: "dp", label: "3．ディプロマ・ポリシー（DP）との関連性" },
  { key: "plan", label: "4．授業計画と内容" },
  { key: "textbooks", label: "5．テキスト・参考文献" },
  { key: "preparation", label: "6．準備学習（事前学習 / 事後学習）" },
  { key: "evaluation", label: "7．成績評価の方法" },
  { key: "requirements", label: "8．履修の条件" },
  { key: "notes", label: "9．その他" },
];

// ダイアログを開く
//   code：授業コード（例："jgk0480"）
export function openSyllabusDialog(code) {
  const dialog = document.createElement("dialog");
  dialog.className = "course-dialog syllabus-dialog";

  const title = document.createElement("h2");
  title.textContent = "シラバス";

  // 読み込み中・エラーを出す場所
  const status = document.createElement("p");
  status.className = "search-status";
  status.setAttribute("role", "status");
  status.textContent = "読み込み中…";

  // 中身（読み込んだあとに入る）
  const body = document.createElement("div");

  const closeButton = createButton("閉じる", "btn btn-outline search-close");
  closeButton.addEventListener("click", () => dialog.close());

  dialog.append(title, status, body, createSiteLink(), closeButton);
  document.body.append(dialog);
  dialog.addEventListener("close", () => dialog.remove());
  dialog.showModal();

  loadSyllabus(currentSemester(), code)
    .then((syllabus) => {
      status.remove();
      title.textContent = syllabus.class ? `${syllabus.name}（${syllabus.class}）` : syllabus.name;
      body.append(createInfo(syllabus), createSections(syllabus.detail.sections));
    })
    .catch((error) => {
      status.textContent = `${error.message}。`;
    });
}

// 科目の基本の情報（表の形）
function createInfo(syllabus) {
  const d = syllabus.detail;
  const slots = syllabus.slots.map((s) => `${DAY_NAMES[s.day]}${s.period}`).join("・");
  const rows = [
    ["授業コード", syllabus.code],
    ["科目名（英）", d.nameEn],
    ["担当教員", syllabus.teachers.join("、")],
    ["曜日・時限", slots || "なし"],
    ["開講区分", syllabus.type.join("・")],
    ["単位数", syllabus.credits === null ? "" : `${syllabus.credits}単位`],
    ["受講年次", syllabus.grades.length > 0 ? syllabus.grades.map((g) => `${g}年`).join("・") : "指定なし"],
    ["登録人数", d.capacity],
    ["研究室", d.office],
    ["オフィスアワー", d.officeHours],
  ];

  const list = document.createElement("dl");
  list.className = "syllabus-info";
  for (const [label, value] of rows) {
    if (!value) continue; // 空の項目は出さない
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    list.append(dt, dd);
  }
  return list;
}

// 本文（1〜9）。データに本文が入っていないときは「準備中」と出す
// （本文を入れるかどうかは、tools/build_catalog.py でファイルを作るときに決めている）
function createSections(sections) {
  const wrapper = document.createElement("div");
  wrapper.className = "syllabus-sections";

  if (!sections) {
    const note = document.createElement("p");
    note.className = "home-none";
    note.textContent = "本文は準備中です。下のリンクから、大学のシラバス照会で見てください。";
    wrapper.append(note);
    return wrapper;
  }

  for (const { key, label } of SECTIONS) {
    const text = sections[key];
    if (!text) continue; // 書いていない項目は出さない
    const heading = document.createElement("h3");
    heading.textContent = label;
    const p = document.createElement("p");
    p.textContent = text; // 改行は CSS（white-space: pre-wrap）でそのまま表示する
    wrapper.append(heading, p);
  }
  return wrapper;
}

// 大学のシラバス照会へのリンク（新しいタブで開く）
function createSiteLink() {
  const p = document.createElement("p");
  p.className = "syllabus-site";
  const a = document.createElement("a");
  a.href = SYLLABUS_SITE_URL;
  a.target = "_blank";
  a.rel = "noopener";
  a.textContent = "大学のシラバス照会で見る";
  p.append(a, "（先生のメールアドレスなどは、こちらで確認してください）");
  return p;
}
