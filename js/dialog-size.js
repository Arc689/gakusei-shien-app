// 小窓（ダイアログ）の大きさを変えられるようにする
//   ・右上の「大きくする」ボタンで、ふつうの大きさと画面いっぱいを切り替える（スマホでもパソコンでも）
//   ・パソコンでは、右下の角をつまんで好きな大きさに変えられる（css/style.css の .course-dialog の resize）
// 小窓は画面ごとのファイルで作っているので、ここでは「小窓が画面に足されたら、ボタンを付ける」ようにまとめて行う
const DIALOG_CLASS = "course-dialog";

export function setupDialogSize() {
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof HTMLDialogElement && node.classList.contains(DIALOG_CLASS)) addSizeButton(node);
      }
    }
  });
  observer.observe(document.body, { childList: true });
}

function addSizeButton(dialog) {
  if (dialog.querySelector(":scope > .dialog-size-button")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "dialog-size-button";
  const update = () => {
    const big = dialog.classList.contains("is-maximized");
    button.textContent = big ? "⤡" : "⤢";
    button.title = big ? "もとの大きさにする" : "画面いっぱいにする";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-pressed", String(big));
  };
  button.addEventListener("click", () => {
    dialog.classList.toggle("is-maximized");
    update();
  });
  update();
  dialog.prepend(button);
}
