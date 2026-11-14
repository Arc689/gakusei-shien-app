// 掲示板（#board）：質問・先輩のコツ・チュートリアル・お知らせを、学生どうしで書き込む
//   #board             … 一覧（種類で絞り込み）
//   #board/post/<id>   … 書き込みの詳しいページ（回答・通報・直す・消す）
//   #board/reports     … 管理者だけ：通報の一覧
import { BOARD_TYPES, BOARD_LIMITS, BOARD_HIDE_REPORTS } from "../constants.js";
import { state } from "../state.js";
import {
  loadPosts, loadPost, deletePost, loadReplies, saveReply, deleteReply, hasReported, setHidden, loadReports,
  setLike, hasLiked, setSolved,
} from "../db.js";
import { createButton, createTextArea } from "./form-parts.js";
import { renderFormatted, createFormatEditor } from "./board-format.js";
import {
  canWriteBoard, CANNOT_WRITE_TEXT, ensureRulesAgreed, openPostDialog, openReplyDialog, openReportDialog, boardErrorMessage,
} from "./board-dialogs.js";
import { normalizeText } from "../campus-data.js";
import { canEditPost, coEditedText, createCoEditPanel } from "./board-coedit.js";

// 一覧の絞り込み・探す言葉・並べ方（ほかのタブに移っても、そのままにする）
let typeFilter = "all";   // 種類（"all" ＝すべて）
let keyword = "";         // 探す言葉（題名と本文から）
let sortBy = "new";       // "new"：新しい順、"like"：役に立った順
let onlyMine = false;     // 自分の書き込みだけ

const TYPE_LABEL = Object.fromEntries(BOARD_TYPES.map((t) => [t.id, t.label]));

export function renderBoard(container, params = []) {
  container.replaceChildren(note("読み込み中…"));
  const [page, id] = params;
  const run = page === "post" && id ? renderDetail(container, id)
    : page === "reports" && state.isAdmin ? renderReports(container)
      : renderList(container);
  run.catch((e) => {
    console.error(e);
    container.replaceChildren(note(`読み込めませんでした。${boardErrorMessage(e)}`));
  });
}

// ===== 一覧 =====

async function renderList(container) {
  const posts = await loadPosts();
  container.replaceChildren();

  const header = document.createElement("div");
  header.className = "section-header";
  const title = document.createElement("h2");
  title.textContent = "掲示板";
  header.append(title);
  if (canWriteBoard()) {
    const add = createButton("＋ 書く", "btn-small");
    add.addEventListener("click", () => ensureRulesAgreed(() => openPostDialog(null, (newId) => {
      location.hash = `#board/post/${newId}`;
    })));
    header.append(add);
  }
  container.append(header);

  const lead = document.createElement("p");
  lead.className = "board-note";
  lead.textContent = canWriteBoard()
    ? "困ったことの質問や、先輩のコツを書き込めます。書き込みは、このアプリを使っている学生みんなが読めます。"
    : CANNOT_WRITE_TEXT;
  container.append(lead);

  if (state.isAdmin) {
    const admin = document.createElement("a");
    admin.className = "home-more";
    admin.href = "#board/reports";
    admin.textContent = "管理者：通報の一覧を見る";
    container.append(admin);
  }

  // 種類の絞り込み（締切の絞り込みと同じ見た目）
  const bar = document.createElement("div");
  bar.className = "kind-filter";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "種類で絞り込み");
  for (const t of [{ id: "all", label: "すべて" }, ...BOARD_TYPES]) {
    const b = createButton(t.label, "");
    b.setAttribute("aria-pressed", String(typeFilter === t.id));
    b.addEventListener("click", () => {
      typeFilter = t.id;
      renderList(container);
    });
    bar.append(b);
  }
  container.append(bar);

  // 探す言葉・並べ方・自分の書き込みだけ
  const tools = document.createElement("div");
  tools.className = "board-tools";
  const search = document.createElement("input");
  search.type = "search";
  search.className = "search-keyword";
  search.placeholder = "題名・本文から探す";
  search.setAttribute("aria-label", "掲示板を探す");
  search.value = keyword;
  const sort = document.createElement("select");
  sort.setAttribute("aria-label", "並べ方");
  sort.append(new Option("新しい順", "new", false, sortBy === "new"), new Option("役に立った順", "like", false, sortBy === "like"));
  const mineLabel = document.createElement("label");
  mineLabel.className = "search-grade";
  const mineCheck = document.createElement("input");
  mineCheck.type = "checkbox";
  mineCheck.checked = onlyMine;
  mineLabel.append(mineCheck, "自分の書き込みだけ");
  tools.append(search, sort, mineLabel);
  container.append(tools);

  // 一覧（言葉を入れるたびに、ここだけ描き直す。入力欄から指が離れないように）
  const results = document.createElement("div");
  container.append(results);
  const update = () => {
    keyword = search.value;
    sortBy = sort.value;
    onlyMine = mineCheck.checked;
    results.replaceChildren(createPostList(posts));
  };
  search.addEventListener("input", update);
  sort.addEventListener("change", update);
  mineCheck.addEventListener("change", update);
  update();
}

