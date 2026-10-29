// 時間割画面
import { DAY_NAMES, TERMS } from "../constants.js";
import { state, visibleDays, visiblePeriods, findCourse } from "../state.js";
import { saveSettings, loadCourses, loadIntensives, dataErrorMessage } from "../db.js";
import { openCourseDialog } from "./course-dialog.js";
import { openIntensiveDialog } from "./intensive-dialog.js";

// 時間割画面を container の中に表示する
export function renderTimetable(container) {
  container.replaceChildren(); // 前に表示していた中身を消す
  container.append(
    createTermPicker(container),
    createTable(container),
    createIntensiveSection(container),
    createGradesLink(),
  );
}

// 成績・単位の画面への入り口
function createGradesLink() {
  const a = document.createElement("a");
  a.className = "btn btn-outline btn-search grades-link";
  a.href = "#grades";
  a.textContent = "📊 成績・単位";
  return a;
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

  // 学期を変えたら、その学期の科目と集中講義を読み込み、「今の学期」として保存する
  // 読み込みが成功してから保存する（読み込みに失敗したのに、学期だけ保存されないように）
  select.addEventListener("change", async () => {
    const before = state.settings;
    const newSettings = { ...before, currentTerm: select.value };
    select.disabled = true; // 読み込みが終わるまで変えられないようにする
    error.textContent = "";
    try {
      const [courses, intensives] = await Promise.all([
        loadCourses(state.user.uid, newSettings.currentTerm),
        loadIntensives(state.user.uid, newSettings.currentTerm),
      ]);
      await saveSettings(state.user.uid, newSettings);
      state.settings = newSettings;
      state.courses = courses;
      state.intensives = intensives;
      renderTimetable(container); // 表を描き直す
    } catch (e) {
      // 失敗したら元の学期に戻す（state.settings は、まだ書きかえていない）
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

// 集中講義の欄（表の下）を作る
function createIntensiveSection(container) {
  const section = document.createElement("section");
  section.className = "intensive-section";

  // 見出しと「＋ 追加」ボタン
  const header = document.createElement("div");
  header.className = "intensive-header";
  const title = document.createElement("h2");
  title.textContent = "集中講義";
  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.className = "btn-small";
  addButton.textContent = "＋ 追加";
  addButton.addEventListener("click", () => {
    openIntensiveDialog(null, () => renderTimetable(container));
  });
  header.append(title, addButton);
  section.append(header);

  // 一覧（科目名の順）
  const entries = Object.entries(state.intensives)
    .sort(([, a], [, b]) => a.name.localeCompare(b.name, "ja"));
  if (entries.length === 0) {
    const none = document.createElement("p");
    none.className = "intensive-none";
    none.textContent = "集中講義はありません";
    section.append(none);
    return section;
  }

  const list = document.createElement("ul");
  list.className = "intensive-list";
  for (const [id, intensive] of entries) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "intensive-item";

    const name = document.createElement("span");
    name.className = "intensive-name";
    name.textContent = intensive.name;
    // 日程と教室を「・」でつなげて出す（空のものは出さない）
    const detail = document.createElement("span");
    detail.className = "intensive-detail";
    detail.textContent = [intensive.schedule, intensive.room].filter((s) => s !== "").join("・");

    button.append(name, detail);
    button.addEventListener("click", () => {
      openIntensiveDialog(id, () => renderTimetable(container));
    });
    item.append(button);
    list.append(item);
  }
  section.append(list);
  return section;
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
