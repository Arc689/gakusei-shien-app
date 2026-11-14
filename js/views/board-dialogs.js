// 掲示板の小窓（書く・直す、利用のルールへの同意、通報）
import { BOARD_TYPES, BOARD_LIMITS, BOARD_STUDENT_DOMAIN } from "../constants.js";
import { state } from "../state.js";
import { saveSettings, savePost, saveReply, reportItem, dataErrorMessage } from "../db.js";
import { createField, createTextInput, createTextArea, createButton } from "./form-parts.js";
import { createFormatEditor } from "./board-format.js";
import { createEditModeField } from "./board-coedit.js";

// 利用のルール（書き込む前に読んで同意してもらう）
const RULES = [
  "書き込みは、このアプリを使っている学生みんなが読めます。",
  "名前・学籍番号・電話番号・住所など、個人がわかる情報は書かないでください（自分のものも、ほかの人のものも）。",
  "悪口・からかい・差別、人を傷つける書き込みはしないでください。",
  "先生や授業の評価・口コミは書かないでください。",
  "まちがった情報が広がらないよう、手続きなどは大学の窓口や公式の情報でも確かめてください。",
  "ルールに合わない書き込みは、管理者が隠したり消したりします。困った書き込みは「通報」してください。",
];

// 書き込める人か（大学のメールでログインしている人か、管理者）。最後の判断はルール（firestore.rules）がする
export function canWriteBoard() {
  const email = state.user?.email ?? "";
  return state.isAdmin || email.toLowerCase().endsWith(`@${BOARD_STUDENT_DOMAIN}`);
}

// 書き込めない人に出す説明
export const CANNOT_WRITE_TEXT = `書き込めるのは、大学のメール（@${BOARD_STUDENT_DOMAIN}）でログインした人だけです。読むことはできます。`;

// 小窓の共通の部品（タイトル・エラー・ボタン）。共同編集の小窓でも使う
export { createDialog as createBoardDialog };
function createDialog(titleText) {
  const dialog = document.createElement("dialog");
  dialog.className = "course-dialog board-dialog"; // 掲示板の小窓は、書きやすいように PC では広くする
  const form = document.createElement("form");
  const title = document.createElement("h2");
  title.textContent = titleText;
  const error = document.createElement("p");
  error.className = "error-text";
  error.setAttribute("role", "alert");
  form.append(title);
  dialog.append(form);
  dialog.addEventListener("close", () => dialog.remove());
  return { dialog, form, error };
}

// 利用のルールに同意してもらう。同意したら onAgree() を呼ぶ（すでに同意していれば、すぐ呼ぶ）
export function ensureRulesAgreed(onAgree) {
  if (state.settings.boardRulesAgreed) {
    onAgree();
    return;
  }
  const { dialog, form, error } = createDialog("掲示板の利用のルール");
  const list = document.createElement("ul");
  list.className = "board-rules";
  for (const rule of RULES) {
    const li = document.createElement("li");
    li.textContent = rule;
    list.append(li);
  }
  const cancel = createButton("やめる", "btn btn-outline");
  const agree = createButton("ルールを守って使う", "btn btn-primary");
  agree.type = "submit";
  const buttons = document.createElement("div");
  buttons.className = "dialog-buttons";
  buttons.append(cancel, agree);
  form.append(list, error, buttons);
  cancel.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const before = state.settings;
    state.settings = { ...before, boardRulesAgreed: true };
    agree.disabled = true;
    try {
      await saveSettings(state.user.uid, state.settings);
      dialog.close();
      onAgree();
    } catch (e) {
      state.settings = before;
      error.textContent = dataErrorMessage(e);
      agree.disabled = false;
    }
  });
  document.body.append(dialog);
  dialog.showModal();
}

