// 設定画面（右上の歯車から開く）
import { logout, confirmIdentity, deleteLoginAccount, loginErrorMessage } from "../auth.js";
import { saveSettings, deleteAllUserData, dataErrorMessage } from "../db.js";
import { state, normalizeItems } from "../state.js";
import { MAX_LENGTH, MAX_GOAL_CREDITS } from "../constants.js";
import { createTextArea } from "./form-parts.js";
import { createProfileForm } from "./profile-form.js";

export function renderSettings(container) {
  container.replaceChildren(); // 前に表示していた中身を消す
  container.append(
    createProfileSection(),
    createDisplaySection(),
    createCommonItemsSection(),
    createGoalSection(),
    createAccountSection(),
    createDeleteSection(),
  );
}

// --- プロフィール（最初の画面で入れたもの） ---
// 入学年度を変えたときは、次にアプリを開いたときに「学期を切り替えますか？」と聞く
function createProfileSection() {
  const section = document.createElement("div");
  section.className = "settings-section";

  const title = document.createElement("h2");
  title.textContent = "プロフィール";

  const profile = createProfileForm(state.settings);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn-small";
  button.textContent = "保存";

  // 保存の結果を出す場所（「保存しました」・エラー）
  const status = document.createElement("p");
  status.className = "common-items-status";
  status.setAttribute("role", "status");

  button.addEventListener("click", async () => {
    status.textContent = "";
    status.classList.remove("error-text");
    const input = profile.read();
    if (input.error) {
      status.textContent = input.error;
      status.classList.add("error-text");
      input.focus.focus();
      return;
    }
    const before = state.settings;
    state.settings = {
      ...before,
      ...input,
      // 入学年度を変えたら、学期の切り替えをもう一度聞けるようにする
      termPromptAsked: input.entryYear === before.entryYear ? before.termPromptAsked : "",
    };
    button.disabled = true;
    try {
      await saveSettings(state.user.uid, state.settings);
      status.textContent = "保存しました";
    } catch (e) {
      state.settings = before; // 保存に失敗したら元に戻す
      status.textContent = dataErrorMessage(e);
      status.classList.add("error-text");
    } finally {
      button.disabled = false;
    }
  });

  section.append(title, profile.element, button, status);
  return section;
}

// --- いつもの持ち物（授業がある日は毎日、ホームの「持ち物」に出る） ---
// 文字を入力する欄なので、スイッチのようにすぐ保存せず、「保存」ボタンを押したときに保存する
function createCommonItemsSection() {
  const section = document.createElement("div");
  section.className = "settings-section";

  const title = document.createElement("h2");
  title.textContent = "いつもの持ち物";

  const text = document.createElement("p");
  text.className = "delete-text";
  text.textContent = "授業がある日は毎日、ホームの「持ち物」に出ます。1行に1つ書いてください。";

  const input = createTextArea(state.settings.commonItems, MAX_LENGTH.items);
  input.className = "common-items-input";
  input.placeholder = "（例）\n学生証\nPC\n充電器";
  input.setAttribute("aria-label", "いつもの持ち物（1行に1つ）");

  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn-small";
  button.textContent = "保存";

  // 保存の結果を出す場所（「保存しました」・エラー）
  const status = document.createElement("p");
  status.className = "common-items-status";
  status.setAttribute("role", "status");

  button.addEventListener("click", async () => {
    const before = state.settings;
    state.settings = { ...before, commonItems: normalizeItems(input.value) };
    button.disabled = true;
    status.textContent = "";
    status.classList.remove("error-text");
    try {
      await saveSettings(state.user.uid, state.settings);
      input.value = state.settings.commonItems; // 空の行や重なりを消した形を見せる
      status.textContent = "保存しました";
    } catch (e) {
      state.settings = before; // 保存に失敗したら元に戻す
      status.textContent = dataErrorMessage(e);
      status.classList.add("error-text");
    } finally {
      button.disabled = false;
    }
  });

  section.append(title, text, input, button, status);
  return section;
}