// 絞り込み・探す言葉・並べ方に合う書き込みの一覧
function createPostList(posts) {
  const words = keyword.split(/\s+/).map(normalizeText).filter((w) => w !== "");
  const shown = posts
    .filter((p) => canSee(p) && (typeFilter === "all" || p.type === typeFilter))
    .filter((p) => !onlyMine || p.authorUid === state.user.uid)
    .filter((p) => words.every((w) => normalizeText(`${p.title} ${p.body} ${p.authorName}`).includes(w)))
    .sort((a, b) => (sortBy === "like" ? b.likeCount - a.likeCount : 0) || (b.createdAt ?? 0) - (a.createdAt ?? 0));
  if (shown.length === 0) {
    return note(posts.length === 0 ? "まだ書き込みはありません。" : "条件に合う書き込みはありません。");
  }
  const list = document.createElement("ul");
  list.className = "board-list";
  for (const p of shown) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.className = "board-item";
    a.href = `#board/post/${p.id}`;
    const name = document.createElement("span");
    name.className = "board-item-title";
    name.append(typeBadge(p.type), p.title);
    const meta = document.createElement("span");
    meta.className = "board-meta";
    meta.textContent = [
      p.authorName, dateText(p.createdAt),
      p.likeCount > 0 ? `役に立った ${p.likeCount}` : "",
      p.type === "question" && p.solvedReplyId ? "✔ 解決済み" : "",
      hiddenText(p),
    ].filter((s) => s).join("・");
    a.append(name, meta);
    li.append(a);
    list.append(li);
  }
  return list;
}

// ===== 詳しいページ =====

