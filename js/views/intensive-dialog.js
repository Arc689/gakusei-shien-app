// 集中講義の登録・編集ダイアログ
import { MAX_LENGTH } from "../constants.js";
import { saveIntensive, deleteIntensive, dataErrorMessage } from "../db.js";
import { state } from "../state.js";
import {
  createField, createTextInput, createTextArea, createButton,
  courseNameText, teachersText, roomsText,
} from "./form-parts.js";
import { openCourseSearch } from "./course-search-dialog.js";
import { openSyllabusDialog } from "./syllabus-dialog.js";

// ダイアログを開く
//   id：編集するときはその集中講義の ID、新しく登録するときは null
//   onChange：保存・削除が終わったあとに呼ぶ関数（画面を描き直すため）
export function openIntensiveDialog(id, onChange) {
  const intensive = id === null ? undefined : state.intensives[id];
  const isEdit = intensive !== undefined;

  // --- ダイアログの中身を作る ---
  const dialog = document.createElement("dialog");
  dialog.className = "course-dialog"; // 見た目は科目のダイアログと同じ

  const form = document.createElement("form");

  const title = document.createElement("h2");
  title.textContent = isEdit ? "集中講義の編集" : "集中講義の登録";

  // 入力欄
  const nameInput = createTextInput(intensive?.name, MAX_LENGTH.name);
  nameInput.required = true;
  const scheduleInput = createTextInput(intensive?.schedule, MAX_LENGTH.schedule);
  scheduleInput.placeholder = "例：2/10〜2/14";
  const roomInput = createTextInput(intensive?.room, MAX_LENGTH.room);
  const teacherInput = createTextInput(intensive?.teacher, MAX_LENGTH.teacher);
  const memoInput = createTextArea(intensive?.memo, MAX_LENGTH.memo);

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

  // 新しく登録するときだけ「授業を探す」ボタンを出す（大学の時間割データの集中講義から選べる）
  const searchButton = createButton("🔍 授業を探す", "btn btn-outline btn-search");
  let picked = null; // 「授業を探す」で選んだ授業（授業コードを保存するため）
  searchButton.addEventListener("click", () => {
    openCourseSearch({ intensive: true }, ({ course: found, slot }) => {
      picked = found;
      // 選んだ授業の内容を、入力欄に入れる（日程はデータにないので、自分で入れる）
      nameInput.value = courseNameText(found);
      teacherInput.value = teachersText(found.teachers);
      roomInput.value = roomsText(slot.rooms);
      error.textContent = "";
    });
  });

  // 授業コードがある集中講義を編集するときは「シラバスを見る」ボタンを出す
  const syllabusButton = createButton("📄 シラバスを見る", "btn btn-outline btn-search");
  syllabusButton.addEventListener("click", () => openSyllabusDialog(intensive.syllabusId));
  const topButton = isEdit ? (intensive.syllabusId ? [syllabusButton] : []) : [searchButton];

  form.append(
    title,
    ...topButton,
    createField("科目名（必須）", nameInput),
    createField("日程", scheduleInput),
    createField("教室", roomInput),
    createField("先生名", teacherInput),
    createField("メモ", memoInput),
    error,
    buttons,
  );

  // 編集のときだけ削除ボタンを出す
  const deleteButton = createButton("この集中講義を削除", "btn btn-danger");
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
      schedule: scheduleInput.value.trim(),
      room: roomInput.value.trim(),
      teacher: teacherInput.value.trim(),
      memo: memoInput.value.trim(),
      // 授業コード（「シラバスを見る」で使う）。「授業を探す」で選んだときは、その授業のコード
      syllabusId: picked ? picked.code : (intensive?.syllabusId ?? ""),
    };
    if (input.name === "") {
      error.textContent = "科目名を入力してください。";
      nameInput.focus();
      return;
    }

    setBusy(true);
    error.textContent = "";
    try {
      const savedId = await saveIntensive(state.user.uid, state.settings.currentTerm, id, input);
      state.intensives[savedId] = input; // アプリの中の一覧も更新する
      dialog.close();
      onChange();
    } catch (e) {
      error.textContent = dataErrorMessage(e);
      setBusy(false);
    }
  });

  // 削除
  deleteButton.addEventListener("click", async () => {
    if (!confirm(`「${intensive.name}」を削除しますか？`)) return;
    setBusy(true);
    error.textContent = "";
    try {
      await deleteIntensive(state.user.uid, state.settings.currentTerm, id);
      delete state.intensives[id];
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