// --- 目標の単位数（成績・単位の画面で、目標までの残りを出すため） ---
function createGoalSection() {
  const section = document.createElement("div");
  section.className = "settings-section";

  const title = document.createElement("h2");
  title.textContent = "目標の単位数";

  const text = document.createElement("p");
  text.className = "delete-text";
  text.textContent = "時間割の下の「成績・単位」で、目標までの残りを出すのに使います。卒業に必要な単位数は、学部・学科の学生便覧で確かめてください。";

  const input = document.createElement("input");
  input.type = "number";
  input.inputMode = "numeric";
  input.min = "0";
  input.max = String(MAX_GOAL_CREDITS);
  input.step = "1";
  input.className = "common-items-input goal-input";
  input.value = state.settings.goalCredits;
  input.setAttribute("aria-label", "目標の単位数");

  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn-small";
  button.textContent = "保存";

  // 保存の結果を出す場所（「保存しました」・エラー）
  const status = document.createElement("p");
  status.className = "common-items-status";
  status.setAttribute("role", "status");

  button.addEventListener("click", async () => {
    status.textContent = "";
    status.classList.remove("error-text");
    const goal = Number(input.value);
    if (input.value === "" || !Number.isInteger(goal) || goal < 0 || goal > MAX_GOAL_CREDITS) {
      status.textContent = `0〜${MAX_GOAL_CREDITS} の数で入れてください。`;
      status.classList.add("error-text");
      return;
    }
    const before = state.settings;
    state.settings = { ...before, goalCredits: goal };
    button.disabled = true;
    try {
      await saveSettings(state.user.uid, state.settings);
      status.textContent = "保存しました";
    } catch (e) {
      state.settings = before; // 保存に失敗したら元に戻す
      status.textContent = dataErrorMessage(e);
      status.classList.add("error-text");
    } finally {
      button.disabled = false;
    }
  });

  section.append(title, text, input, button, status);
  return section;
}

// --- データの削除（このアプリをやめるとき） ---
// 消すもの：Firestore のデータ全部（設定・時間割・集中講義・課題・成績）と、Firebase に残るログインの記録
// 消す前に、もう一度 Google でログインして本人か確かめる
function createDeleteSection() {
  const section = document.createElement("div");
  section.className = "settings-section delete-section";

  const title = document.createElement("h2");
  title.textContent = "データの削除";

  const text = document.createElement("p");
  text.className = "delete-text";
  text.textContent = "このアプリに保存した、すべての学期の時間割・集中講義・課題・成績・設定と、"
    + "ログインの記録（Google アカウントの名前・メールアドレス）を削除します。削除すると元に戻せません。"
    + "削除の前に、もう一度 Google アカウントを選んでもらいます。";

  // 確認のチェック。チェックを入れたときだけ、削除のボタンを押せる
  const confirmLabel = document.createElement("label");
  confirmLabel.className = "delete-confirm";
  const check = document.createElement("input");
  check.type = "checkbox";
  confirmLabel.append(check, "元に戻せないことを理解しました");

  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn btn-danger";
  button.textContent = "データをすべて削除する";
  button.disabled = true;
  check.addEventListener("change", () => {
    button.disabled = !check.checked;
  });

  // 進み具合やエラーを出す場所
  const status = document.createElement("p");
  status.className = "error-text";
  status.setAttribute("role", "alert");

  button.addEventListener("click", async () => {
    button.disabled = true;
    check.disabled = true;
    status.textContent = "";

    // ① 本人の確認（ボタンを押した直後にポップアップを開く）
    try {
      await confirmIdentity();
    } catch (e) {
      status.textContent = loginErrorMessage(e);
      button.disabled = false;
      check.disabled = false;
      return;
    }

    // ② データを消す → ③ ログインの記録を消す（消すと自動でログイン画面に戻る）
    // データはログインしていないと消せないので、この順番にする
    try {
      status.textContent = "削除しています…";
      await deleteAllUserData(state.user.uid);
      await deleteLoginAccount();
      alert("データをすべて削除しました。ご利用ありがとうございました。");
    } catch (e) {
      console.error(e);
      status.textContent = `削除の途中で失敗しました。もう一度試してください。（${e.code ?? "原因不明"}）`;
      button.disabled = false;
      check.disabled = false;
    }
  });

  section.append(title, text, confirmLabel, button, status);
  return section;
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

  // 使い方ガイドと、プライバシーポリシーへのリンク
  const privacy = document.createElement("p");
  privacy.className = "settings-link";
  const helpLink = document.createElement("a");
  helpLink.href = "help.html";
  helpLink.textContent = "使い方ガイド";
  const link = document.createElement("a");
  link.href = "privacy.html";
  link.textContent = "プライバシーポリシー";
  privacy.append(helpLink, "　", link);

  section.append(title, name, email, logoutButton, privacy);
  return section;
}
