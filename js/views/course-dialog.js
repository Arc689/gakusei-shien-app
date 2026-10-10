// 科目の登録・編集ダイアログ（画面の上に重ねて出す小窓）
import { PERIODS, DAY_NAMES, MAX_LENGTH } from "../constants.js";
import { saveCourse, deleteCourse, dataErrorMessage } from "../db.js";
import { state, courseId, findCourse, visibleDays, visiblePeriods } from "../state.js";
import { createField, createTextInput, createTextArea, createButton } from "./form-parts.js";
import { openCourseSearch } from "./course-search-dialog.js";

// ダイアログを開く
//   day, period：タップしたマスの曜日と時限
//   onChange：保存・削除が終わったあとに呼ぶ関数（時間割を描き直すため）
export function openCourseDialog(day, period, onChange) {
  const course = findCourse(day, period); // 登録済みならその科目、空きなら undefined
  const isEdit = course !== undefined;
  const oldId = isEdit ? courseId(day, period) : null;

  // --- ダイアログの中身を作る ---
  const dialog = document.createElement("dialog");
  dialog.className = "course-dialog";

  const form = document.createElement("form");

  const title = document.createElement("h2");
  title.textContent = isEdit ? "科目の編集" : "科目の登録";

  // 入力欄
  const nameInput = createTextInput(course?.name, MAX_LENGTH.name);
  nameInput.required = true;
  const daySelect = createDaySelect(day);
  const periodSelect = createPeriodSelect(period);
  const roomInput = createTextInput(course?.room, MAX_LENGTH.room);
  const teacherInput = createTextInput(course?.teacher, MAX_LENGTH.teacher);
  const memoInput = createTextArea(course?.memo, MAX_LENGTH.memo);

  // 曜日と時限は横に並べる
  const dayPeriodRow = document.createElement("div");
  dayPeriodRow.className = "field-row";
  dayPeriodRow.append(createField("曜日", daySelect), createField("時限", periodSelect));

  // エラーを出す場所
  const error = document.createElement("p");
  error.className = "error-text";
  error.setAttribute("role", "alert");

  // ボタン
  const cancelButton = createButton("キャンセル", "btn btn-outline");
  const saveButton = createButton("保存", "btn btn-primary");
  saveButton.type = "submit";
  const buttons = document.createElement("div");
  buttons.className = "dialog-buttons";
  buttons.append(cancelButton, saveButton);

  // 新しく登録するときだけ「授業を探す」ボタンを出す
  // 押すと、今選んでいる曜日・時限の授業を、大学の時間割データから探せる
  const searchButton = createButton("🔍 授業を探す", "btn btn-outline btn-search");
  let picked = null; // 「授業を探す」で選んだ授業（保存のとき、ほかのコマにも登録するかを聞くため）
  searchButton.addEventListener("click", () => {
    openCourseSearch(Number(daySelect.value), Number(periodSelect.value), ({ course: found, slot }) => {
      picked = found;
      // 選んだ授業の内容を、入力欄に入れる（保存の前に直せる）
      const name = found.class ? `${found.name}（${found.class}）` : found.name;
      nameInput.value = name.slice(0, MAX_LENGTH.name);
      teacherInput.value = found.teachers.join("、").slice(0, MAX_LENGTH.teacher);
      roomInput.value = roomsText(slot.rooms);
      error.textContent = "";
    });
  });

  form.append(
    title,
    ...(isEdit ? [] : [searchButton]),
    createField("科目名（必須）", nameInput),
    dayPeriodRow,
    createField("教室", roomInput),
    createField("先生名", teacherInput),
    createField("メモ", memoInput),
    error,
    buttons,
  );

  // 編集のときだけ削除ボタンを出す
  const deleteButton = createButton("この科目を削除", "btn btn-danger");
  if (isEdit) form.append(deleteButton);

  dialog.append(form);
  document.body.append(dialog);

  // 保存中などに、ボタンを押せなくする／戻す
  function setBusy(busy) {
    for (const b of [cancelButton, saveButton, deleteButton]) b.disabled = busy;
  }

  // --- ボタンを押したときの動き ---

  cancelButton.addEventListener("click", () => dialog.close());

  // 保存（フォームの送信）
  form.addEventListener("submit", async (event) => {
    event.preventDefault(); // ページの再読み込みを止める
    const input = {
      name: nameInput.value.trim(),
      day: Number(daySelect.value),
      period: Number(periodSelect.value),
      room: roomInput.value.trim(),
      teacher: teacherInput.value.trim(),
      memo: memoInput.value.trim(),
      syllabusId: course?.syllabusId ?? "",
    };
    if (input.name === "") {
      error.textContent = "科目名を入力してください。";
      nameInput.focus();
      return;
    }

    // 「授業を探す」で選んだ授業に、ほかのコマ（週2回目や、続けての2コマ目）があれば、
    // まとめて登録するかを聞く
    const otherSlots = otherSlotsOf(picked, input.day, input.period);
    const addOthers = otherSlots.length > 0 && confirm(
      `この授業は ${slotsText(otherSlots)} にもあります。\nまとめて登録しますか？\n`
      + `（「キャンセル」を押すと、${slotsText([input])} だけ登録します）`,
    );

    setBusy(true);
    error.textContent = "";
    try {
      const newId = await saveCourse(state.user.uid, state.settings.currentTerm, oldId, input);
      // アプリの中の科目一覧も更新する（もう一度読み込まなくてよいように）
      if (oldId !== null) delete state.courses[oldId];
      state.courses[newId] = input;
    } catch (e) {
      error.textContent = dataErrorMessage(e);
      setBusy(false);
      return;
    }

    if (addOthers) {
      await saveOtherSlots(input, otherSlots);
    }
    dialog.close();
    onChange();
  });

  // 削除
  deleteButton.addEventListener("click", async () => {
    if (!confirm(`「${course.name}」を削除しますか？`)) return;
    setBusy(true);
    error.textContent = "";
    try {
      await deleteCourse(state.user.uid, state.settings.currentTerm, oldId);
      delete state.courses[oldId];
      dialog.close();
      onChange();
    } catch (e) {
      error.textContent = dataErrorMessage(e);
      setBusy(false);
    }
  });

  // 閉じたら（Esc キーを含む）、ダイアログを消す
  dialog.addEventListener("close", () => dialog.remove());

  // モーダル（後ろの画面を操作できない状態）で開く
  dialog.showModal();
}

