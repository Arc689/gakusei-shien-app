// 学年暦の画面（#calendar）。ホームの「次の予定」の下の「学年暦をすべて見る」から開く
//   月ごとに、行事・講義を行わない日・振替の日・入試の日を並べる
import { state, currentGrade } from "../state.js";
import { dateKey } from "../due.js";
import { calendarItems, calendarSource, ITEM_KINDS } from "../calendar.js";
import { createCalendarRow } from "./home-calendar.js";

// ほかの学科・学年の行事も出すか、前の月も出すか（ほかのタブに移って戻ってきても、そのままにする）
let showAll = false;
let showPast = false;

export function renderCalendarView(container) {
  container.replaceChildren(); // 前に表示していた中身を消す
  const rerender = () => renderCalendarView(container);

  const back = document.createElement("a");
  back.className = "campus-back";
  back.href = "#home";
  back.textContent = "← ホームにもどる";
  container.append(back);

  const calendar = state.calendar;
  if (!calendar) {
    const none = document.createElement("p");
    none.className = "home-none";
    none.textContent = "今の年度の学年暦のデータは、まだありません。";
    container.append(none);
    return;
  }

  const title = document.createElement("h2");
  title.className = "calendar-heading";
  title.textContent = `${calendar.label}の学年暦`;

  // 出どころ（大学の学年暦へのリンク）
  const source = document.createElement("p");
  source.className = "calendar-source";
  const link = document.createElement("a");
  link.href = calendar.source;
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = calendarSource(calendar);
  source.append(link, "。学部生に関係する予定だけを載せています。正確な情報は、大学の学年暦で確かめてください。");

  // ほかの学科・学年の行事も出すか
  const allLabel = document.createElement("label");
  allLabel.className = "search-grade";
  const allCheck = document.createElement("input");
  allCheck.type = "checkbox";
  allCheck.checked = showAll;
  allCheck.addEventListener("change", () => {
    showAll = allCheck.checked;
    rerender();
  });
  allLabel.append(allCheck, "ほかの学科・学年の行事も表示");

  container.append(title, source, allLabel);

  const today = dateKey(new Date());
  const thisMonth = today.slice(0, 7);
  const items = showAll
    ? calendarItems(calendar)
    : calendarItems(calendar, state.settings.department || null, currentGrade());

  // 前の月（今月より前に終わった予定）
  const past = items.filter((i) => (i.end ?? i.start).slice(0, 7) < thisMonth);
  if (past.length > 0) {
    const pastButton = document.createElement("button");
    pastButton.type = "button";
    pastButton.className = "btn-small calendar-past";
    pastButton.textContent = showPast ? "前の月をかくす" : `前の月も見る（${past.length}件）`;
    pastButton.addEventListener("click", () => {
      showPast = !showPast;
      rerender();
    });
    container.append(pastButton);
  }
  const shown = showPast ? items : items.filter((i) => !past.includes(i));

  // 月ごと（始まりの日の月）に並べる
  let month = "";
  let list = null;
  for (const item of shown) {
    const m = item.start.slice(0, 7);
    if (m !== month) {
      month = m;
      const h3 = document.createElement("h3");
      h3.className = "calendar-month";
      const [y, mm] = m.split("-").map(Number);
      h3.textContent = `${y}年${mm}月`;
      list = document.createElement("ul");
      list.className = "calendar-list";
      container.append(h3, list);
    }
    const row = createCalendarRow(item);
    const badge = document.createElement("span");
    badge.className = "calendar-kind";
    badge.textContent = ITEM_KINDS[item.kind] ?? "";
    row.querySelector(".calendar-title").prepend(badge);
    if ((item.end ?? item.start) < today) row.classList.add("calendar-done"); // 過ぎた予定はうすく
    list.append(row);
  }
}
