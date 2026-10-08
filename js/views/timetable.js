// 時間割画面
import { DAY_NAMES, TERMS } from "../constants.js";
import { state, visibleDays, visiblePeriods, findCourse } from "../state.js";
import { saveSettings, loadCourses, dataErrorMessage } from "../db.js";
import { openCourseDialog } from "./course-dialog.js";

// 時間割画面を container の中に表示する
export function renderTimetable(container) {
  container.replaceChildren(); // 前に表示していた中身を消す
  container.append(createTermPicker(container), createTable(container));
}

// 学期の選択欄（「1年 前期 ▼」）を作る
function createTermPicker(container) {
  const wrapper = document.createElement("div");
  wrapper.className = "term-picker";

  const select = document.createElement("select");
  select.setAttribute("aria-label", "学期");
  for (const term of TERMS) {
    select.append(new Option(term.label, term.id, false, term.id === state.settings.currentTerm));
  }

  // 失敗したときのメッセージを出す場所
  const error = document.createElement("p");
  error.className = "error-text";
  error.setAttribute("role", "alert");

  // 学期を変えたら、その学期の科目を読み込み、「今の学期」として保存する
  select.addEventListener("change", async () => {
    const before = state.settings;
    const newSettings = { ...before, currentTerm: select.value };
    select.disabled = true; // 読み込みが終わるまで変えられないようにする
    error.textContent = "";
    try {
      const [courses] = await Promise.all([
        loadCourses(state.user.uid, newSettings.currentTerm),
        saveSettings(state.user.uid, newSettings),
      ]);
      state.settings = newSettings;
      state.courses = courses;
      renderTimetable(container); // 表を描き直す
    } catch (e) {
      // 失敗したら元の学期に戻す
      state.settings = before;
      select.value = before.currentTerm;
      select.disabled = false;
      error.textContent = dataErrorMessage(e);
    }
  });

  wrapper.append(select, error);
  return wrapper;
}

// 時間割の表を作る
function createTable(container) {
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

  // --- 2行目以降：時限ごとの行（1〜5限 ＋ 設定でONにした6限・7限） ---
  const tbody = document.createElement("tbody");
  for (const p of visiblePeriods()) {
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
  return table;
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

  // 保存・削除したら、画面を描き直す
  cell.addEventListener("click", () => {
    openCourseDialog(day, period, () => renderTimetable(container));
  });
  return cell;
}
