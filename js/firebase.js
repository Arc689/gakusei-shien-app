// Firebase の準備（初期化）をするファイル
//
// Firebase のプログラムは、インターネット上の配信元（CDN）から読み込む。
// バージョンを変えるときは、このファイルの URL にある「13.0.0」をすべて書きかえる。
// ほかのファイルは Firebase の機能をこのファイル経由で使うので、直すのはここだけでよい。
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

// ログイン（Authentication）で使う機能を、ほかのファイルに渡す
export {
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  reauthenticateWithPopup,
  deleteUser,
} from "https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js";

// データベース（Firestore）で使う機能を、ほかのファイルに渡す
export {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  getDocs,
  deleteDoc,
  runTransaction,
  serverTimestamp,
  deleteField,
  writeBatch,
  query,
  where,
  orderBy,
  limit,
  increment,
} from "https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js";

// 設定値が入っているか（apiKey が空なら、まだ入れていないとみなす）
export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey);

// 設定値が入っているときだけ Firebase を準備する
export const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
// Firestore は「オフライン保存」を使う：読み込んだデータをブラウザにも保存しておき、
// 電波がないときも、前に読み込んだ時間割や課題を表示できるようにする
// （タブを複数開いても使えるように、persistentMultipleTabManager を使う）
export const db = app
  ? initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  })
  : null;