async function renderDetail(container, id) {
  const [post, replies] = await Promise.all([loadPost(id), loadReplies(id)]);
  container.replaceChildren(backLink());
  if (!post || !canSee(post)) {
    container.append(note("この書き込みは見つかりませんでした（消された、または隠されています）。"));
    return;
  }
  const rerender = () => renderBoard(container, ["post", id]);
  const mine = post.authorUid === state.user.uid;

  const article = document.createElement("article");
  article.className = "board-post";
  const h2 = document.createElement("h2");
  h2.append(typeBadge(post.type), post.title);
  const meta = document.createElement("p");
  meta.className = "board-meta";
  meta.textContent = [post.authorName, dateText(post.createdAt) + editedText(post) + coEditedText(post), hiddenText(post)].filter((s) => s).join("・");
  // 本文は書式つき（見出し・箇条書き・チェックリストなど）。チェックはこの端末に保存する
  const body = renderFormatted(post.body, `${state.user.uid}:post:${post.id}`);
  article.append(h2, meta, body, await actions("post", post, mine, rerender, () => {
    location.hash = "#board";
  }));
  // みんなで直す（直せる人の設定・合言葉・直す人・直した記録）
  const coEdit = await createCoEditPanel(post, rerender);
  if (coEdit) article.append(coEdit);
  container.append(article);

  // 回答・コメント
  const section = document.createElement("section");
  section.className = "board-replies";
  const h3 = document.createElement("h3");
  const visible = replies.filter(canSee);
  h3.textContent = `回答・コメント（${visible.length}）`;
  section.append(h3);
  // 解決にした回答を、いちばん上に出す
  visible.sort((a, b) => (b.id === post.solvedReplyId) - (a.id === post.solvedReplyId));
  for (const r of visible) {
    const div = document.createElement("div");
    const solved = r.id === post.solvedReplyId;
    div.className = solved ? "board-reply is-solved" : "board-reply";
    if (solved) {
      const mark = document.createElement("p");
      mark.className = "board-solved";
      mark.textContent = "✔ 質問した人が「解決」にした回答";
      div.append(mark);
    }
    const rmeta = document.createElement("p");
    rmeta.className = "board-meta";
    rmeta.textContent = [r.authorName, dateText(r.createdAt) + editedText(r), hiddenText(r)].filter((s) => s).join("・");
    const rbody = renderFormatted(r.body, `${state.user.uid}:reply:${r.id}`);
    const bar = await actions("reply", r, r.authorUid === state.user.uid, rerender, rerender);
    // 質問を書いた人：この回答を「解決」にする・やめる
    if (mine && post.type === "question") {
      const solve = createButton(solved ? "解決をやめる" : "✔ 解決にする", "btn-small");
      solve.addEventListener("click", async () => {
        try {
          await setSolved(post.id, solved ? "" : r.id);
          rerender();
        } catch (e) {
          alert(boardErrorMessage(e));
        }
      });
      bar.prepend(solve);
    }
    div.append(rmeta, rbody, bar);
    section.append(div);
  }

  // 回答を書く欄
  if (canWriteBoard()) {
    const input = createTextArea("", BOARD_LIMITS.reply);
    input.placeholder = "回答・コメントを書く";
    input.setAttribute("aria-label", "回答・コメント");
    const error = document.createElement("p");
    error.className = "error-text";
    error.setAttribute("role", "alert");
    const send = createButton("回答する", "btn btn-primary");
    send.addEventListener("click", () => ensureRulesAgreed(async () => {
      const text = input.value.trim();
      if (!text) return;
      send.disabled = true;
      try {
        await saveReply(null, id, text, { uid: state.user.uid, name: state.settings.nickname });
        rerender();
      } catch (e) {
        error.textContent = boardErrorMessage(e);
        send.disabled = false;
      }
    }));
    const form = document.createElement("div");
    form.className = "board-reply-form";
    form.append(createFormatEditor(input), error, send);
    section.append(form);
  } else {
    section.append(note(CANNOT_WRITE_TEXT));
  }
  container.append(section, backLink());
}

