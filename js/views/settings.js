// 設定画面（右上の歯車から開く）
import { logout } from "../auth.js";
import { saveSettings, dataErrorMessage } from "../db.js";
import { state } from "../state.js";

export function renderSettings(container) {
  container.replaceChildren(); // 前に表示していた中身を消す
  container.append(createDisplaySection(), createAccountSection());
}

// --- 時間割の表示（土曜・日曜、6限・7限のON/OFF） ---
function createDisplaySection() {
  const section = document.createElement("div");
  section.className = "settings-section";

  const title = document.createElement("h2");
  title.textContent = "時間割の表示";

  // 保存に失敗したときのメッセージを出す場所
  const error = document.createElement("p");
  error.className = "error-text";
  error.setAttribute("role", "alert");

  section.append(
    title,
    createToggle("土曜日を表示する", "showSaturday", error),
    createToggle("日曜日を表示する", "showSunday", error),
    createToggle("6限を表示する", "showPeriod6", error),
    createToggle("7限を表示する", "showPeriod7", error),
    error,
  );
  return section;
}

// ON/OFF のスイッチを1つ作る
// key：設定の項目名（"showSaturday" など）
function createToggle(labelText, key, error) {
  const row = document.createElement("label");
  row.className = "toggle-row";

  const text = document.createElement("span");
  text.textContent = labelText;

  const input = document.createElement("input");
  input.type = "checkbox";
  input.className = "switch";
  input.checked = state.settings[key];

  // スイッチを切り替えたら、すぐに保存する
  input.addEventListener("change", async () => {
    const before = state.settings;
    state.settings = { ...before, [key]: input.checked };
    input.disabled = true; // 保存が終わるまで押せないようにする
    error.textContent = "";
    try {
      await saveSettings(state.user.uid, state.settings);
    } catch (e) {
      // 保存に失敗したら、元に戻す
      state.settings = before;
      input.checked = before[key];
      error.textContent = dataErrorMessage(e);
    } finally {
      input.disabled = false;
    }
  });

  row.append(text, input);
  return row;
}

// --- アカウント（名前・メール・ログアウト） ---
function createAccountSection() {
  const section = document.createElement("div");
  section.className = "settings-section";

  const title = document.createElement("h2");
  title.textContent = "アカウント";

  const name = document.createElement("p");
  name.className = "account-name";
  name.textContent = state.user.displayName ?? "（名前なし）";

  const email = document.createElement("p");
  email.className = "account-email";
  email.textContent = state.user.email ?? "";

  const logoutButton = document.createElement("button");
  logoutButton.type = "button";
  logoutButton.className = "btn btn-outline";
  logoutButton.textContent = "ログアウト";
  logoutButton.addEventListener("click", async () => {
    if (!confirm("ログアウトしますか？")) return;
    await logout();
    // ログアウトすると、app.js がログイン画面に切り替える
  });

  section.append(title, name, email, logoutButton);
  return section;
}
