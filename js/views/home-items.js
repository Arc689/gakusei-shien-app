// ホームの「持ち物」の欄と、授業のカードの中の持ち物
//   ・「今日」は、いつもの持ち物だけを出す（授業の持ち物は、上の「今日の授業」のカードの中に出す）
//   ・「明日」は、明日の授業の持ち物と、いつもの持ち物をまとめて出す
//   ・かばんに入れたらチェックする。チェックは、このブラウザの中だけに日付ごとに保存する（localStorage）
//     → 前の夜に「明日」でチェックしておけば、次の朝「今日」で見てもチェックが残っている
//     → 過ぎた日のチェックは、自動で消す
//     → 授業のカードの中のチェックと、この欄のチェックは同じ保存を使う（どちらで付けても同じ）
import { state, coursesOfDay, itemsList } from "../state.js";
import { dateKey } from "../due.js";
import { dayInfo } from "../calendar.js";

// 「今日」と「明日」のどちらを見ているか（ほかのタブに移って戻ってきても、そのままにする）
let showTomorrow = false;

// チェックを保存するときの名前の始まり（ログインした人ごと・日付ごとに分ける）
const STORAGE_PREFIX = "items-check";

// 持ち物の欄を作る
//   now：今の日時、onChange：描き直す関数
export function createItemsSection(now, onChange) {
  const section = document.createElement("section");
  section.className = "home-items";

  // 見出しと「今日／明日」の切り替え
  const header = document.createElement("div");
  header.className = "section-header";
  const title = document.createElement("h2");
  title.textContent = "持ち物";
  const switcher = document.createElement("div");
  switcher.className = "day-switch";
  switcher.setAttribute("role", "group");
  switcher.setAttribute("aria-label", "持ち物の日");
  for (const [label, tomorrow] of [["今日", false], ["明日", true]]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.setAttribute("aria-pressed", String(showTomorrow === tomorrow));
    button.addEventListener("click", () => {
      showTomorrow = tomorrow;
      onChange();
    });
    switcher.append(button);
  }
  header.append(title, switcher);
  section.append(header);

  // 見る日（今日か明日）
  const date = new Date(now);
  if (showTomorrow) date.setDate(date.getDate() + 1);
  const key = dateKey(date);
  removeOldChecks(dateKey(now));

  // 学年暦に合わせた曜日（振替の日は別の曜日、講義がない日は null）
  const weekday = dayInfo(date).weekday;
  const entries = weekday === null ? null : itemsOfDay(weekday, showTomorrow);
  const dayWord = showTomorrow ? "明日" : "今日";
  if (entries === null) {
    section.append(note(`${dayWord}は授業がないので、持ち物はありません`));
    return section;
  }
  if (entries.length === 0) {
    // 「今日」で、授業の持ち物だけあるときは、カードにあることを伝える
    const courseItems = !showTomorrow && itemsOfDay(weekday, true).length > 0;
    section.append(note(courseItems
      ? "授業の持ち物は、上の授業のカードにあります。いつもの持ち物は、設定で登録できます。"
      : "持ち物は登録されていません。時間割で科目をタップすると登録できます。"));
    return section;
  }

  const checked = loadChecks(key);
  const list = document.createElement("ul");
  list.className = "items-list home-card";
  for (const entry of entries) {
    const item = document.createElement("li");
    const label = document.createElement("label");
    label.className = "items-row";

    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = checked.has(entry.name);
    check.addEventListener("change", () => {
      // 保存の中身は、押したときに読み直す（授業のカードで付けたチェックを消さないため）
      const latest = loadChecks(key);
      if (check.checked) latest.add(entry.name);
      else latest.delete(entry.name);
      saveChecks(key, latest);
      label.classList.toggle("items-done", check.checked);
    });

    const text = document.createElement("span");
    text.className = "items-name";
    text.textContent = entry.name;
    const from = document.createElement("span");
    from.className = "items-from";
    from.textContent = entry.from.join("、");

    label.append(check, text, from);
    label.classList.toggle("items-done", check.checked);
    item.append(label);
    list.append(item);
  }
  section.append(list);
  return section;
}

// その曜日の持ち物を返す。授業がない日は null
//   withCourses：授業の持ち物も入れるか（false なら、いつもの持ち物だけ）
//   返す形：[{ name: "運動靴", from: ["体育実技I"] }, ...]（いつもの持ち物が先、そのあと時限の順）
function itemsOfDay(day, withCourses) {
  const courses = coursesOfDay(day);
  if (courses.length === 0) return null;

  const entries = new Map(); // 持ち物の名前 → { name, from }
  const add = (name, from) => {
    if (!entries.has(name)) entries.set(name, { name, from: [] });
    const e = entries.get(name);
    if (!e.from.includes(from)) e.from.push(from);
  };
  for (const name of itemsList(state.settings.commonItems)) add(name, "いつもの持ち物");
  if (!withCourses) return [...entries.values()];
  for (const course of courses) {
    for (const name of itemsList(course.items)) add(name, course.name);
  }
  return [...entries.values()];
}

function note(text) {
  const p = document.createElement("p");
  p.className = "home-none";
  p.textContent = text;
  return p;
}

// 授業のカードの中に出す、その授業の持ち物（今日の分。チェックは上の欄と同じ保存を使う）
//   持ち物がなければ null を返す
export function createCourseItems(course, now) {
  const names = itemsList(course.items);
  if (names.length === 0) return null;
  const key = dateKey(now);
  const box = document.createElement("ul");
  box.className = "course-items";
  box.setAttribute("aria-label", `「${course.name}」の持ち物`);
  for (const name of names) {
    const li = document.createElement("li");
    const label = document.createElement("label");
    label.className = "course-item";
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = loadChecks(key).has(name);
    check.addEventListener("change", () => {
      // 保存の中身は、押したときに読み直す（ほかのカードで付けたチェックを消さないため）
      const checked = loadChecks(key);
      if (check.checked) checked.add(name);
      else checked.delete(name);
      saveChecks(key, checked);
      label.classList.toggle("items-done", check.checked);
    });
    const text = document.createElement("span");
    text.className = "items-name";
    text.textContent = name;
    label.append(check, text);
    label.classList.toggle("items-done", check.checked);
    li.append(label);
    box.append(li);
  }
  return box;
}

// ===== チェックの保存（localStorage） =====
// localStorage は、プライベートブラウズなどで使えないことがあるので、失敗しても止まらないようにする

function storageKey(date) {
  return `${STORAGE_PREFIX}:${state.user.uid}:${date}`;
}

// その日のチェック（持ち物の名前の集まり）を読む
function loadChecks(date) {
  try {
    return new Set(JSON.parse(localStorage.getItem(storageKey(date)) ?? "[]"));
  } catch {
    return new Set();
  }
}

// その日のチェックを保存する
function saveChecks(date, checked) {
  try {
    localStorage.setItem(storageKey(date), JSON.stringify([...checked]));
  } catch {
    // 保存できなくても、画面のチェックはそのまま使える（次に開いたときに消えるだけ）
  }
}

// 今日より前の日のチェックを消す
function removeOldChecks(today) {
  try {
    const prefix = `${STORAGE_PREFIX}:${state.user.uid}:`;
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(prefix) && k.slice(prefix.length) < today) localStorage.removeItem(k);
    }
  } catch {
    // 消せなくても困らない
  }
}
