// Firestore（データベース）の読み書きをまとめたファイル
//
// データの置き場所：
//   users/{uid}  … 設定（showSaturday, showSunday）
//   ※ {uid} は、Firebase がログインした人ごとに付ける番号
import { db, doc, getDoc, setDoc } from "./firebase.js";
import { DEFAULT_SETTINGS } from "./state.js";

// users/{uid} の場所
function userDocRef(uid) {
  return doc(db, "users", uid);
}

// 設定を読み込む。まだ保存したことがなければ初期値を返す
export async function loadSettings(uid) {
  const snapshot = await getDoc(userDocRef(uid));
  const saved = snapshot.exists() ? snapshot.data() : {};
  return {
    showSaturday: saved.showSaturday ?? DEFAULT_SETTINGS.showSaturday,
    showSunday: saved.showSunday ?? DEFAULT_SETTINGS.showSunday,
  };
}

// 設定を保存する（セキュリティルールに合わせて、決まった項目だけを書く）
export async function saveSettings(uid, settings) {
  await setDoc(userDocRef(uid), {
    showSaturday: settings.showSaturday,
    showSunday: settings.showSunday,
  });
}

// 読み書きに失敗したときのエラーを、日本語のメッセージに変える
export function dataErrorMessage(error) {
  switch (error.code) {
    case "permission-denied":
      return "データを読み書きする権限がありません。Firestore のセキュリティルールを反映したか確認してください。";
    case "unavailable":
      return "サーバーと通信できません。インターネットの接続を確認してください。";
    default:
      return `データの読み書きに失敗しました（${error.code ?? "原因不明"}）。`;
  }
}
