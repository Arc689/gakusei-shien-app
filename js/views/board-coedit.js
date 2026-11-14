// 掲示板の共同編集（書き込みを、書いた人以外も直せるようにする）
//   ・直せる人：自分だけ／みんな／選んだ人だけ（合言葉で入った人）。決めるのは書いた本人
//   ・合言葉は、書いた本人と管理者にだけ見える。作り直せる。入れるのは20人まで。書いた本人が外せる
//   ・直した記録は最新20件。書いた本人と管理者は、前の版に戻せる
//   ・最後の判断はルール（firestore.rules）がする
import { BOARD_EDIT_MODES, BOARD_MAX_EDITORS, BOARD_CODE_LENGTH } from "../constants.js";
import { state } from "../state.js";
import {
  loadEditCode, renewEditCode, joinAsEditor, isPostEditor, loadEditors, removeEditor, loadHistory, revertPost,
} from "../db.js";
import { createField, createButton, createTextInput } from "./form-parts.js";
import { renderFormatted } from "./board-format.js";
import { canWriteBoard, ensureRulesAgreed, boardErrorMessage, createBoardDialog } from "./board-dialogs.js";

const MODE_LABEL = Object.fromEntries(BOARD_EDIT_MODES.map((m) => [m.id, m.label]));

// 書く・直す小窓の「直せる人」の欄（書いた本人と、新しく書く人だけに出す）
export function createEditModeField(post) {
  const select = document.createElement("select");
  for (const m of BOARD_EDIT_MODES) {
    select.append(new Option(m.label, m.id, false, m.id === (post?.editMode ?? "owner")));
  }
  const help = document.createElement("p");
  help.className = "board-note";
  const update = () => {
    help.textContent = {
      owner: "書いた自分だけが直せます。",
      everyone: "掲示板に書ける人ならだれでも、題名と本文を直せます。直した記録が残り、前の版に戻せます。",
      invited: `合言葉を知っている人だけが、題名と本文を直せます（${BOARD_MAX_EDITORS}人まで）。合言葉は、保存したあと書き込みのページに出ます。`,
    }[select.value];
  };
  select.addEventListener("change", update);
  update();
  const wrap = document.createElement("div");
  wrap.append(createField("直せる人", select), help);
  return { element: wrap, select };
}

// 自分がこの書き込みを直せるか（書いた本人・「みんな」・合言葉で入った人）
export async function canEditPost(post) {
  if (post.authorUid === state.user.uid) return true;
  if (!canWriteBoard()) return false;
  if (post.editMode === "everyone") return true;
  if (post.editMode === "invited") return isPostEditor(post.id, state.user.uid);
  return false;
}

// 最後に直した人が、書いた人と違うときの印（例：「（さくらさんが直しました）」）
export function coEditedText(post) {
  if (post.revision > 0 && post.updatedByUid && post.updatedByUid !== post.authorUid) {
    return `（${post.updatedByName}さんが直しました）`;
  }
  return "";
}

