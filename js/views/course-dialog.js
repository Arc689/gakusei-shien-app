// 科目の登録・編集ダイアログ（画面の上に重ねて出す小窓）
import { PERIODS, DAY_NAMES, MAX_LENGTH } from "../constants.js";
import { saveCourse, deleteCourse, dataErrorMessage } from "../db.js";
import { state, courseId, findCourse, visibleDays, visiblePeriods } from "../state.js";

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
  const memoInput = document.createElement("textarea");
  memoInput.rows = 3;
  memoInput.maxLength = MAX_LENGTH.memo;
  memoInput.value = course?.memo ?? "";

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

  form.append(
    title,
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

    setBusy(true);
    error.textContent = "";
    try {
      const newId = await saveCourse(state.user.uid, state.settings.currentTerm, oldId, input);
      // アプリの中の科目一覧も更新する（もう一度読み込まなくてよいように）
      if (oldId !== null) delete state.courses[oldId];
      state.courses[newId] = input;
      dialog.close();
      onChange();
    } catch (e) {
      error.textContent = dataErrorMessage(e);
      setBusy(false);
    }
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

// ===== 部品を作る関数 =====

// 「見出し＋入力欄」のまとまりを作る
function createField(labelText, control) {
  const label = document.createElement("label");
  label.className = "field";
  const text = document.createElement("span");
  text.textContent = labelText;
  label.append(text, control);
  return label;
}

// 1行の文字入力欄
function createTextInput(value, maxLength) {
  const input = document.createElement("input");
  input.type = "text";
  input.maxLength = maxLength;
  input.value = value ?? "";
  return input;
}

// ボタン
function createButton(text, className) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  return button;
}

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
