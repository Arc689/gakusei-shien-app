// 出席の記録の数え方（ホームと、科目の編集画面で使う）
import { ATTENDANCE_STATUSES } from "./constants.js";

// 記録を種類ごとに数える。返す形：{ present: 3, absent: 1, late: 0, excused: 0 }
export function countAttendance(attendance) {
  const counts = Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s.id, 0]));
  for (const status of Object.values(attendance ?? {})) {
    if (status in counts) counts[status]++;
  }
  return counts;
}

// 欠席の上限まで、あと何回休めるか（上限を入れていなければ null。超えていたらマイナス）
export function remainingAbsences(course) {
  if (course.absenceLimit === null || course.absenceLimit === undefined) return null;
  return course.absenceLimit - countAttendance(course.attendance).absent;
}

// 記録のまとめの文（例：「出席3・欠席1・遅刻1（欠席はあと2回まで）」）。記録がなければ ""
//   warn：上限まであと1回以下なら true（色を変えるため）
export function attendanceSummary(course) {
  const counts = countAttendance(course.attendance);
  const parts = ATTENDANCE_STATUSES.filter((s) => counts[s.id] > 0).map((s) => `${s.label}${counts[s.id]}`);
  const remaining = remainingAbsences(course);
  let text = parts.join("・");
  if (remaining !== null) {
    if (remaining > 0) text += `（欠席はあと${remaining}回まで）`;
    else if (remaining === 0) text += "（欠席が上限に達しています）";
    else text += `（欠席が上限を${-remaining}回こえています）`;
  }
  return { text, warn: remaining !== null && remaining <= 1 };
}
