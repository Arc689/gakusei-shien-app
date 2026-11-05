// 掲示板の書式つきの文章（Notion のように、見出し・箇条書き・手順・チェックリスト・引用・太字・リンク）
//   書くとき：行の頭に記号を付ける（入力欄の上のボタンでも入る）
//     # 見出し（大）   ## 見出し（小）   - 箇条書き   1. 手順   - [ ] チェック   > 引用   **太字**
//     URL（https://…）は、押せるリンクになる
//   画面に出すときは、文字を HTML として読まずに、部品を1つずつ作る（あぶない書き込みを動かさないため）
import { createButton } from "./form-parts.js";

// チェックリストのチェックを保存するときの名前の始まり（この端末だけに保存する。持ち物のチェックと同じ）
const CHECK_PREFIX = "board-check";

// ===== 画面に出す =====

// text：書き込みの本文。checkKey：チェックを保存する名前（例：「uid:post:abc」）。null ならチェックを保存しない
export function renderFormatted(text, checkKey = null) {
  const root = document.createElement("div");
  root.className = "board-body";
  const checked = loadChecks(checkKey);
  let list = null; // 今つくっている箇条書き（ul / ol）
  let listKind = "";
  let paragraph = null; // 今つくっている段落
  let checkIndex = 0; // チェックリストの何番目か（保存に使う）

  const closeList = () => { list = null; listKind = ""; };
  const closeParagraph = () => { paragraph = null; };

  for (const raw of (text ?? "").split("\n")) {
    const line = raw.replace(/\s+$/, "");
    let m;
    if (line.trim() === "") {
      closeList();
      closeParagraph();
    } else if ((m = line.match(/^(#{1,2})\s+(.*)$/))) {
      closeList();
      closeParagraph();
      const h = document.createElement(m[1].length === 1 ? "h3" : "h4");
      h.className = "board-heading";
      appendInline(h, m[2]);
      root.append(h);
    } else if ((m = line.match(/^>\s?(.*)$/))) {
      closeList();
      closeParagraph();
      const q = document.createElement("blockquote");
      q.className = "board-quote";
      appendInline(q, m[1]);
      root.append(q);
    } else if ((m = line.match(/^\s*[-・*]\s+\[( |x|X)\]\s+(.*)$/))) {
      closeParagraph();
      if (listKind !== "check") {
        list = document.createElement("ul");
        list.className = "board-checklist";
        listKind = "check";
        root.append(list);
      }
      list.append(createCheckItem(m[2], m[1] !== " ", checked, checkKey, checkIndex++));
    } else if ((m = line.match(/^\s*[-・*]\s+(.*)$/))) {
      closeParagraph();
      if (listKind !== "ul") {
        list = document.createElement("ul");
        listKind = "ul";
        root.append(list);
      }
      const li = document.createElement("li");
      appendInline(li, m[1]);
      list.append(li);
    } else if ((m = line.match(/^\s*(\d+)[.．、)]\s+(.*)$/))) {
      closeParagraph();
      if (listKind !== "ol") {
        list = document.createElement("ol");
        listKind = "ol";
        list.start = Number(m[1]);
        root.append(list);
      }
      const li = document.createElement("li");
      appendInline(li, m[2]);
      list.append(li);
    } else {
      closeList();
      if (!paragraph) {
        paragraph = document.createElement("p");
        root.append(paragraph);
      } else {
        paragraph.append(document.createElement("br")); // 段落の中の改行
      }
      appendInline(paragraph, line);
    }
  }
  return root;
}

// 1行の中の、太字（**…**）とリンク（https://…）
function appendInline(parent, text) {
  const pattern = /(\*\*[^*]+\*\*|https?:\/\/[^\s　、。）)」]+)/g;
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    if (m.index > last) parent.append(text.slice(last, m.index));
    const token = m[0];
    if (token.startsWith("**")) {
      const b = document.createElement("strong");
      b.textContent = token.slice(2, -2);
      parent.append(b);
    } else {
      const a = document.createElement("a");
      a.href = token;
      a.textContent = token;
      a.target = "_blank";
      a.rel = "noopener noreferrer nofollow";
      parent.append(a);
    }
    last = m.index + token.length;
  }
  if (last < text.length) parent.append(text.slice(last));
}

