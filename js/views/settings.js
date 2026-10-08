// 設定画面（右上の歯車から開く）
import { logout } from "../auth.js";

// user：ログイン中のユーザーの情報（名前・メールアドレスなど）
export function renderSettings(container, user) {
  container.replaceChildren(); // 前に表示していた中身を消す

  // --- アカウント ---
  const accountSection = document.createElement("div");
  accountSection.className = "settings-section";

  const accountTitle = document.createElement("h2");
  accountTitle.textContent = "アカウント";

  const name = document.createElement("p");
  name.className = "account-name";
  name.textContent = user.displayName ?? "（名前なし）";

  const email = document.createElement("p");
  email.className = "account-email";
  email.textContent = user.email ?? "";

  const logoutButton = document.createElement("button");
  logoutButton.type = "button";
  logoutButton.className = "btn btn-outline";
  logoutButton.textContent = "ログアウト";
  logoutButton.addEventListener("click", async () => {
    if (!confirm("ログアウトしますか？")) return;
    await logout();
    // ログアウトすると、app.js がログイン画面に切り替える
  });

  accountSection.append(accountTitle, name, email, logoutButton);

  // 土曜・日曜の表示設定は段階3でここに追加する

  container.append(accountSection);
}
