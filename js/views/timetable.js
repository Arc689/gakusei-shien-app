// 時間割画面
import { PERIODS, DAY_NAMES } from "../constants.js";
import { visibleDays, findCourse } from "../state.js";
import { openCourseDialog } from "./course-dialog.js";

// 時間割の表を container の中に表示する
export function renderTimetable(container) {
  container.replaceChildren(); // 前に表示していた中身を消す

  // 表示する曜日（月〜金 ＋ 設定でONにした土・日）
  const days = visibleDays();

  const table = document.createElement("table");
  table.className = "timetable";

  // --- 1行目：曜日の見出し ---
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  const corner = document.createElement("th");
  corner.className = "period-col"; // 左上の空きマス
  headRow.append(corner);
  for (const day of days) {
    const th = document.createElement("th");
    th.textContent = DAY_NAMES[day];
    headRow.append(th);
  }
  thead.append(headRow);

  // --- 2行目以降：時限ごとの行 ---
  const tbody = document.createElement("tbody");
  for (const p of PERIODS) {
    const row = document.createElement("tr");

    // 左の列：時限と時間
    const periodHead = document.createElement("th");
    periodHead.className = "period-head";
    periodHead.innerHTML = `<strong>${p.period}</strong>`
      + `<span class="period-time">${p.start}</span>`
      + `<span class="period-time">${p.end}</span>`;
    row.append(periodHead);

    // 曜日ごとのマス
    for (const day of days) {
      const td = document.createElement("td");
      td.append(createCell(day, p.period, container));
      row.append(td);
    }
    tbody.append(row);
  }

  table.append(thead, tbody);
  container.append(table);
}

// 時間割の1マスを作る。タップすると登録・編集のダイアログが開く
function createCell(day, period, container) {
  const cell = document.createElement("button");
  cell.type = "button";
  cell.className = "cell";

  const course = findCourse(day, period);
  const where = `${DAY_NAMES[day]}曜${period}限`;
  if (course) {
    // 登録済み：科目名と教室を出す
    cell.classList.add("cell-filled");
    const name = document.createElement("span");
    name.className = "cell-name";
    name.textContent = course.name;
    const room = document.createElement("span");
    room.className = "cell-room";
    room.textContent = course.room;
    cell.append(name, room);
    cell.setAttribute("aria-label", `${where} ${course.name}（編集）`);
  } else {
    cell.setAttribute("aria-label", `${where} 空き（登録）`);
  }

  // 保存・削除したら、表を描き直す
  cell.addEventListener("click", () => {
    openCourseDialog(day, period, () => renderTimetable(container));
  });
  return cell;
}
