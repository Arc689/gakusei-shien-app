// 科目の編集画面の「出席の記録」の欄
//   日付ごとの記録を直す・消す・過去の日付を足す。変えた内容は、科目の「保存」を押したときにまとめて保存する
//   （「キャンセル」なら、変えた内容は捨てる）
import { ATTENDANCE_STATUSES, DAY_NAMES } from "../constants.js";
import { dateKey } from "../due.js";
import { attendanceSummary } from "../attendance.js";
import { createButton } from "./form-parts.js";

// course：編集している科目。limitInput：欠席の上限の入力欄（まとめの文の「あと何回」に使う）
// 返す形：{ element：画面に置く部品, getAttendance()：今の記録 { "YYYY-MM-DD": 種類, ... } }
export function createAttendanceEditor(course, limitInput) {
  const attendance = { ...course.attendance }; // ここで直し、保存のときに返す

  const details = document.createElement("details");
  details.className = "attendance-editor";
  const summary = document.createElement("summary");
  const body = document.createElement("div");
  details.append(summary, body);

  // まとめの文と一覧を描き直す
  const render = () => {
    const limit = limitInput.value === "" ? null : Number(limitInput.value);
    const text = attendanceSummary({ attendance, absenceLimit: Number.isInteger(limit) ? limit : null }).text;
    summary.textContent = `出席の記録：${text || "まだありません"}`;

    body.replaceChildren();
    const dates = Object.keys(attendance).sort().reverse(); // 新しい日付から
    const list = document.createElement("ul");
    list.className = "attendance-list";
    for (const date of dates) {
      list.append(createRow(date));
    }
    body.append(list, createAddRow());
  };

  // 1日分の行：日付・種類の選択・削除
  function createRow(date) {
    const li = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = dateText(date);
    const select = createStatusSelect(attendance[date]);
    select.setAttribute("aria-label", `${dateText(date)}の記録`);
    select.addEventListener("change", () => {
      attendance[date] = select.value;
      render();
    });
    const remove = createButton("消す", "btn-small");
    remove.setAttribute("aria-label", `${dateText(date)}の記録を消す`);
    remove.addEventListener("click", () => {
      delete attendance[date];
      render();
    });
    li.append(label, select, remove);
    return li;
  }

  // 日付を足す行（ホームで記録しわすれた日のため）
  function createAddRow() {
    const row = document.createElement("div");
    row.className = "attendance-add";
    const dateInput = document.createElement("input");
    dateInput.type = "date";
    dateInput.value = dateKey(new Date());
    dateInput.setAttribute("aria-label", "足す日付");
    const select = createStatusSelect("absent");
    select.setAttribute("aria-label", "足す記録の種類");
    const add = createButton("足す", "btn-small");
    add.addEventListener("click", () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateInput.value)) return;
      attendance[dateInput.value] = select.value; // 同じ日付がすでにあれば、上書きする
      render();
    });
    row.append(dateInput, select, add);
    return row;
  }

  // 上限を書きかえたら、まとめの文の「あと何回」も変える
  limitInput.addEventListener("input", render);
  render();

  return { element: details, getAttendance: () => ({ ...attendance }) };
}

// 種類を選ぶ欄
function createStatusSelect(value) {
  const select = document.createElement("select");
  for (const status of ATTENDANCE_STATUSES) {
    const option = document.createElement("option");
    option.value = status.id;
    option.textContent = status.label;
    select.append(option);
  }
  select.value = value;
  return select;
}

// "2026-10-15" →「10/15（木）」
function dateText(key) {
  const [y, m, d] = key.split("-").map(Number);
  return `${m}/${d}（${DAY_NAMES[new Date(y, m - 1, d).getDay()]}）`;
}
