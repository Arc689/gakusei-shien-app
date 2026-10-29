// プロフィール（入学年度・学部学科など）から決まることの計算
import { TERMS, FACULTIES, TERM_START_MONTH, ENTRY_YEAR_RANGE } from "./constants.js";

// その日の「年度」（4月から翌年3月まで。例：2027年2月 → 2026年度）
export function academicYear(now = new Date()) {
  return now.getMonth() + 1 >= TERM_START_MONTH.s1 ? now.getFullYear() : now.getFullYear() - 1;
}

// その日が前期か後期か（"s1" / "s2"）。後期は9月から翌年3月まで
export function semesterOf(now = new Date()) {
  const month = now.getMonth() + 1;
  return month >= TERM_START_MONTH.s1 && month < TERM_START_MONTH.s2 ? "s1" : "s2";
}

// 入学年度と今日の日付から決まる学期の ID（例："y2-s2"）
// 1〜4年の範囲を外れるとき（5年目以降など）は null（自動では決めない）
export function expectedTerm(entryYear, now = new Date()) {
  if (entryYear === null) return null;
  const id = `y${academicYear(now) - entryYear + 1}-${semesterOf(now)}`;
  return TERMS.some((t) => t.id === id) ? id : null;
}

// 入学年度として選べる年（新しい順）
export function entryYearChoices(now = new Date()) {
  const latest = academicYear(now);
  return Array.from({ length: ENTRY_YEAR_RANGE }, (_, i) => latest - i);
}

// 学科の id から「学部 学科」の名前（例：「人間健康学部 看護学科」）。見つからなければ ""
export function departmentName(id) {
  for (const faculty of FACULTIES) {
    const department = faculty.departments.find((d) => d.id === id);
    if (department) return `${faculty.name} ${department.name}`;
  }
  return "";
}
