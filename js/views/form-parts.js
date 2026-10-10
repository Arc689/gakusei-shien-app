// 入力画面（ダイアログ）で使う部品を作る関数
// 科目の登録画面と、集中講義の登録画面で共通して使う
import { MAX_LENGTH } from "../constants.js";

// 「見出し＋入力欄」のまとまりを作る
export function createField(labelText, control) {
  const label = document.createElement("label");
  label.className = "field";
  const text = document.createElement("span");
  text.textContent = labelText;
  label.append(text, control);
  return label;
}

// 1行の文字入力欄
export function createTextInput(value, maxLength) {
  const input = document.createElement("input");
  input.type = "text";
  input.maxLength = maxLength;
  input.value = value ?? "";
  return input;
}

// 複数行の文字入力欄（メモなど）
export function createTextArea(value, maxLength) {
  const textarea = document.createElement("textarea");
  textarea.rows = 3;
  textarea.maxLength = maxLength;
  textarea.value = value ?? "";
  return textarea;
}

// ===== 「授業を探す」で選んだ授業を、入力欄に入れる文字にする =====

// 科目名（クラスがあればかっこで付ける）。例：「イングリッシュ・コミュニケーションII（SII）」
export function courseNameText(course) {
  const name = course.class ? `${course.name}（${course.class}）` : course.name;
  return name.slice(0, MAX_LENGTH.name);
}

// 先生名（複数なら「、」でつなぐ）
export function teachersText(teachers) {
  return teachers.join("、").slice(0, MAX_LENGTH.teacher);
}

// 教室の一覧を、教室の欄に入る長さの文字にする
// 入りきらないときは、入るところまで並べて「ほか」を付ける
//   例：「第2講義棟 301室(PC教室)、第2講義棟 302室(PC教室) ほか」
export function roomsText(rooms) {
  let text = "";
  for (let i = 0; i < rooms.length; i++) {
    const next = text === "" ? rooms[i] : `${text}、${rooms[i]}`;
    const more = i < rooms.length - 1 ? " ほか" : ""; // まだ残りがあれば「ほか」が付く
    if ((next + more).length > MAX_LENGTH.room) {
      return text === "" ? rooms[i].slice(0, MAX_LENGTH.room) : `${text} ほか`;
    }
    text = next;
  }
  return text;
}

// ボタン
export function createButton(text, className) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  return button;
}
