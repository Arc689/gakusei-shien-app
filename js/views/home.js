// ホーム画面（今日の授業と出席の記録、持ち物、次の予定、締切が近い課題）
import { DAY_NAMES, PERIODS, TERMS, ASSIGNMENT_KINDS, DEFAULT_ASSIGNMENT_KIND } from "../constants.js";
import { state, coursesOfDay } from "../state.js";
import { dueGroup, compareDue, dueText } from "../due.js";
import { createAssignmentItem } from "./assignments.js";
import { createItemsSection, createCourseItems } from "./home-items.js";
import { createAttendanceButtons } from "./home-attendance.js";
import { dayInfo, calendarSource } from "../calendar.js";
import { createNextEventsSection } from "./home-calendar.js";
import { campusEnabled, loadCampus, matchRoom } from "../campus-data.js";
import { campusHref } from "./campus-parts.js";

// ホームに出す課題のグループ（期限切れ・今日・明日）
const HOME_DUE_GROUPS = ["overdue", "today", "tomorrow"];

// 授業のカードに出す締切の数（それより多いときは「ほか○件」）
const COURSE_DUE_MAX = 3;

// ホーム画面を container の中に表示する
export function renderHome(container) {
  container.replaceChildren(); // 前に表示していた中身を消す

  const today = new Date();
  const day = today.getDay(); // 今日の曜日の番号（0=日曜 〜 6=土曜）

  // あいさつ（例：「さくらさん、こんにちは」）。ニックネームは必須だが、念のため空なら出さない
  const greeting = document.createElement("p");
  greeting.className = "today-greeting";
  greeting.hidden = state.settings.nickname === "";
  greeting.textContent = `${state.settings.nickname}さん、${greetingWord(today)}`;

  // 見出し：今日の日付と曜日（例：10月8日（木））
  const heading = document.createElement("p");
  heading.className = "today-date";
  heading.textContent = `${today.getMonth() + 1}月${today.getDate()}日（${DAY_NAMES[day]}）`;

  // 今の学期（例：2年 後期）
  const term = document.createElement("p");
  term.className = "today-term";
  term.textContent = TERMS.find((t) => t.id === state.settings.currentTerm)?.label ?? "";

  // 日付と学期は1行に並べる（学期は右寄せ）
  const dateRow = document.createElement("div");
  dateRow.className = "today-date-row";
  dateRow.append(heading, term);

  container.append(
    greeting,
    dateRow,
    createCoursesSection(today, () => renderHome(container)),
    createItemsSection(today, () => renderHome(container)),
    ...[createNextEventsSection(today)].filter((s) => s !== null), // 学年暦がないときは出さない
    createAssignmentsSection(today, () => renderHome(container)),
  );
}

// 時間帯に合わせたあいさつ
function greetingWord(now) {
  const hour = now.getHours();
  if (hour >= 4 && hour < 11) return "おはようございます";
  if (hour >= 11 && hour < 18) return "こんにちは";
  return "こんばんは";
}

// --- 今日の授業 ---
//   学年暦があれば、それに合わせる（振替の日は別の曜日の時間割、講義を行わない日・休業中は「講義がありません」）
//   onChange：出席を記録したあとに呼ぶ関数（ホームを描き直すため）
function createCoursesSection(today, onChange) {
  const section = document.createElement("div");
  section.className = "today-courses";
  const info = dayInfo(today);

  // 学年暦からのお知らせ（例：「今日は月曜日の講義の日です（講義日程の変更）」）
  if (info.message) {
    const notice = document.createElement("p");
    notice.className = `today-notice today-notice-${info.type}`;
    notice.textContent = info.message;
    const source = document.createElement("span");
    source.className = "today-notice-source";
    source.textContent = calendarSource();
    notice.append(source);
    section.append(notice);
  }
  if (info.weekday === null) return section; // 講義がない日は、お知らせだけ

  const title = document.createElement("h2");
  title.className = "home-title";
  title.textContent = "今日の授業";
  section.append(title);

  const courses = coursesOfDay(info.weekday);
  if (courses.length === 0) {
    const none = document.createElement("p");
    none.className = "home-none home-card";
    none.textContent = "今日の授業はありません";
    section.append(none);
    return section;
  }

  // 授業の一覧
  const list = document.createElement("ul");
  list.className = "today-list";
  for (const course of courses) {
    list.append(createItem(course, today, onChange));
  }
  section.append(list);
  return section;
}

