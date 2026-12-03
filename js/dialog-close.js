// 小窓（ダイアログ）を、外側（暗い部分）を押しても閉じられるようにする
//   ・入力した内容があるときは「閉じますか？」と聞く（スマホで画面の端を押してしまい、書いたものが消えないように）
//   ・キーボードの Esc で閉じるときも、同じように聞く
//   ・「入力した内容がある」とは：開いたときと入力欄の中身がちがう、または入力欄で何か変えた（change・input）
//     出席の記録の「消す」のように、入力欄の中身が変わらない操作は、その部品が change を出して知らせる
// 小窓は画面ごとのファイルで作っているので、dialog-size.js と同じく「小窓が画面に足されたら、しくみを付ける」
const DIALOG_CLASS = "course-dialog";
const CONFIRM_TEXT = "入力した内容は、まだ保存されていません。閉じると消えます。閉じますか？";

export function setupDialogClose() {
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof HTMLDialogElement && node.classList.contains(DIALOG_CLASS)) setup(node);
      }
    }
  });
  observer.observe(document.body, { childList: true });
}

function setup(dialog) {
  // 開いたときの入力欄の中身（足されたすぐあとに覚える。小窓を作る関数は、中身を入れてから画面に足している）
  const first = snapshot(dialog);
  let changed = false;
  dialog.addEventListener("input", () => { changed = true; });
  dialog.addEventListener("change", () => { changed = true; });

  // 閉じてよいか（入力した内容があれば聞く）
  const canClose = () => !(changed || snapshot(dialog) !== first) || confirm(CONFIRM_TEXT);

  // 外側を押したか：押した場所が小窓の四角の外か（中の余白やスクロールバーを押しても閉じない）
  const isOutside = (event) => {
    if (event.target !== dialog) return false;
    const r = dialog.getBoundingClientRect();
    return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
  };
  // 押し始めも外だったときだけ閉じる（中で文字を選んで、外で指を離したときに閉じないため）
  let downOutside = false;
  dialog.addEventListener("pointerdown", (event) => { downOutside = isOutside(event); });
  dialog.addEventListener("click", (event) => {
    if (!downOutside || !isOutside(event)) return;
    downOutside = false;
    if (canClose()) dialog.close();
  });

  // Esc で閉じるとき
  dialog.addEventListener("cancel", (event) => {
    if (!canClose()) event.preventDefault();
  });
}

// 入力欄の中身をまとめて1つの文字にする（form の中の欄だけ。「授業を探す」の絞り込みなどは入れない）
function snapshot(dialog) {
  return [...dialog.querySelectorAll("form input, form select, form textarea")]
    .map((el) => (el.type === "checkbox" || el.type === "radio" ? String(el.checked) : el.value))
    .join("\u0000");
}
