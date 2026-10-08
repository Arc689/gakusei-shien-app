// アプリ全体で使う「決まった値」をまとめるファイル
// 時限の時間などを変えたいときは、このファイルだけを直せばよい

// 時限ごとの時間（開始・終了）
// ※ 時限の数を増やすときは、firestore.rules の「period <= 5」も直す
export const PERIODS = [
  { period: 1, start: "8:45", end: "10:15" },
  { period: 2, start: "10:30", end: "12:00" },
  { period: 3, start: "13:00", end: "14:30" },
  { period: 4, start: "14:45", end: "16:15" },
  { period: 5, start: "16:30", end: "18:00" },
];

// 曜日の名前。番号は JavaScript の Date.getDay() と同じ（0=日曜 〜 6=土曜）
export const DAY_NAMES = ["日", "月", "火", "水", "木", "金", "土"];

// 曜日の番号
export const SUNDAY = 0;
export const SATURDAY = 6;

// いつも表示する曜日（月〜金）
export const WEEKDAYS = [1, 2, 3, 4, 5];

// 科目の各項目の最大文字数
// ※ firestore.rules にも同じ数字を書いている。変えるときは両方直す
export const MAX_LENGTH = {
  name: 50,
  room: 50,
  teacher: 50,
  memo: 500,
};
