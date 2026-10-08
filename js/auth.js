// ログイン・ログアウトの処理
import {
  auth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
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

// ログインに失敗したときのエラーを、日本語のメッセージに変える
export function loginErrorMessage(error) {
  switch (error.code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "ログインがキャンセルされました。";
    case "auth/popup-blocked":
      return "ポップアップがブロックされました。ブラウザの設定でポップアップを許可してください。";
    case "auth/unauthorized-domain":
      return "このアドレスからはログインできません。http://localhost:8000 で開いているか確認してください。";
    case "auth/network-request-failed":
      return "通信に失敗しました。インターネットの接続を確認してください。";
    default:
      return `ログインに失敗しました（${error.code ?? "原因不明"}）。`;
  }
}