// 書き込みのページの「共同編集」の欄
//   書いた本人・管理者：直せる人、合言葉（見る・作り直す）、直す人の一覧（外す）、直した記録
//   合言葉で入れる人：「合言葉を入れて直す人になる」、入った人：「直す人をやめる」
//   出すものがなければ null
export async function createCoEditPanel(post, rerender) {
  const isAuthor = post.authorUid === state.user.uid;
  const manager = isAuthor || state.isAdmin;
  if (!manager && post.editMode !== "invited") return null;

  const box = document.createElement("section");
  box.className = "board-coedit";
  const title = document.createElement("h3");
  title.textContent = "みんなで直す";
  box.append(title);

  if (manager) {
    const mode = document.createElement("p");
    mode.textContent = `直せる人：${MODE_LABEL[post.editMode] ?? "自分だけ"}`;
    if (post.revision > 0) mode.textContent += `（これまでに${post.revision}回直されています）`;
    box.append(mode);

    if (post.editMode === "invited") {
      // 合言葉
      const code = await loadEditCode(post.id).catch(() => null);
      const codeRow = document.createElement("p");
      codeRow.className = "board-code-row";
      const label = document.createElement("span");
      label.textContent = "合言葉：";
      const value = document.createElement("strong");
      value.className = "board-code";
      value.textContent = code ?? "（まだありません）";
      codeRow.append(label, value);
      const renew = createButton(code ? "合言葉を作り直す" : "合言葉を作る", "btn-small");
      renew.addEventListener("click", async () => {
        if (code && !confirm("合言葉を作り直しますか？前の合言葉では入れなくなります（もう入っている人は、そのままです）。")) return;
        try {
          await renewEditCode(post.id);
          rerender();
        } catch (e) {
          alert(boardErrorMessage(e));
        }
      });
      const codeNote = document.createElement("p");
      codeNote.className = "board-note";
      codeNote.textContent = "合言葉は、直してほしい人にだけ伝えてください（この画面は、書いた本人と管理者にだけ見えます）。";
      box.append(codeRow, renew, codeNote);

      // 直す人の一覧
      const editors = await loadEditors(post.id).catch(() => []);
      const h4 = document.createElement("p");
      h4.className = "board-coedit-sub";
      h4.textContent = `合言葉で入った人（${editors.length} / ${BOARD_MAX_EDITORS}人）`;
      box.append(h4);
      if (editors.length === 0) {
        const none = document.createElement("p");
        none.className = "board-note";
        none.textContent = "まだいません。";
        box.append(none);
      } else {
        const list = document.createElement("ul");
        list.className = "board-editor-list";
        for (const ed of editors) {
          const li = document.createElement("li");
          const name = document.createElement("span");
          name.textContent = ed.name;
          const remove = createButton("外す", "btn-small board-danger");
          remove.addEventListener("click", async () => {
            if (!confirm(`「${ed.name}」さんを、直す人から外しますか？`)) return;
            try {
              await removeEditor(post.id, ed.uid);
              rerender();
            } catch (e) {
              alert(boardErrorMessage(e));
            }
          });
          li.append(name, remove);
          list.append(li);
        }
        box.append(list);
      }
    }

    // 直した記録
    const history = createButton("直した記録を見る", "btn-small");
    history.addEventListener("click", () => openHistoryDialog(post, rerender));
    box.append(history);
    return box;
  }

  // ここから下は、書いた本人でも管理者でもない人（「選んだ人だけ」の書き込み）
  if (!canWriteBoard()) return null;
  if (await isPostEditor(post.id, state.user.uid)) {
    const p = document.createElement("p");
    p.textContent = "あなたは、この書き込みを直せる人です。";
    const leave = createButton("直す人をやめる", "btn-small");
    leave.addEventListener("click", async () => {
      if (!confirm("直す人をやめますか？もう一度入るには、合言葉が必要です。")) return;
      try {
        await removeEditor(post.id, state.user.uid);
        rerender();
      } catch (e) {
        alert(boardErrorMessage(e));
      }
    });
    box.append(p, leave);
  } else {
    const p = document.createElement("p");
    p.className = "board-note";
    p.textContent = "書いた人から合言葉を教えてもらうと、この書き込みを直せるようになります。";
    const join = createButton("合言葉を入れて直す人になる", "btn-small");
    join.addEventListener("click", () => ensureRulesAgreed(() => openJoinDialog(post, rerender)));
    box.append(p, join);
  }
  return box;
}

