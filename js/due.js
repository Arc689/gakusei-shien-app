// 課題の締切の計算（どのグループに入るか、並べる順番、表示の文字）
// 課題タブとホームの両方で使う
//
// 締切は "2026-10-15"（日付）と "23:59"（時刻）の文字で持つ。どちらも空のことがある
// 時刻がない課題は、その日の終わりまで（23:59:59）として扱う
import { DAY_NAMES } from "./constants.js";

// 締切のグループ（上から順に表示する）
export const DUE_GROUPS = [
  { key: "overdue", label: "期限切れ" },
  { key: "today", label: "今日" },
  { key: "tomorrow", label: "明日" },
  { key: "week", label: "1週間以内" },
  { key: "later", label: "それ以降" },
  { key: "none", label: "締切なし" },
];

// 日付を "YYYY-MM-DD" の文字にする（端末の時刻で）
export function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// n 日後の日付
function addDays(date, n) {
  const result = new Date(date);
  result.setDate(result.getDate() + n);
  return result;
}

// 締切の日時（Date）。締切がなければ null
function deadlineOf(assignment) {
  if (assignment.dueDate === "") return null;
  const [y, m, d] = assignment.dueDate.split("-").map(Number);
  if (assignment.dueTime === "") return new Date(y, m - 1, d, 23, 59, 59); // その日の終わり
  const [hh, mm] = assignment.dueTime.split(":").map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

// 課題がどのグループに入るかを返す（"overdue" など）
//   now：今の日時（ためしに日付を変えて確認するときのために、渡せるようにしている）
export function dueGroup(assignment, now = new Date()) {
  const deadline = deadlineOf(assignment);
  if (deadline === null) return "none";
  if (deadline < now) return "overdue";
  if (assignment.dueDate === dateKey(now)) return "today";
  if (assignment.dueDate === dateKey(addDays(now, 1))) return "tomorrow";
  if (assignment.dueDate <= dateKey(addDays(now, 7))) return "week";
  return "later";
}

// 並べる順番：締切が早い順。締切なしは最後。同じなら課題名の順
export function compareDue(a, b) {
  const keyOf = (x) => (x.dueDate === "" ? "9999" : `${x.dueDate} ${x.dueTime || "24:00"}`);
  return keyOf(a).localeCompare(keyOf(b)) || a.title.localeCompare(b.title, "ja");
}

// 締切の表示（例：「10/15（木）23:59」「10/15（木）」「締切なし」）
export function dueText(assignment) {
  if (assignment.dueDate === "") return "締切なし";
  const [y, m, d] = assignment.dueDate.split("-").map(Number);
  const day = DAY_NAMES[new Date(y, m - 1, d).getDay()];
  const time = assignment.dueTime === "" ? "" : ` ${assignment.dueTime}`;
  return `${m}/${d}（${day}）${time}`;
}
