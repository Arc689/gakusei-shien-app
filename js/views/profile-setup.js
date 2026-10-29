// 最初の画面（プロフィールを入れていない人が、ログインしたあとに見る画面）
//   入学年度・学部学科・ニックネームを入れないと先に進めない。入学年度から「今の学期」も合わせる
import { saveSettings, dataErrorMessage } from "../db.js";
import { state } from "../state.js";
import { logout } from "../auth.js";
import { expectedTerm } from "../profile.js";
import { createProfileForm } from "./profile-form.js";
import { createButton } from "./form-parts.js";

// container：画面を置く場所。onDone：保存できたら呼ぶ関数
export function renderProfileSetup(container, onDone) {
  const title = document.createElement("h1");
  title.textContent = "はじめに";

  const text = document.createElement("p");
  text.className = "profile-lead";
  text.textContent = "あなたに合わせて表示するため、入学年度・学部学科・ニックネームを教えてください。あとから設定で直せます。";

  const form = document.createElement("form");
  const profile = createProfileForm(state.settings);

  // エラーを出す場所
  const error = document.createElement("p");
  error.className = "error-text";
  error.setAttribute("role", "alert");

  const startButton = createButton("はじめる", "btn btn-primary");
  startButton.type = "submit";

  // ちがうアカウントでログインしてしまったときの逃げ道
  const logoutButton = createButton("ログアウト", "btn btn-outline");
  logoutButton.addEventListener("click", logout);

  form.append(profile.element, error, startButton);

  form.addEventListener("submit", async (event) => {
    event.preventDefault(); // ページの再読み込みを止める
    const input = profile.read();
    if (input.error) {
      error.textContent = input.error;
      input.focus.focus();
      return;
    }

    // 入学年度から決まる学期にする（決まらないとき＝5年目以降などは、今の学期のまま）
    // その学期は「切り替えますか？」と聞かなくてよいので、聞いたことにしておく
    const term = expectedTerm(input.entryYear);
    const before = state.settings;
    state.settings = {
      ...before,
      ...input,
      currentTerm: term ?? before.currentTerm,
      termPromptAsked: term ?? before.termPromptAsked,
    };
    startButton.disabled = true;
    error.textContent = "";
    try {
      await saveSettings(state.user.uid, state.settings);
      onDone();
    } catch (e) {
      state.settings = before; // 保存に失敗したら元に戻す
      error.textContent = dataErrorMessage(e);
      startButton.disabled = false;
    }
  });

  container.replaceChildren(title, text, form, logoutButton);
}
