// 締切（課題・試験・手続き・就活など）の登録・編集ダイアログ
import { MAX_LENGTH, ASSIGNMENT_KINDS, DEFAULT_ASSIGNMENT_KIND } from "../constants.js";
import { saveAssignment, deleteAssignment, dataErrorMessage } from "../db.js";
import { state } from "../state.js";
import { createField, createTextInput, createTextArea, createButton } from "./form-parts.js";

// ダイアログを開く
//   id：編集するときはその課題の ID、新しく登録するときは null
//   onChange：保存・削除が終わったあとに呼ぶ関数（画面を描き直すため）
export function openAssignmentDialog(id, onChange) {
  const assignment = id === null ? undefined : state.assignments[id];
  const isEdit = assignment !== undefined;

  // --- ダイアログの中身を作る ---
  const dialog = document.createElement("dialog");
  dialog.className = "course-dialog"; // 見た目は科目のダイアログと同じ

  const form = document.createElement("form");

  const title = document.createElement("h2");
  title.textContent = isEdit ? "締切の編集" : "締切の登録";

  // 入力欄
  // 種類（課題・試験・手続き・就活・その他）。新しく登録するときは「課題」から
  const kindSelect = document.createElement("select");
  const currentKind = assignment?.kind ?? DEFAULT_ASSIGNMENT_KIND;
  for (const kind of ASSIGNMENT_KINDS) {
    kindSelect.append(new Option(kind.label, kind.id, false, kind.id === currentKind));
  }

  const titleInput = createTextInput(assignment?.title, MAX_LENGTH.assignmentTitle);
  titleInput.required = true;
  titleInput.placeholder = "例：レポート第2回、ES 提出";

  const options = courseOptions(assignment);
  const courseSelect = document.createElement("select");
  for (const option of options) {
    courseSelect.append(new Option(option.label, option.ref, false, option.ref === (assignment?.courseRef ?? "")));
  }

  const dateInput = document.createElement("input");
  dateInput.type = "date";
  dateInput.value = assignment?.dueDate ?? "";
  const timeInput = document.createElement("input");
  timeInput.type = "time";
  timeInput.value = assignment?.dueTime ?? "";

  // 締切の日付と時刻は横に並べる
  const dueRow = document.createElement("div");
  dueRow.className = "field-row";
  dueRow.append(createField("締切の日付", dateInput), createField("時刻（なくてもよい）", timeInput));

  const memoInput = createTextArea(assignment?.memo, MAX_LENGTH.memo);
  memoInput.placeholder = "例：2000字以上、Teams で提出";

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
    createField("種類", kindSelect),
    createField("名前（必須）", titleInput),
    createField("科目", courseSelect),
    dueRow,
    createField("メモ", memoInput),
    error,
    buttons,
  );

  // 編集のときだけ削除ボタンを出す
  const deleteButton = createButton("削除", "btn btn-danger");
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
    const selected = options.find((o) => o.ref === courseSelect.value);
    const input = {
      title: titleInput.value.trim(),
      courseName: selected.name,
      courseRef: selected.ref,
      dueDate: dateInput.value,
      dueTime: timeInput.value,
      memo: memoInput.value.trim(),
      done: assignment?.done ?? false,
      kind: kindSelect.value,
    };
    if (input.title === "") {
      error.textContent = "名前を入力してください。";
      titleInput.focus();
      return;
    }
    if (input.dueTime !== "" && input.dueDate === "") {
      error.textContent = "時刻を入れるときは、日付も入れてください。";
      dateInput.focus();
      return;
    }

    setBusy(true);
    error.textContent = "";
    try {
      const savedId = await saveAssignment(state.user.uid, id, input);
      state.assignments[savedId] = input; // アプリの中の一覧も更新する
      dialog.close();
      onChange();
    } catch (e) {
      error.textContent = dataErrorMessage(e);
      setBusy(false);
    }
  });

  // 削除
  deleteButton.addEventListener("click", async () => {
    if (!confirm(`「${assignment.title}」を削除しますか？`)) return;
    setBusy(true);
    error.textContent = "";
    try {
      await deleteAssignment(state.user.uid, id);
      delete state.assignments[id];
      dialog.close();
      onChange();
    } catch (e) {
      error.textContent = dataErrorMessage(e);
      setBusy(false);
    }
  });

  // 閉じたら（Esc キーを含む）、ダイアログを消す
  dialog.addEventListener("close", () => dialog.remove());

  dialog.showModal();
}

// 科目の選択肢を作る
//   「科目なし」＋ 今の学期の登録した科目（同じ科目名は1回だけ）＋ 集中講義
//   編集する課題の科目が一覧にない（前の学期の科目、消した科目）ときは、それも足す
// 返す形：[{ ref: "y1-s2/courses/2-1", name: "論理学", label: "論理学" }, ...]
function courseOptions(assignment) {
  const term = state.settings.currentTerm;
  const options = [{ ref: "", name: "", label: "科目なし" }];
  const names = new Set();

  // 曜日（月→日の順。日曜は最後）と時限の順に並べる
  const order = ([, c]) => ((c.day + 6) % 7) * 10 + c.period;
  const courses = Object.entries(state.courses).sort((a, b) => order(a) - order(b));
  for (const [id, course] of courses) {
    if (names.has(course.name)) continue;
    names.add(course.name);
    options.push({ ref: `${term}/courses/${id}`, name: course.name, label: course.name });
  }
  for (const [id, intensive] of Object.entries(state.intensives)) {
    options.push({ ref: `${term}/intensives/${id}`, name: intensive.name, label: `${intensive.name}（集中講義）` });
  }

  const ref = assignment?.courseRef ?? "";
  if (ref !== "" && !options.some((o) => o.ref === ref)) {
    options.push({ ref, name: assignment.courseName, label: assignment.courseName });
  }
  return options;
}
