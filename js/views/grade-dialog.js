// 成績・単位のメモの登録・編集ダイアログ
import { MAX_LENGTH, TERMS, OTHER_TERM, GRADE_STATUSES, MAX_CREDITS } from "../constants.js";
import { saveGrade, deleteGrade, dataErrorMessage } from "../db.js";
import { state } from "../state.js";
import { createField, createTextInput, createButton } from "./form-parts.js";

// ダイアログを開く
//   id：編集するときはその成績の ID、新しく登録するときは null
//   onChange：保存・削除が終わったあとに呼ぶ関数（画面を描き直すため）
export function openGradeDialog(id, onChange) {
  const grade = id === null ? undefined : state.grades[id];
  const isEdit = grade !== undefined;

  // --- ダイアログの中身を作る ---
  const dialog = document.createElement("dialog");
  dialog.className = "course-dialog"; // 見た目は科目のダイアログと同じ

  const form = document.createElement("form");

  const title = document.createElement("h2");
  title.textContent = isEdit ? "成績の編集" : "成績の登録";

  // 入力欄
  const nameInput = createTextInput(grade?.name, MAX_LENGTH.name);
  nameInput.required = true;

  // 学期（1年前期〜4年後期と「その他（認定など）」）。新しく登録するときは今の学期
  const termSelect = document.createElement("select");
  const currentTerm = grade?.termId ?? state.settings.currentTerm;
  for (const term of [...TERMS, OTHER_TERM]) {
    termSelect.append(new Option(term.label, term.id, false, term.id === currentTerm));
  }

  const creditsInput = document.createElement("input");
  creditsInput.type = "number";
  creditsInput.inputMode = "numeric";
  creditsInput.min = "0";
  creditsInput.max = String(MAX_CREDITS);
  creditsInput.step = "1";
  creditsInput.required = true;
  creditsInput.value = grade?.credits ?? 2;

  // 状態（履修中・取得・不可）。新しく登録するときは「履修中」
  const statusSelect = document.createElement("select");
  const currentStatus = grade?.status ?? "taking";
  for (const status of GRADE_STATUSES) {
    statusSelect.append(new Option(status.label, status.id, false, status.id === currentStatus));
  }

  // 単位数と状態は横に並べる
  const row = document.createElement("div");
  row.className = "field-row";
  row.append(createField("単位数", creditsInput), createField("状態", statusSelect));

  const noteInput = createTextInput(grade?.gradeNote, MAX_LENGTH.gradeNote);
  noteInput.placeholder = "例：A、優（なくてもよい）";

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
    createField("学期", termSelect),
    row,
    createField("評価のメモ", noteInput),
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
    const input = {
      termId: termSelect.value,
      name: nameInput.value.trim(),
      credits: Number(creditsInput.value),
      status: statusSelect.value,
      gradeNote: noteInput.value.trim(),
      syllabusId: grade?.syllabusId ?? "",
    };
    if (input.name === "") {
      error.textContent = "科目名を入力してください。";
      nameInput.focus();
      return;
    }
    if (creditsInput.value === "" || !Number.isInteger(input.credits) || input.credits < 0 || input.credits > MAX_CREDITS) {
      error.textContent = `単位数は、0〜${MAX_CREDITS} の数で入れてください。`;
      creditsInput.focus();
      return;
    }

    setBusy(true);
    error.textContent = "";
    try {
      const savedId = await saveGrade(state.user.uid, id, input);
      state.grades[savedId] = input; // アプリの中の一覧も更新する
      dialog.close();
      onChange();
    } catch (e) {
      error.textContent = dataErrorMessage(e);
      setBusy(false);
    }
  });

  // 削除
  deleteButton.addEventListener("click", async () => {
    if (!confirm(`「${grade.name}」の成績を削除しますか？`)) return;
    setBusy(true);
    error.textContent = "";
    try {
      await deleteGrade(state.user.uid, id);
      delete state.grades[id];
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
