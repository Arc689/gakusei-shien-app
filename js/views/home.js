// ホーム画面（今日の授業の一覧）
import { DAY_NAMES, PERIODS, TERMS } from "../constants.js";
import { state, visibleDays, visiblePeriods } from "../state.js";

// ホーム画面を container の中に表示する
export function renderHome(container) {
  container.replaceChildren(); // 前に表示していた中身を消す

  const today = new Date();
  const day = today.getDay(); // 今日の曜日の番号（0=日曜 〜 6=土曜）

  // 見出し：今日の日付と曜日（例：10月8日（木））
  const heading = document.createElement("p");
  heading.className = "today-date";
  heading.textContent = `${today.getMonth() + 1}月${today.getDate()}日（${DAY_NAMES[day]}）`;

  // 今の学期（例：2年 後期）
  const term = document.createElement("p");
  term.className = "today-term";
  term.textContent = TERMS.find((t) => t.id === state.settings.currentTerm)?.label ?? "";

  container.append(heading, term);

  const courses = todayCourses(day);
  if (courses.length === 0) {
    const none = document.createElement("p");
    none.className = "placeholder";
    none.textContent = "今日の授業はありません";
    container.append(none);
    return;
  }

  // 授業の一覧
  const list = document.createElement("ul");
  list.className = "today-list";
  for (const course of courses) {
    list.append(createItem(course));
  }
  container.append(list);
}

// 今日の授業を、時限の順に並べて返す
// 表示がOFFの曜日（土日）や時限（6限・7限）の授業は、ないものとして扱う
function todayCourses(day) {
  if (!visibleDays().includes(day)) return [];
  const periods = visiblePeriods().map((p) => p.period);
  return Object.values(state.courses)
    .filter((course) => course.day === day && periods.includes(course.period))
    .sort((a, b) => a.period - b.period);
}

// 授業1つ分の行を作る（時限と時間、科目名、教室）
function createItem(course) {
  const item = document.createElement("li");
  item.className = "today-item";

  // 左側：時限と時間
  const time = document.createElement("div");
  time.className = "today-time";
  const periodText = document.createElement("strong");
  periodText.textContent = `${course.period}限`;
  const p = PERIODS.find((x) => x.period === course.period);
  const range = document.createElement("span");
  range.textContent = p ? `${p.start}〜${p.end}` : "";
  time.append(periodText, range);

  // 右側：科目名と教室
  const info = document.createElement("div");
  info.className = "today-info";
  const name = document.createElement("p");
  name.className = "today-name";
  name.textContent = course.name;
  const room = document.createElement("p");
  room.className = "today-room";
  room.textContent = course.room || "教室未登録";
  info.append(name, room);

  item.append(time, info);
  return item;
}
