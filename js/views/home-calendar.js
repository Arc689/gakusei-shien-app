// ホームの「次の予定」の欄（学年暦から、自分の学科・学年に関係する予定を、30日以内で近い順に3件まで）
import { state, currentGrade } from "../state.js";
import { dateKey } from "../due.js";
import { upcomingItems, itemDateText, itemWhenText } from "../calendar.js";

// 学年暦がないとき（データのない年度）は null を返す（欄を出さない）
export function createNextEventsSection(now) {
  if (!state.calendar) return null;
  const today = dateKey(now);

  const section = document.createElement("section");
  section.className = "home-calendar";
  const title = document.createElement("h2");
  title.textContent = "次の予定";
  section.append(title);

  const items = upcomingItems(today, state.settings.department || null, currentGrade());
  if (items.length === 0) {
    const none = document.createElement("p");
    none.className = "home-none home-card";
    none.textContent = "30日以内の予定はありません";
    section.append(none);
  } else {
    const list = document.createElement("ul");
    list.className = "calendar-list home-card";
    for (const item of items) {
      list.append(createCalendarRow(item, itemWhenText(item, today)));
    }
    section.append(list);
  }

  const link = document.createElement("a");
  link.className = "home-more";
  link.href = "#calendar";
  link.textContent = "学年暦をすべて見る ＞";
  section.append(link);
  return section;
}

// 予定の1行（日付・名前・右に近さ）。学年暦の画面でも使う
//   when：右に出す文字（例：「5日後」）。なければ出さない
export function createCalendarRow(item, when = "") {
  const li = document.createElement("li");
  li.className = `calendar-row calendar-${item.kind}`;
  const date = document.createElement("span");
  date.className = "calendar-date";
  date.textContent = itemDateText(item);
  const name = document.createElement("span");
  name.className = "calendar-title";
  name.textContent = item.title;
  li.append(date, name);
  if (when) {
    const w = document.createElement("span");
    w.className = "calendar-when";
    w.textContent = when;
    li.append(w);
  }
  return li;
}