// 書き込みを書く・直す小窓
//   post：直すときはその書き込み、新しく書くときは null。onSaved(id)：保存したあとに呼ぶ
//   書いた本人以外（共同編集で直す人）は、題名と本文だけ直せる（種類・直せる人の欄は出さない）
export function openPostDialog(post, onSaved) {
  const { dialog, form, error } = createDialog(post ? "書き込みを直す" : "書き込む");
  const isAuthor = !post || post.authorUid === state.user.uid;

  const typeSelect = document.createElement("select");
  for (const t of BOARD_TYPES) {
    typeSelect.append(new Option(t.label, t.id, false, t.id === (post?.type ?? "question")));
  }
  const titleInput = createTextInput(post?.title, BOARD_LIMITS.title);
  titleInput.required = true;
  titleInput.placeholder = "例：追試の申し込みはどこでしますか？";
  const bodyInput = createTextArea(post?.body, BOARD_LIMITS.body);
  bodyInput.rows = 10;
  bodyInput.setAttribute("aria-label", "本文");
  bodyInput.placeholder = "例：\n## 申し込みの手順\n1. 教務課の窓口へ行く\n2. 申込書を書く\n- [ ] 学生証を持っていく";
  // 本文の欄：書式のボタンを入れるので、label で包まない（見出しを押すとボタンが押されてしまうため）
  const bodyField = document.createElement("div");
  bodyField.className = "field";
  const bodyLabel = document.createElement("span");
  bodyLabel.textContent = `本文（${BOARD_LIMITS.body}文字まで）`;
  bodyField.append(bodyLabel, createFormatEditor(bodyInput));

  const note = document.createElement("p");
  note.className = "board-note";
  note.textContent = isAuthor
    ? `ニックネーム「${state.settings.nickname}」で書き込みます。個人がわかる情報は書かないでください。`
    : `「${post.authorName}」さんの書き込みを、ニックネーム「${state.settings.nickname}」で直します。直した記録は、書いた人に見えます。`;
  const editMode = isAuthor ? createEditModeField(post) : null;

  const cancel = createButton("キャンセル", "btn btn-outline");
  const save = createButton(post ? "保存" : "書き込む", "btn btn-primary");
  save.type = "submit";
  const buttons = document.createElement("div");
  buttons.className = "dialog-buttons";
  buttons.append(cancel, save);

  form.append(
    ...(isAuthor ? [createField("種類", typeSelect)] : []),
    createField(`題名（${BOARD_LIMITS.title}文字まで）`, titleInput),
    bodyField,
    ...(editMode ? [editMode.element] : []),
    note, error, buttons,
  );
  cancel.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = { type: typeSelect.value, title: titleInput.value.trim(), body: bodyInput.value.trim() };
    if (!input.title || !input.body) {
      error.textContent = "題名と本文を入れてください。";
      return;
    }
    save.disabled = true;
    error.textContent = "";
    try {
      input.editMode = editMode ? editMode.select.value : post.editMode; // 直せる人（書いた本人だけが変えられる）
      const id = await savePost(post ?? null, input, { uid: state.user.uid, name: state.settings.nickname });
      dialog.close();
      onSaved(id);
    } catch (e) {
      error.textContent = boardErrorMessage(e);
      save.disabled = false;
    }
  });
  document.body.append(dialog);
  dialog.showModal();
}

// 回答・コメントを直す小窓。onSaved()：保存したあとに呼ぶ
//   直すと「（編集済み）」と出る
export function openReplyDialog(reply, onSaved) {
  const { dialog, form, error } = createDialog("回答・コメントを直す");
  const input = createTextArea(reply.body, BOARD_LIMITS.reply);
  input.rows = 6;
  input.setAttribute("aria-label", "回答・コメント");
  const field = document.createElement("div");
  field.className = "field";
  const label = document.createElement("span");
  label.textContent = `回答・コメント（${BOARD_LIMITS.reply}文字まで）`;
  field.append(label, createFormatEditor(input));
  const cancel = createButton("キャンセル", "btn btn-outline");
  const save = createButton("保存", "btn btn-primary");
  save.type = "submit";
  const buttons = document.createElement("div");
  buttons.className = "dialog-buttons";
  buttons.append(cancel, save);
  form.append(field, error, buttons);
  cancel.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const body = input.value.trim();
    if (!body) {
      error.textContent = "回答・コメントを入れてください。";
      return;
    }
    save.disabled = true;
    try {
      await saveReply(reply.id, reply.postId, body, null);
      dialog.close();
      onSaved();
    } catch (e) {
      error.textContent = boardErrorMessage(e);
      save.disabled = false;
    }
  });
  document.body.append(dialog);
  dialog.showModal();
}

// 通報の小窓。onDone()：通報したあとに呼ぶ
//   kind："post" か "reply"、postId：その書き込み（回答なら、回答が書かれた書き込み）の id
export function openReportDialog(kind, targetId, postId, onDone) {
  const { dialog, form, error } = createDialog("通報する");
  const text = document.createElement("p");
  text.className = "board-note";
  text.textContent = "ルールに合わない書き込みを、管理者に知らせます。何人かが通報すると、いったん隠れます。だれが通報したかは、ほかの学生にはわかりません。";
  const reason = createTextArea("", BOARD_LIMITS.reason);
  reason.placeholder = "理由（なくてもよい）";
  const cancel = createButton("キャンセル", "btn btn-outline");
  const send = createButton("通報する", "btn btn-danger");
  send.type = "submit";
  const buttons = document.createElement("div");
  buttons.className = "dialog-buttons";
  buttons.append(cancel, send);
  form.append(text, createField(`理由（${BOARD_LIMITS.reason}文字まで）`, reason), error, buttons);
  cancel.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    send.disabled = true;
    try {
      await reportItem(kind, targetId, postId, state.user.uid, reason.value.trim());
      dialog.close();
      onDone();
    } catch (e) {
      error.textContent = boardErrorMessage(e);
      send.disabled = false;
    }
  });
  document.body.append(dialog);
  dialog.showModal();
}

// 掲示板の読み書きのエラーを、わかりやすい文にする
export function boardErrorMessage(e) {
  if (e?.code === "permission-denied") {
    return canWriteBoard()
      ? "書き込めませんでした。すでに通報している、または権限がありません。"
      : CANNOT_WRITE_TEXT;
  }
  return dataErrorMessage(e);
}
