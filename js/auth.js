// ログイン・ログアウトの処理
import {
  auth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  reauthenticateWithPopup,
  deleteUser,
} from "./firebase.js";

// ログイン状態が変わるたびに callback を呼ぶ
// （ページを開いたとき・ログインしたとき・ログアウトしたとき）
// callback には、ログイン中ならユーザーの情報、ログアウト中なら null が渡される
export function watchLoginState(callback) {
  onAuthStateChanged(auth, callback);
}

// Google アカウントでログインする（小さい窓＝ポップアップが開く）
export async function loginWithGoogle() {
  const provider = new GoogleAuthProvider();
  // 毎回アカウントを選べるようにする（共用のPCでも別の人がログインしやすい）
  provider.setCustomParameters({ prompt: "select_account" });
  await signInWithPopup(auth, provider);
}

// ログアウトする
export async function logout() {
  await signOut(auth);
}

// 本人かどうかを、もう一度 Google でログインして確かめる
// （ログインの記録を消すような大事な操作の前に、Firebase がこれを求める）
// ボタンを押した直後に呼ぶこと（時間がたつと、ブラウザにポップアップを止められることがある）
export async function confirmIdentity() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  await reauthenticateWithPopup(auth.currentUser, provider);
}

// Firebase に残っているログインの記録（Google アカウントの名前・メールアドレスなど）を消す
// 消すと、自動でログアウトした状態になる
export async function deleteLoginAccount() {
  await deleteUser(auth.currentUser);
}

// ログインに失敗したときのエラーを、日本語のメッセージに変える
export function loginErrorMessage(error) {
  switch (error.code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "ログインがキャンセルされました。";
    case "auth/popup-blocked":
      return "ポップアップがブロックされました。ブラウザの設定でポップアップを許可してください。";
    case "auth/unauthorized-domain":
      // Firebase コンソール → Authentication →「設定」→「承認済みドメイン」に、今のアドレスがないとき
      return "このアドレスからはログインできません。開発中なら http://localhost:8000 で開いてください。"
        + "（公開したアドレスなら、Firebase の「承認済みドメイン」に追加が必要です）";
    case "auth/network-request-failed":
      return "通信に失敗しました。インターネットの接続を確認してください。";
    case "auth/user-mismatch":
      return "今ログインしているのとは別の Google アカウントが選ばれました。同じアカウントを選んでください。";
    default:
      return `ログインに失敗しました（${error.code ?? "原因不明"}）。`;
  }
}