// --- 締切が近い課題（期限切れ・今日・明日の、未完了の課題） ---
//   onChange：課題を完了にしたり編集したりしたあとに呼ぶ関数（ホームを描き直すため）
function createAssignmentsSection(now, onChange) {
  const section = document.createElement("section");
  section.className = "home-assignments";

  const title = document.createElement("h2");
  title.textContent = "締切が近いもの";
  section.append(title);

  const entries = Object.entries(state.assignments)
    .filter(([, a]) => !a.done && HOME_DUE_GROUPS.includes(dueGroup(a, now)))
    .sort(([, a], [, b]) => compareDue(a, b));

  if (entries.length === 0) {
    const none = document.createElement("p");
    none.className = "home-none home-card";
    none.textContent = "期限切れ・今日・明日が締切のものはありません";
    section.append(none);
  } else {
    const list = document.createElement("ul");
    list.className = "assignment-list";
    for (const [id, assignment] of entries) {
      list.append(createAssignmentItem(id, assignment, dueGroup(assignment, now), onChange));
    }
    section.append(list);
  }

  // 課題タブへのリンク
  const link = document.createElement("a");
  link.className = "home-more";
  link.href = "#assignments";
  link.textContent = "すべての締切を見る ＞";
  section.append(link);
  return section;
}

// 授業1つ分のカードを作る
//   1行目：時限と時間（左）・教室（右）、2行目：科目名、その下：持ち物（チェックつき）・出席の記録のボタン・この授業の締切
function createItem(course, today, onChange) {
  const item = document.createElement("li");
  item.className = "today-item";

  // 1行目：時限と時間、教室
  const top = document.createElement("div");
  top.className = "today-top";
  const time = document.createElement("span");
  time.className = "today-time";
  const periodText = document.createElement("strong");
  periodText.textContent = `${course.period}限`;
  const p = PERIODS.find((x) => x.period === course.period);
  const range = document.createElement("span");
  range.textContent = p ? `${p.start}〜${p.end}` : "";
  time.append(periodText, range);
  const room = document.createElement("span");
  room.className = "today-room";
  room.textContent = course.room || "教室未登録";
  linkRoom(room, course.room);
  top.append(time, room);

  // 2行目：科目名
  const name = document.createElement("p");
  name.className = "today-name";
  name.textContent = course.name;

  item.append(top, name);
  const items = createCourseItems(course, today); // 持ち物がなければ出さない
  if (items) item.append(items);
  item.append(createAttendanceButtons(course, onChange));
  const deadlines = createCourseDeadlines(course, today); // まだ終わっていない締切がなければ出さない
  if (deadlines) item.append(deadlines);
  return item;
}

// 授業のカードの中に出す、その授業の締切（まだ終わっていないもの。締切が早い順に COURSE_DUE_MAX 件まで）
//   締切の画面で、この学期の同じ科目名の科目を選んだもの（週2回の授業なら、どちらのコマのカードにも出す）
//   押すと締切のタブへ。なければ null を返す
function createCourseDeadlines(course, now) {
  const termPrefix = `${state.settings.currentTerm}/`;
  const entries = Object.values(state.assignments)
    .filter((a) => !a.done && a.courseRef?.startsWith(termPrefix) && a.courseName === course.name)
    .sort(compareDue);
  if (entries.length === 0) return null;

  const box = document.createElement("a");
  box.className = "course-due";
  box.href = "#assignments";
  box.setAttribute("aria-label", `「${course.name}」の締切 ${entries.length}件。締切の画面を開く`);
  const list = document.createElement("ul");
  for (const a of entries.slice(0, COURSE_DUE_MAX)) {
    const group = dueGroup(a, now);
    const li = document.createElement("li");
    li.className = `course-due-item due-${group}`;
    // 種類の印は、締切の画面と同じ色の部品（kind-badge）を使う
    const k = ASSIGNMENT_KINDS.find((x) => x.id === (a.kind ?? DEFAULT_ASSIGNMENT_KIND)) ?? ASSIGNMENT_KINDS[0];
    const kind = document.createElement("span");
    kind.className = `kind-badge kind-${k.id}`;
    kind.textContent = k.short;
    const title = document.createElement("span");
    title.className = "course-due-title";
    title.textContent = a.title;
    const when = document.createElement("span");
    when.className = "course-due-when";
    when.textContent = group === "overdue" ? `${dueText(a)}（期限切れ）` : dueText(a);
    li.append(kind, title, when);
    list.append(li);
  }
  box.append(list);
  if (entries.length > COURSE_DUE_MAX) {
    const more = document.createElement("p");
    more.className = "course-due-more";
    more.textContent = `ほか${entries.length - COURSE_DUE_MAX}件`;
    box.append(more);
  }
  return box;
}

// 教室名が「キャンパス」のデータにある教室なら、その教室のページへのリンクにする
// （キャンパスのデータは読み込みに少し時間がかかるので、読み込めたあとで書きかえる）
function linkRoom(element, roomText) {
  if (!roomText || !campusEnabled()) return;
  loadCampus()
    .then((data) => {
      const room = matchRoom(data, roomText);
      if (!room) return;
      const a = document.createElement("a");
      a.href = campusHref.room(room.name);
      a.textContent = `📍 ${roomText}`;
      element.replaceChildren(a);
    })
    .catch(() => {
      // 読み込めなくても、教室名の文字はそのまま出ている
    });
}
