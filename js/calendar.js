// 学年暦（data/calendar-{年度}.json）の読み込みと、「その日に講義があるか・何曜日の講義か」の判断
// データの型は docs/calendar-format.md
import { CALENDAR_FILES, DAY_NAMES } from "./constants.js";
import { state } from "./state.js";
import { dateKey } from "./due.js";
import { academicYear } from "./profile.js";

// 年度の学年暦を読み込んで返す。その年度のファイルがない・読めないときは null（学年暦なしで動く）
export async function loadCalendar(year) {
  const file = CALENDAR_FILES[year];
  if (!file) return null;
  try {
    const response = await fetch(file);
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

// ログインしたときに、今日の年度の学年暦を読み込んで state.calendar に入れる
export async function prepareCalendar(now = new Date()) {
  state.calendar = await loadCalendar(academicYear(now));
}

// 日付の文字（"YYYY-MM-DD"）が、start〜end（end がなければ start の1日だけ）に入っているか
function within(key, start, end) {
  return start <= key && key <= (end ?? start);
}

// 「8/10」のような短い日付
function shortDate(key) {
  const [, m, d] = key.split("-").map(Number);
  return `${m}/${d}`;
}

// その日について、学年暦からわかることを返す
//   type：
//     "unknown" … 学年暦のデータがない（曜日だけで判断する）
//     "lecture" … 講義のある日。weekday の曜日の時間割を使う
//     "exam"    … 学期末試験期間。weekday の曜日の時間割を使う（試験も曜日・時限に沿って行うため）
//     "noClass" … 講義を行わない日（祝日・大学祭準備など）
//     "break"   … 長い休み（夏季・冬季・春季休業）や、講義期間の外
//   weekday：時間割に使う曜日（0=日〜6=土）。講義がない日は null
//   message：ホームに出す一言（なければ ""）
export function dayInfo(date, calendar = state.calendar) {
  const key = dateKey(date);
  const real = date.getDay();
  const unknown = { type: "unknown", weekday: real, message: "" };
  if (!calendar) return unknown;
  const terms = Object.values(calendar.terms);
  if (!terms.some((t) => within(key, t.start, t.end))) return unknown; // この学年暦の年度の外

  const noClass = calendar.noClassDays.find((d) => d.date === key);
  if (noClass) return { type: "noClass", weekday: null, message: `今日は講義がありません（${noClass.reason}）` };

  // 講義日程の変更（別の曜日の講義をする日・祝日だけど講義をする日）
  const swap = calendar.swapDays.find((d) => d.date === key);
  const weekday = swap ? swap.weekday : real;
  let message = "";
  if (swap && swap.weekday !== real) {
    message = `今日は${DAY_NAMES[swap.weekday]}曜日の講義の日です（講義日程の変更）`;
  } else if (swap && swap.reason) {
    message = `${swap.reason}ですが、${DAY_NAMES[swap.weekday]}曜日の講義があります`;
  }

  const exam = calendar.events.find((e) => e.kind === "exam" && e.end && within(key, e.start, e.end));
  if (exam) {
    return {
      type: "exam",
      weekday,
      message: `${exam.title}です（${shortDate(exam.end)}まで）。試験の時間・教室は、各授業の案内で確かめてください`,
    };
  }

  if (terms.some((t) => t.lectures.some((l) => within(key, l.start, l.end)))) {
    return { type: "lecture", weekday, message };
  }

  // 講義期間の外：長い休みならその名前を、なければ次の講義の始まりを出す
  const rest =calendar.events.find((e) => e.kind === "break" && e.end && within(key, e.start, e.end));
  if (rest) return { type: "break", weekday: null, message: `${rest.title}中です（${shortDate(rest.end)}まで）` };
  // 長い休みではない土日は、ふつうの週末として扱う（土日の授業を登録していれば、それを出す）
  if (real === 0 || real === 6) return { type: "lecture", weekday: real, message: "" };
  const next =terms.flatMap((t) => t.lectures).map((l) => l.start).filter((s) => s > key).sort()[0];
  return {
    type: "break",
    weekday: null,
    message: next ? `講義はまだありません（${shortDate(next)}から）` : "講義はありません",
  };
}

// ===== 予定の一覧（ホームの「次の予定」と、学年暦の画面で使う） =====

// 予定の種類の短い名前（一覧の印に使う）
export const ITEM_KINDS = {
  class: "授業",
  procedure: "手続き",
  exam: "試験",
  break: "休み",
  event: "行事",
  entrance: "入試",
  noClass: "講義なし",
  swap: "振替",
};

// 学年暦の予定を、1つの一覧にして返す（始まりの日の順）
//   行事（events）に、講義を行わない日（noClassDays）と、講義日程の変更（swapDays）も足す
//   department・grade：その学科・学年に関係するものだけにする（null ならすべて）
//   返す形：[{ start, end（なければ undefined）, title, kind }, ...]
export function calendarItems(calendar, department = null, grade = null) {
  if (!calendar) return [];
  const forMe = (e) => (department === null || !e.departments || e.departments.includes(department))
    && (grade === null || !e.grades || e.grades.includes(grade));
  const items = calendar.events.filter(forMe).map((e) => ({
    start: e.start,
    end: e.end,
    title: e.kind === "entrance" ? `${e.title}（入試の日：キャンパスで入試があります）` : e.title,
    kind: e.kind,
  }));
  // 講義を行わない日。大学祭準備のように、休みの行事としてすでに入っている日は足さない
  const breaks = calendar.events.filter((e) => e.kind === "break");
  for (const d of calendar.noClassDays) {
    if (breaks.some((e) => within(d.date, e.start, e.end))) continue;
    items.push({ start: d.date, title: `${d.reason}（講義なし）`, kind: "noClass" });
  }
  // 講義日程の変更（祝日だけど講義をする日も）
  for (const d of calendar.swapDays) {
    const real = new Date(`${d.date}T00:00`).getDay();
    const title = d.weekday !== real
      ? `${DAY_NAMES[d.weekday]}曜日の講義の日（講義日程の変更）`
      : `${d.reason}（${DAY_NAMES[d.weekday]}曜日の講義あり）`;
    items.push({ start: d.date, title, kind: "swap" });
  }
  return items.sort((a, b) => a.start.localeCompare(b.start) || (a.end ?? a.start).localeCompare(b.end ?? b.start));
}

// 「10/5（月）」「10/5（月）〜10/9（金）」のような日付の文字
export function itemDateText(item) {
  const one = (key) => `${shortDate(key)}（${DAY_NAMES[new Date(`${key}T00:00`).getDay()]}）`;
  return item.end ? `${one(item.start)}〜${one(item.end)}` : one(item.start);
}

// 2つの日付の文字の、日数の差（b − a）
function daysBetween(a, b) {
  return Math.round((new Date(`${b}T00:00`) - new Date(`${a}T00:00`)) / 86400000);
}

// 今日から見た、その予定の近さ（例：「今日」「明日」「5日後」「あと3日」「今日まで」）
export function itemWhenText(item, today) {
  if (item.start <= today) {
    if (!item.end) return "今日"; // 1日だけの予定
    // 続いている期間
    const left = daysBetween(today, item.end);
    return left === 0 ? "今日まで" : `あと${left + 1}日`;
  }
  const n = daysBetween(today, item.start);
  return n === 1 ? "明日" : `${n}日後`;
}

// これからの予定（今日から days 日以内に始まるものと、今続いているもの）を、近い順に limit 件まで
//   入試の日は出さない（学部生には一覧の画面だけで知らせる）
export function upcomingItems(today, department, grade, { days = 30, limit = 3 } = {}) {
  const last = dateKey(new Date(new Date(`${today}T00:00`).getTime() + days * 86400000));
  return calendarItems(state.calendar, department, grade)
    .filter((i) => i.kind !== "entrance" && (i.end ?? i.start) >= today && i.start <= last)
    .slice(0, limit);
}

// 学年暦の出どころ（例：「大学の学年暦（10/29版）より」）。学年暦がなければ ""
export function calendarSource(calendar = state.calendar) {
  if (!calendar) return "";
  return `大学の学年暦（${shortDate(calendar.sourceUpdatedAt)}版）より`;
}
