// アプリ全体で共有する「今の状態」（ログイン中のユーザー、設定など）
// どの画面からでも import して読める
import { WEEKDAYS, SATURDAY, SUNDAY } from "./constants.js";

// 設定の初期値（まだ一度も保存していない人はこの値になる）
export const DEFAULT_SETTINGS = {
  showSaturday: false, // 土曜日を表示するか
  showSunday: false,   // 日曜日を表示するか
};

export const state = {
  user: null,                       // ログイン中のユーザー（いなければ null）
  settings: { ...DEFAULT_SETTINGS }, // 今の設定
};

// 表示する曜日の番号の一覧（月〜金 ＋ 設定でONにした土・日）
export function visibleDays() {
  const days = [...WEEKDAYS];
  if (state.settings.showSaturday) days.push(SATURDAY);
  if (state.settings.showSunday) days.push(SUNDAY);
  return days;
}