// ===== 「授業を探す」で選んだ授業を、ほかのコマにも登録する =====

// 選んだ授業の、今登録するコマ以外のコマを返す
// （今登録するコマが、その授業のコマでないとき＝曜日・時限を変えたときは、何も返さない）
function otherSlotsOf(found, day, period) {
  if (!found) return [];
  const isSame = (s) => s.day === day && s.period === period;
  if (!found.slots.some(isSame)) return [];
  return found.slots.filter((s) => !isSame(s));
}

// 教室の一覧を、教室の欄に入る長さの文字にする
// 入りきらないときは、入るところまで並べて「ほか」を付ける
//   例：「第2講義棟 301室(PC教室)、第2講義棟 302室(PC教室) ほか」
function roomsText(rooms) {
  let text = "";
  for (let i = 0; i < rooms.length; i++) {
    const next = text === "" ? rooms[i] : `${text}、${rooms[i]}`;
    const more = i < rooms.length - 1 ? " ほか" : ""; // まだ残りがあれば「ほか」が付く
    if ((next + more).length > MAX_LENGTH.room) {
      return text === "" ? rooms[i].slice(0, MAX_LENGTH.room) : `${text} ほか`;
    }
    text = next;
  }
  return text;
}

// コマの一覧を文字にする（例：「木曜5限・金曜1限」）
function slotsText(slots) {
  return slots.map((s) => `${DAY_NAMES[s.day]}曜${s.period}限`).join("・");
}

// ほかのコマにも登録する。教室はそのコマのものにする
// すでに科目が入っているコマには登録せず、最後にまとめて知らせる
async function saveOtherSlots(input, slots) {
  const skipped = [];
  for (const s of slots) {
    const course = {
      ...input,
      day: s.day,
      period: s.period,
      room: roomsText(s.rooms),
    };
    try {
      const id = await saveCourse(state.user.uid, state.settings.currentTerm, null, course);
      state.courses[id] = course;
    } catch (e) {
      if (e.code !== "slot-taken") {
        alert(`${slotsText([s])} の登録に失敗しました。${dataErrorMessage(e)}`);
        return;
      }
      skipped.push(s);
    }
  }
  if (skipped.length > 0) {
    alert(`${slotsText(skipped)} には、すでに科目が登録されているので、登録しませんでした。`);
  }
}

// ===== 部品を作る関数 =====

// 曜日の選択欄（表示中の曜日。表示OFFの土日でも、今の曜日なら選べるようにする）
function createDaySelect(selectedDay) {
  const select = document.createElement("select");
  const days = visibleDays();
  if (!days.includes(selectedDay)) days.push(selectedDay);
  for (const day of days) {
    select.append(new Option(`${DAY_NAMES[day]}曜日`, day, false, day === selectedDay));
  }
  return select;
}

// 時限の選択欄（例：「1限（8:45〜10:15）」）
// 表示中の時限。表示OFFの6限・7限でも、今の時限なら選べるようにする
function createPeriodSelect(selectedPeriod) {
  const select = document.createElement("select");
  const periods = PERIODS.filter(
    (p) => visiblePeriods().includes(p) || p.period === selectedPeriod,
  );
  for (const p of periods) {
    const text = `${p.period}限（${p.start}〜${p.end}）`;
    select.append(new Option(text, p.period, false, p.period === selectedPeriod));
  }
  return select;
}