// チェックリストの1行。書いた人が [x] にしていたら、はじめからチェックが入る
//   読んだ人がチェックを付けたり外したりしたら、この端末に保存する
function createCheckItem(text, preset, checked, checkKey, index) {
  const li = document.createElement("li");
  const label = document.createElement("label");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = checked.has(index) ? !preset : preset; // 保存してあるのは「書いた人の印から変えたもの」
  box.disabled = checkKey === null;
  const span = document.createElement("span");
  appendInline(span, text);
  label.classList.toggle("board-done", box.checked);
  box.addEventListener("change", () => {
    label.classList.toggle("board-done", box.checked);
    if (box.checked !== preset) checked.add(index);
    else checked.delete(index);
    saveChecks(checkKey, checked);
  });
  label.append(box, span);
  li.append(label);
  return li;
}

// localStorage は使えないことがあるので、失敗しても止まらないようにする
function loadChecks(checkKey) {
  if (!checkKey) return new Set();
  try {
    return new Set(JSON.parse(localStorage.getItem(`${CHECK_PREFIX}:${checkKey}`) ?? "[]"));
  } catch {
    return new Set();
  }
}

function saveChecks(checkKey, checked) {
  if (!checkKey) return;
  try {
    localStorage.setItem(`${CHECK_PREFIX}:${checkKey}`, JSON.stringify([...checked]));
  } catch {
    // 保存できなくても、画面のチェックはそのまま
  }
}

// ===== 書く =====

// 入力欄（textarea）の上に書式のボタンと「プレビュー」を付けた部品を返す
export function createFormatEditor(textarea) {
  const wrap = document.createElement("div");
  wrap.className = "board-editor";

  const toolbar = document.createElement("div");
  toolbar.className = "board-toolbar";
  toolbar.setAttribute("role", "toolbar");
  toolbar.setAttribute("aria-label", "書式");

  const preview = document.createElement("div");
  preview.className = "board-preview";
  preview.hidden = true;

  const tools = [
    ["見出し", () => prefixLines(textarea, "## ")],
    ["箇条書き", () => prefixLines(textarea, "- ")],
    ["手順", () => prefixLines(textarea, "1. ", true)],
    ["チェック", () => prefixLines(textarea, "- [ ] ")],
    ["引用", () => prefixLines(textarea, "> ")],
    ["太字", () => wrapSelection(textarea, "**")],
  ];
  for (const [label, action] of tools) {
    const b = createButton(label, "btn-small");
    b.addEventListener("click", () => {
      action();
      textarea.focus();
    });
    toolbar.append(b);
  }
  const previewButton = createButton("プレビュー", "btn-small board-preview-button");
  previewButton.setAttribute("aria-pressed", "false");
  previewButton.addEventListener("click", () => {
    const on = preview.hidden;
    preview.hidden = !on;
    textarea.hidden = on;
    previewButton.setAttribute("aria-pressed", String(on));
    previewButton.textContent = on ? "書く画面にもどる" : "プレビュー";
    if (on) preview.replaceChildren(renderFormatted(textarea.value || "（まだ何も書いていません）"));
  });
  toolbar.append(previewButton);

  const help = document.createElement("p");
  help.className = "board-format-help";
  help.textContent = "ボタンを押すと、行の頭に記号が入ります。URL は押せるリンクになります。";

  wrap.append(toolbar, textarea, preview, help);
  return wrap;
}

// 選んでいる行（選んでいなければ、今の行）の頭に記号を付ける
//   numbered：手順のときは 1. 2. 3. と番号をふる
function prefixLines(textarea, prefix, numbered = false) {
  const { value, selectionStart, selectionEnd } = textarea;
  const start = value.lastIndexOf("\n", selectionStart - 1) + 1;
  const endIndex = value.indexOf("\n", selectionEnd);
  const end = endIndex === -1 ? value.length : endIndex;
  const lines = value.slice(start, end).split("\n");
  const changed = lines.map((l, i) => (numbered ? `${i + 1}. ` : prefix) + l).join("\n");
  textarea.value = value.slice(0, start) + changed + value.slice(end);
  textarea.selectionStart = textarea.selectionEnd = start + changed.length;
  textarea.dispatchEvent(new Event("input"));
}

// 選んでいる文字を記号ではさむ（太字）。選んでいなければ、記号だけ入れて間にカーソルを置く
function wrapSelection(textarea, mark) {
  const { value, selectionStart, selectionEnd } = textarea;
  const inner = value.slice(selectionStart, selectionEnd) || "";
  textarea.value = value.slice(0, selectionStart) + mark + inner + mark + value.slice(selectionEnd);
  const cursor = selectionStart + mark.length + inner.length;
  textarea.selectionStart = inner ? selectionStart : selectionStart + mark.length;
  textarea.selectionEnd = cursor;
  textarea.dispatchEvent(new Event("input"));
}