// 合言葉を入れる小窓
function openJoinDialog(post, onJoined) {
  const { dialog, form, error } = createBoardDialog("合言葉を入れる");
  const input = createTextInput("", BOARD_CODE_LENGTH);
  input.autocomplete = "off";
  input.autocapitalize = "characters";
  input.placeholder = "例：AB3CD7EF";
  const cancel = createButton("キャンセル", "btn btn-outline");
  const ok = createButton("直す人になる", "btn btn-primary");
  ok.type = "submit";
  const buttons = document.createElement("div");
  buttons.className = "dialog-buttons";
  buttons.append(cancel, ok);
  form.append(createField(`合言葉（${BOARD_CODE_LENGTH}文字）`, input), error, buttons);
  cancel.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const code = input.value.trim().toUpperCase();
    if (code.length !== BOARD_CODE_LENGTH) {
      error.textContent = `合言葉は${BOARD_CODE_LENGTH}文字です。`;
      return;
    }
    ok.disabled = true;
    error.textContent = "";
    try {
      await joinAsEditor(post.id, code, { uid: state.user.uid, name: state.settings.nickname });
      dialog.close();
      onJoined();
    } catch (e) {
      // ルールで断られたとき：合言葉がちがう・20人を超える・「選んだ人だけ」でなくなった
      error.textContent = e?.code === "permission-denied"
        ? `入れませんでした。合言葉がちがうか、もう${BOARD_MAX_EDITORS}人入っています。`
        : boardErrorMessage(e);
      ok.disabled = false;
    }
  });
  document.body.append(dialog);
  dialog.showModal();
}

// 直した記録の小窓（新しい順。書いた本人と管理者は、前の版に戻せる）
async function openHistoryDialog(post, onReverted) {
  const { dialog, form, error } = createBoardDialog("直した記録");
  const status = document.createElement("p");
  status.className = "board-note";
  status.textContent = "読み込み中…";
  const list = document.createElement("ol");
  list.className = "board-history";
  const close = createButton("閉じる", "btn btn-outline");
  const buttons = document.createElement("div");
  buttons.className = "dialog-buttons";
  buttons.append(close);
  form.append(status, list, error, buttons);
  close.addEventListener("click", () => dialog.close());
  document.body.append(dialog);
  dialog.showModal();

  const versions = await loadHistory(post);
  status.textContent = versions.length === 0
    ? "記録はまだありません（この機能ができる前に直した分は、記録にありません）。"
    : `最新の${versions.length}件（新しい順）。「中身を見る」で、その版の題名と本文が見られます。`;
  for (const v of versions) {
    const li = document.createElement("li");
    const head = document.createElement("p");
    head.className = "board-history-head";
    const when = v.createdAt ? `${v.createdAt.getMonth() + 1}/${v.createdAt.getDate()} ${String(v.createdAt.getHours()).padStart(2, "0")}:${String(v.createdAt.getMinutes()).padStart(2, "0")}` : "";
    head.textContent = `${v.revision === 0 ? "最初の版" : `${v.revision}回目`}・${v.editorName}・${when}`;
    if (v.revision === post.revision) head.textContent += "（今の版）";
    const show = createButton("中身を見る", "btn-small");
    const content = document.createElement("div");
    content.className = "board-history-body";
    content.hidden = true;
    show.addEventListener("click", () => {
      if (content.childElementCount === 0) {
        const t = document.createElement("p");
        t.className = "board-history-title";
        t.textContent = v.title;
        content.append(t, renderFormatted(v.body, null));
      }
      content.hidden = !content.hidden;
      show.textContent = content.hidden ? "中身を見る" : "中身を閉じる";
    });
    const row = document.createElement("div");
    row.className = "board-actions";
    row.append(show);
    if (v.revision !== post.revision) {
      const revert = createButton("この版に戻す", "btn-small");
      revert.addEventListener("click", async () => {
        if (!confirm("この版に戻しますか？（戻したことも記録に残ります）")) return;
        revert.disabled = true;
        try {
          await revertPost(post, v, { uid: state.user.uid, name: state.settings.nickname });
          dialog.close();
          onReverted();
        } catch (e) {
          error.textContent = boardErrorMessage(e);
          revert.disabled = false;
        }
      });
      row.append(revert);
    }
    li.append(head, row, content);
    list.append(li);
  }
}
