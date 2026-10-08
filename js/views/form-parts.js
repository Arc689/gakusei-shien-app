// 入力画面（ダイアログ）で使う部品を作る関数
// 科目の登録画面と、集中講義の登録画面で共通して使う

// 「見出し＋入力欄」のまとまりを作る
export function createField(labelText, control) {
  const label = document.createElement("label");
  label.className = "field";
  const text = document.createElement("span");
  text.textContent = labelText;
  label.append(text, control);
  return label;
}

// 1行の文字入力欄
export function createTextInput(value, maxLength) {
  const input = document.createElement("input");
  input.type = "text";
  input.maxLength = maxLength;
  input.value = value ?? "";
  return input;
}

// 複数行の文字入力欄（メモなど）
export function createTextArea(value, maxLength) {
  const textarea = document.createElement("textarea");
  textarea.rows = 3;
  textarea.maxLength = maxLength;
  textarea.value = value ?? "";
  return textarea;
}

// ボタン
export function createButton(text, className) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = text;
  return button;
}
