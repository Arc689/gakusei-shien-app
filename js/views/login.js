// ログイン画面
import { loginWithGoogle, loginErrorMessage } from "../auth.js";

export function renderLogin(container) {
  const title = document.createElement("h1");
  title.textContent = "まるごと名桜ナビ";

  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn btn-primary";
  button.textContent = "Googleでログイン";

  // エラーを出す場所
  const error = document.createElement("p");
  error.className = "error-text";
  error.setAttribute("role", "alert");

  button.addEventListener("click", async () => {
    button.disabled = true; // 二重に押されないようにする
    error.textContent = "";
    try {
      await loginWithGoogle();
      // ログインできたらホームへ移動する
      location.hash = "#home";
    } catch (e) {
      error.textContent = loginErrorMessage(e);
    } finally {
      button.disabled = false;
    }
  });

  // ログインの前に読めるように、プライバシーポリシーへのリンクを出す
  const note = document.createElement("p");
  note.className = "login-note";
  const link = document.createElement("a");
  link.href = "privacy.html";
  link.textContent = "プライバシーポリシー";
  note.append("ログインすると、", link, "に同意したものとします。");

  // はじめての人向けに、使い方ガイドへのリンクも出す（ログインしなくても読める）
  const help = document.createElement("p");
  help.className = "login-note";
  const helpLink = document.createElement("a");
  helpLink.href = "help.html";
  helpLink.textContent = "使い方ガイド";
  help.append("はじめての方は ", helpLink, " をどうぞ");

  container.replaceChildren(title, button, error, note, help);
}
