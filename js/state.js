// アプリ全体で共有する「今の状態」（ログイン中のユーザー、設定など）
// どの画面からでも import して読める
import { WEEKDAYS, SATURDAY, SUNDAY, DEFAULT_TERM, PERIODS, DEFAULT_GOAL_CREDITS } from "./constants.js";

// 設定の初期値（まだ一度も保存していない人はこの値になる）
export const DEFAULT_SETTINGS = {
  showSaturday: false,       // 土曜日を表示するか（全学期で共通）
  showSunday: false,         // 日曜日を表示するか（全学期で共通）
  showPeriod6: false,        // 6限を表示するか（全学期で共通）
  showPeriod7: false,        // 7限を表示するか（全学期で共通）
  currentTerm: DEFAULT_TERM, // 今の学期（例："y2-s2" ＝ 2年後期）
  commonItems: "",           // いつもの持ち物（毎日持っていくもの。1行に1つ。全学期で共通）
  goalCredits: DEFAULT_GOAL_CREDITS, // 目標の単位数（成績・単位の画面で使う）
  // ↓ プロフィール（最初のログインで入れてもらう。入学年度・学部学科・ニックネームは必ず入れる）
  entryYear: null,           // 入学年度（例：2025）。まだ入れていなければ null
  department: "",            // 学科の id（FACULTIES）。まだ入れていなければ ""
  nickname: "",              // ニックネーム（必ず入れる。まだ入れていなければ ""）
  interests: [],             // 関心のあること（INTERESTS の id。いくつでも）
  termPromptAsked: "",       // 「学期を切り替えますか？」を最後に聞いた学期の id（同じ学期で何度も聞かないため）
  boardRulesAgreed: false,   // 掲示板の利用のルールに同意したか（同意しないと書き込めない）
};

export const state = {
  user: null,                       // ログイン中のユーザー（いなければ null）
  settings: { ...DEFAULT_SETTINGS }, // 今の設定
  courses: {},                      // 今の学期の科目。キーは「曜日-時限」（例：月曜3限なら "1-3"）
  intensives: {},                   // 今の学期の集中講義。キーは Firestore が自動で付けた ID
  assignments: {},                  // 課題（学期に関係なく全部）。キーは Firestore が自動で付けた ID
  grades: {},                       // 成績・単位のメモ（全学期）。キーは Firestore が自動で付けた ID
  calendar: null,                   // 今の年度の学年暦（data/calendar-*.json）。ないときは null
  isAdmin: false,                   // 掲示板の管理者か（ログインしたときに確かめる）
};

// プロフィール（入学年度・学部学科・ニックネーム）を入れ終わっているか
export function hasProfile() {
  return state.settings.entryYear !== null && state.settings.department !== "" && state.settings.nickname !== "";
}

// 今の学期の学年（例："y2-s2" → 2）
export function currentGrade() {
  return Number(state.settings.currentTerm.match(/^y(\d)/)[1]);
}

// 今の学期が前期か後期か（例："y2-s2" → "s2"）
export function currentSemester() {
  return state.settings.currentTerm.match(/(s\d)$/)[1];
}

// その曜日の授業を、時限の順に並べて返す（ホームの「今日の授業」と「持ち物」で使う）
// 表示がOFFの曜日（土日）や時限（6限・7限）の授業は、ないものとして扱う
export function coursesOfDay(day) {
  if (!visibleDays().includes(day)) return [];
  const periods = visiblePeriods().map((p) => p.period);
  return Object.values(state.courses)
    .filter((course) => course.day === day && periods.includes(course.period))
    .sort((a, b) => a.period - b.period);
}

// 持ち物の文字（1行に1つ）を、そろえた形にする
//   前後の空白と空の行を消し、同じものは1つにする。例：" 運動靴\n\nタオル\n運動靴" → "運動靴\nタオル"
export function normalizeItems(text) {
  const items = (text ?? "").split("\n").map((s) => s.trim()).filter((s) => s !== "");
  return [...new Set(items)].join("\n");
}

// 持ち物の文字を、1つずつの配列にする（空なら []）
export function itemsList(text) {
  return normalizeItems(text).split("\n").filter((s) => s !== "");
}

// 曜日と時限から、科目の ID（「曜日-時限」）を作る
export function courseId(day, period) {
  return `${day}-${period}`;
}

// その曜日・時限の科目を返す（なければ undefined）
export function findCourse(day, period) {
  return state.courses[courseId(day, period)];
}

// 表示する曜日の番号の一覧（月〜金 ＋ 設定でONにした土・日）
export function visibleDays() {
  const days = [...WEEKDAYS];
  if (state.settings.showSaturday) days.push(SATURDAY);
  if (state.settings.showSunday) days.push(SUNDAY);
  return days;
}

// 表示する時限の一覧（1〜5限 ＋ 設定でONにした6限・7限）
export function visiblePeriods() {
  return PERIODS.filter((p) => !p.settingKey || state.settings[p.settingKey]);
}
