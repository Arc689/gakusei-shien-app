// ホームの「今日の授業」の行に付ける、出席の記録のボタン（出席・欠席・遅刻・公欠）
//   押すと今日の分を保存する。同じボタンをもう一度押すと、今日の記録を消す
import { ATTENDANCE_STATUSES } from "../constants.js";
import { state, courseId } from "../state.js";
import { dateKey } from "../due.js";
import { saveAttendance, dataErrorMessage } from "../db.js";
import { attendanceSummary } from "../attendance.js";

// course：今日の授業の1つ。onChange：記録したあとに呼ぶ関数（ホームを描き直すため）
export function createAttendanceButtons(course, onChange) {
  const id = courseId(course.day, course.period);
  const today = dateKey(new Date());
  const current = course.attendance?.[today] ?? null;

  const wrap = document.createElement("div");
  wrap.className = "today-attendance";

  const bar = document.createElement("div");
  bar.className = "attendance-buttons";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", `「${course.name}」の今日の出席`);
  for (const status of ATTENDANCE_STATUSES) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `attendance-${status.id}`;
    button.textContent = status.label;
    button.setAttribute("aria-pressed", String(current === status.id));
    button.addEventListener("click", () => {
      setStatus(id, today, current === status.id ? null : status.id, onChange);
    });
    bar.append(button);
  }
  wrap.append(bar);

  // これまでの記録のまとめ（記録があるときだけ）
  const summary = attendanceSummary(course);
  if (summary.text) {
    const p = document.createElement("p");
    p.className = summary.warn ? "attendance-summary attendance-warn" : "attendance-summary";
    p.textContent = summary.text;
    wrap.append(p);
  }
  return wrap;
}

// 今日の記録を保存する（status が null なら消す）
// 先に画面を変えて、保存に失敗したら元に戻す（すぐに画面が変わるようにするため）
async function setStatus(id, date, status, onChange) {
  const before = state.courses[id];
  const attendance = { ...before.attendance };
  if (status) {
    attendance[date] = status;
  } else {
    delete attendance[date];
  }
  state.courses[id] = { ...before, attendance };
  onChange();
  try {
    await saveAttendance(state.user.uid, state.settings.currentTerm, id, date, status);
  } catch (e) {
    state.courses[id] = before;
    onChange();
    alert(dataErrorMessage(e));
  }
}