// 書き込み・回答の下のボタン（直す・消す・通報・隠す）
//   onDeleted：消したあとに呼ぶ（書き込みなら一覧へ、回答なら描き直す）
async function actions(kind, item, mine, rerender, onDeleted) {
  const bar = document.createElement("div");
  bar.className = "board-actions";
  // 役に立った（自分の書き込みには押せない。数はだれにでも見える）
  const liked = mine ? false : await hasLiked(kind, item.id, state.user.uid);
  const like = createButton(`👍 役に立った ${item.likeCount}`, liked ? "btn-small board-liked" : "btn-small");
  like.setAttribute("aria-pressed", String(liked));
  like.disabled = mine;
  if (mine) like.title = "自分の書き込みには押せません";
  like.addEventListener("click", async () => {
    like.disabled = true;
    try {
      await setLike(kind, item.id, state.user.uid, !liked);
      rerender();
    } catch (e) {
      alert(boardErrorMessage(e));
      like.disabled = false;
    }
  });
  bar.append(like);
  // 直す：書いた本人と、共同編集で直せる人（書き込みだけ）
  if (mine || (kind === "post" && (await canEditPost(item)))) {
    const edit = createButton("直す", "btn-small");
    edit.addEventListener("click", () => {
      if (kind !== "post") openReplyDialog(item, rerender);
      else if (mine) openPostDialog(item, rerender);
      else ensureRulesAgreed(() => openPostDialog(item, rerender));
    });
    bar.append(edit);
  }
  if (mine || state.isAdmin) {
    const del = createButton("消す", "btn-small board-danger");
    del.addEventListener("click", async () => {
      if (!confirm(kind === "post" ? "この書き込みを消しますか？（回答・コメントも消えます）" : "この回答・コメントを消しますか？")) return;
      try {
        if (kind === "post") await deletePost(item.id);
        else await deleteReply(item.id);
        onDeleted();
      } catch (e) {
        alert(boardErrorMessage(e));
      }
    });
    bar.append(del);
  }
  if (!mine) {
    const reported = await hasReported(kind, item.id, state.user.uid);
    const report = createButton(reported ? "通報しました" : "通報", "btn-small");
    report.disabled = reported;
    report.addEventListener("click", () => openReportDialog(kind, item.id, kind === "post" ? item.id : item.postId, rerender));
    bar.append(report);
  }
  if (state.isAdmin) {
    const hide = createButton(item.hidden ? "管理者：戻す" : "管理者：隠す", "btn-small");
    hide.addEventListener("click", async () => {
      try {
        await setHidden(kind, item.id, !item.hidden);
        rerender();
      } catch (e) {
        alert(boardErrorMessage(e));
      }
    });
    bar.append(hide);
  }
  return bar;
}

// ===== 管理者：通報の一覧 =====

async function renderReports(container) {
  const reports = await loadReports();
  container.replaceChildren(backLink());
  const h2 = document.createElement("h2");
  h2.textContent = "通報の一覧（管理者だけ）";
  container.append(h2);
  if (reports.length === 0) {
    container.append(note("通報はありません。"));
    return;
  }
  const list = document.createElement("ul");
  list.className = "board-list";
  for (const r of reports) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.className = "board-item";
    // 回答の通報も、その回答が書かれた書き込みのページを開く
    a.href = `#board/post/${r.postId}`;
    const t = document.createElement("span");
    t.className = "board-item-title";
    t.textContent = `${r.kind === "post" ? "書き込み" : "回答"}：${r.reason || "（理由なし）"}`;
    const m = document.createElement("span");
    m.className = "board-meta";
    m.textContent = dateText(r.createdAt);
    a.append(t, m);
    li.append(a);
    list.append(li);
  }
  container.append(list);
}

// ===== 部品 =====

// 見てよいか：隠されたもの・通報が多いものは、書いた本人と管理者にだけ見せる
function canSee(item) {
  const hidden = item.hidden || item.reportCount >= BOARD_HIDE_REPORTS;
  return !hidden || state.isAdmin || item.authorUid === state.user.uid;
}

// 書いたあとに直したときの印（1分より後に直したもの）
function editedText(item) {
  return item.updatedAt && item.createdAt && item.updatedAt - item.createdAt > 60000 ? "（編集済み）" : "";
}

// 隠されているときの説明（本人と管理者にだけ出る）
function hiddenText(item) {
  if (item.hidden) return "管理者が隠しています";
  if (item.reportCount >= BOARD_HIDE_REPORTS) return "通報が多いため、いったん隠しています";
  return "";
}

function typeBadge(type) {
  const span = document.createElement("span");
  span.className = `kind-badge board-type-${type}`;
  span.textContent = TYPE_LABEL[type] ?? "";
  return span;
}

function dateText(date) {
  if (!date) return "";
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getMonth() + 1}/${date.getDate()} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

function note(text) {
  const p = document.createElement("p");
  p.className = "home-none";
  p.textContent = text;
  return p;
}

function backLink() {
  const a = document.createElement("a");
  a.className = "campus-back";
  a.href = "#board";
  a.textContent = "← 掲示板にもどる";
  return a;
}
