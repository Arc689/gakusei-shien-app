// Firestore（データベース）の読み書きをまとめたファイル
//
// データの置き場所：
//   users/{uid}                     … 設定（showSaturday, showSunday）
//   users/{uid}/courses/{曜日-時限}  … 科目（例：月曜3限なら courses/1-3）
//   ※ {uid} は、Firebase がログインした人ごとに付ける番号
//   ※ 科目の ID を「曜日-時限」にしているので、同じコマに2つの科目は入らない
import {
  db,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  deleteDoc,
  runTransaction,
  serverTimestamp,
} from "./firebase.js";
import { DEFAULT_SETTINGS, courseId } from "./state.js";

// ===== 設定 =====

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

// ===== 科目 =====

// users/{uid}/courses/{id} の場所
function courseDocRef(uid, id) {
  return doc(db, "users", uid, "courses", id);
}

// 科目の、画面で使う項目だけを取り出す（日時などは除く）
function pickCourseFields(data) {
  return {
    name: data.name,
    day: data.day,
    period: data.period,
    room: data.room,
    teacher: data.teacher,
    memo: data.memo,
    syllabusId: data.syllabusId, // シラバスの科目番号（今は使わない。手で登録したら空）
  };
}

// 自分の科目を全部読み込む。{ "1-3": 科目, ... } の形で返す
export async function loadCourses(uid) {
  const snapshot = await getDocs(collection(db, "users", uid, "courses"));
  const courses = {};
  for (const d of snapshot.docs) {
    courses[d.id] = pickCourseFields(d.data());
  }
  return courses;
}

// 科目を保存する（登録・編集の両方）
//   oldId：編集のときは元の ID（「曜日-時限」）、新しく登録するときは null
//   course：保存する内容（name, day, period, room, teacher, memo, syllabusId）
// 保存した科目の新しい ID を返す
export async function saveCourse(uid, oldId, course) {
  const fields = pickCourseFields(course);
  const newId = courseId(fields.day, fields.period);
  const newRef = courseDocRef(uid, newId);

  // 「新しく作る」か「同じコマのまま書き換える」か
  const isNewDoc = oldId === null || oldId !== newId;

  // トランザクション：中の読み書きを「全部成功」か「全部やめる」かのどちらかにする仕組み
  // （空きの確認と保存のあいだに、ほかの画面から書き込まれても大丈夫にする）
  await runTransaction(db, async (tx) => {
    if (isNewDoc) {
      // 移す先（または登録先）のコマが空いているか確認する
      const existing = await tx.get(newRef);
      if (existing.exists()) {
        throw { code: "slot-taken" };
      }
      tx.set(newRef, {
        ...fields,
        createdAt: serverTimestamp(), // サーバーの今の時刻
        updatedAt: serverTimestamp(),
      });
      // 曜日・時限を変えたときは、元のコマの科目を消す（＝移動）
      if (oldId !== null) {
        tx.delete(courseDocRef(uid, oldId));
      }
    } else {
      // 同じコマのまま内容だけ書き換える（createdAt はそのまま残る）
      tx.update(newRef, {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    }
  });

  return newId;
}

// 科目を削除する
export async function deleteCourse(uid, id) {
  await deleteDoc(courseDocRef(uid, id));
}

// ===== エラー =====

// 読み書きに失敗したときのエラーを、日本語のメッセージに変える
export function dataErrorMessage(error) {
  switch (error.code) {
    case "slot-taken":
      return "その曜日・時限には、すでに科目が登録されています。";
    case "permission-denied":
      return "データを読み書きする権限がありません。Firestore のセキュリティルールを反映したか確認してください。";
    case "unavailable":
      return "サーバーと通信できません。インターネットの接続を確認してください。";
    default:
      return `データの読み書きに失敗しました（${error.code ?? "原因不明"}）。`;
  }
}
