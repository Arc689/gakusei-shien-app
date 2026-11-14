// Firestore（データベース）の読み書きをまとめたファイル
//
// データの置き場所：
//   users/{uid}                                  … 設定（showSaturday, showSunday, showPeriod6, showPeriod7, currentTerm, commonItems）
//   users/{uid}/terms/{学期}/courses/{曜日-時限}  … 科目（例：2年後期の月曜3限なら terms/y2-s2/courses/1-3）
//                                                   出席の記録（attendance）も科目の中に入れる
//   users/{uid}/terms/{学期}/intensives/{自動ID}  … 集中講義
//   users/{uid}/assignments/{自動ID}              … 課題（学期に関係なく1つのリスト）
//   users/{uid}/grades/{自動ID}                   … 成績・単位のメモ（学期に関係なく1つのリスト。1つの授業が1件）
//   posts/{自動ID}・replies/{自動ID}・reports/{種類_ID_uid} … 掲示板（ログインした人みんなが読める。下の「掲示板」）
//   postSecrets/{書き込みのID}・postEditors/{書き込みのID_uid}・postHistory/{書き込みのID_回数} … 掲示板の共同編集
//     （合言葉・合言葉で入った直す人・直した記録。下の「共同編集」）
//   ※ {uid} は、Firebase がログインした人ごとに付ける番号
//   ※ 科目の ID を「曜日-時限」にしているので、同じ学期の同じコマに2つの科目は入らない
import {
  db,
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
} from "./firebase.js";
import { DEFAULT_SETTINGS, courseId } from "./state.js";
import { TERMS, DEFAULT_ASSIGNMENT_KIND, DEFAULT_GOAL_CREDITS, BOARD_PAGE_SIZE, BOARD_HISTORY_LIMIT, BOARD_CODE_CHARS, BOARD_CODE_LENGTH } from "./constants.js";

// ===== オフラインのとき =====

// オフライン保存を使っているので、電波がないと、保存は「つながるまで待つ」状態になる
// （画面が「保存中」のまま止まってしまう）。それを防ぐため、保存・削除の前にオフラインかを調べ、
// オフラインならすぐにエラーにする
function assertOnline() {
  if (!navigator.onLine) {
    throw { code: "offline" };
  }
}

// ===== 設定 =====

// users/{uid} の場所
function userDocRef(uid) {
  return doc(db, "users", uid);
}

// 設定を読み込む。まだ保存したことがなければ初期値を返す
export async function loadSettings(uid) {
  const snapshot = await getDoc(userDocRef(uid));
  const saved = snapshot.exists() ? snapshot.data() : {};
  // 保存されている学期が一覧にないとき（古いデータなど）は、初期値にする
  const termIsValid = TERMS.some((t) => t.id === saved.currentTerm);
  return {
    showSaturday: saved.showSaturday ?? DEFAULT_SETTINGS.showSaturday,
    showSunday: saved.showSunday ?? DEFAULT_SETTINGS.showSunday,
    showPeriod6: saved.showPeriod6 ?? DEFAULT_SETTINGS.showPeriod6,
    showPeriod7: saved.showPeriod7 ?? DEFAULT_SETTINGS.showPeriod7,
    currentTerm: termIsValid ? saved.currentTerm : DEFAULT_SETTINGS.currentTerm,
    commonItems: saved.commonItems ?? DEFAULT_SETTINGS.commonItems,
    goalCredits: saved.goalCredits ?? DEFAULT_GOAL_CREDITS,
    entryYear: saved.entryYear ?? DEFAULT_SETTINGS.entryYear,
    department: saved.department ?? DEFAULT_SETTINGS.department,
    nickname: saved.nickname ?? DEFAULT_SETTINGS.nickname,
    interests: saved.interests ?? DEFAULT_SETTINGS.interests,
    termPromptAsked: saved.termPromptAsked ?? DEFAULT_SETTINGS.termPromptAsked,
    boardRulesAgreed: saved.boardRulesAgreed ?? DEFAULT_SETTINGS.boardRulesAgreed,
  };
}

// 設定を保存する（セキュリティルールに合わせて、決まった項目だけを書く）
export async function saveSettings(uid, settings) {
  assertOnline(); // オフラインなら、すぐに知らせる
  await setDoc(userDocRef(uid), {
    showSaturday: settings.showSaturday,
    showSunday: settings.showSunday,
    showPeriod6: settings.showPeriod6,
    showPeriod7: settings.showPeriod7,
    currentTerm: settings.currentTerm,
    commonItems: settings.commonItems,
    goalCredits: settings.goalCredits,
    entryYear: settings.entryYear,
    department: settings.department,
    nickname: settings.nickname,
    interests: settings.interests,
    termPromptAsked: settings.termPromptAsked,
    boardRulesAgreed: settings.boardRulesAgreed,
  });
}

// ===== 科目 =====

// users/{uid}/terms/{termId}/courses/{id} の場所
function courseDocRef(uid, termId, id) {
  return doc(db, "users", uid, "terms", termId, "courses", id);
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
    syllabusId: data.syllabusId, // シラバスの授業コード（手で登録したら空）
    items: data.items ?? "",     // 持ち物（1行に1つ。前に登録した科目には項目がないので、そのときは ""）
    attendance: data.attendance ?? {},      // 出席の記録 { "2026-10-22": "present", ... }（前に登録した科目にはないので {}）
    absenceLimit: data.absenceLimit ?? null, // 欠席の上限（自分で入れる回数。入れていなければ null）
  };
}

// その学期の科目を全部読み込む。{ "1-3": 科目, ... } の形で返す
export async function loadCourses(uid, termId) {
  const snapshot = await getDocs(collection(db, "users", uid, "terms", termId, "courses"));
  const courses = {};
  for (const d of snapshot.docs) {
    courses[d.id] = pickCourseFields(d.data());
  }
  return courses;
}

// 科目を保存する（登録・編集の両方）
//   termId：学期（例："y2-s2"）
//   oldId：編集のときは元の ID（「曜日-時限」）、新しく登録するときは null
//   course：保存する内容（name, day, period, room, teacher, memo, syllabusId）
// 保存した科目の新しい ID を返す
export async function saveCourse(uid, termId, oldId, course) {
  assertOnline(); // オフラインなら、すぐに知らせる
  const fields = pickCourseFields(course);
  const newId = courseId(fields.day, fields.period);
  const newRef = courseDocRef(uid, termId, newId);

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
        tx.delete(courseDocRef(uid, termId, oldId));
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

// 出席の記録を1日分だけ保存する（科目のほかの項目はそのまま）
//   date："YYYY-MM-DD"、status：ATTENDANCE_STATUSES の id。null なら、その日の記録を消す
export async function saveAttendance(uid, termId, id, date, status) {
  assertOnline(); // オフラインなら、すぐに知らせる
  await updateDoc(courseDocRef(uid, termId, id), {
    [`attendance.${date}`]: status ?? deleteField(),
    updatedAt: serverTimestamp(),
  });
}

// 科目を削除する
export async function deleteCourse(uid, termId, id) {
  assertOnline(); // オフラインなら、すぐに知らせる
  await deleteDoc(courseDocRef(uid, termId, id));
}

// ===== 集中講義 =====
// 曜日・時限がないので、時間割の科目とは別の場所に保存する
//   users/{uid}/terms/{学期}/intensives/{自動の ID}

// 集中講義の、画面で使う項目だけを取り出す（日時などは除く）
function pickIntensiveFields(data) {
  return {
    name: data.name,
    schedule: data.schedule, // 日程（自由に書ける。例：2/10〜2/14）
    room: data.room,
    teacher: data.teacher,
    memo: data.memo,
    syllabusId: data.syllabusId,
  };
}

// その学期の集中講義の入れ物（コレクション）
function intensivesRef(uid, termId) {
  return collection(db, "users", uid, "terms", termId, "intensives");
}

// その学期の集中講義を全部読み込む。{ ID: 集中講義, ... } の形で返す
export async function loadIntensives(uid, termId) {
  const snapshot = await getDocs(intensivesRef(uid, termId));
  const intensives = {};
  for (const d of snapshot.docs) {
    intensives[d.id] = pickIntensiveFields(d.data());
  }
  return intensives;
}

// 集中講義を保存する（登録・編集の両方）
//   id：編集のときはその ID、新しく登録するときは null
// 保存した集中講義の ID を返す
export async function saveIntensive(uid, termId, id, intensive) {
  assertOnline(); // オフラインなら、すぐに知らせる
  const fields = pickIntensiveFields(intensive);
  if (id === null) {
    // 新しく登録：doc(コレクション) で、Firestore に ID を自動で決めてもらう
    const ref = doc(intensivesRef(uid, termId));
    await setDoc(ref, {
      ...fields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  }
  // 編集：内容だけ書き換える（createdAt はそのまま残る）
  await updateDoc(doc(intensivesRef(uid, termId), id), {
    ...fields,
    updatedAt: serverTimestamp(),
  });
  return id;
}

// 集中講義を削除する
export async function deleteIntensive(uid, termId, id) {
  assertOnline(); // オフラインなら、すぐに知らせる
  await deleteDoc(doc(intensivesRef(uid, termId), id));
}

// ===== 課題 =====
// 学期に関係なく、1つの入れ物に保存する
//   users/{uid}/assignments/{自動の ID}

// 課題の、画面で使う項目だけを取り出す（日時などは除く）
function pickAssignmentFields(data) {
  return {
    title: data.title,
    courseName: data.courseName, // 科目名のコピー（科目を消しても残るように）。科目なしは ""
    courseRef: data.courseRef,   // どの学期のどの科目か（例："y1-s2/courses/2-1"）。科目なしは ""
    dueDate: data.dueDate,       // 締切の日付 "YYYY-MM-DD"。なしは ""
    dueTime: data.dueTime,       // 締切の時刻 "HH:MM"。なしは ""
    memo: data.memo,
    done: data.done,             // 完了したか
    kind: data.kind ?? DEFAULT_ASSIGNMENT_KIND, // 種類（課題・試験・手続き・就活・その他）。ないものは「課題」
  };
}

// 課題の入れ物（コレクション）
function assignmentsRef(uid) {
  return collection(db, "users", uid, "assignments");
}

// 課題を全部読み込む。{ ID: 課題, ... } の形で返す
export async function loadAssignments(uid) {
  const snapshot = await getDocs(assignmentsRef(uid));
  const assignments = {};
  for (const d of snapshot.docs) {
    assignments[d.id] = pickAssignmentFields(d.data());
  }
  return assignments;
}

// 課題を保存する（登録・編集の両方）
//   id：編集のときはその ID、新しく登録するときは null
// 保存した課題の ID を返す
export async function saveAssignment(uid, id, assignment) {
  assertOnline(); // オフラインなら、すぐに知らせる
  const fields = pickAssignmentFields(assignment);
  if (id === null) {
    const ref = doc(assignmentsRef(uid)); // ID は Firestore に自動で決めてもらう
    await setDoc(ref, {
      ...fields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  }
  await updateDoc(doc(assignmentsRef(uid), id), {
    ...fields,
    updatedAt: serverTimestamp(),
  });
  return id;
}

// 課題を削除する
export async function deleteAssignment(uid, id) {
  assertOnline(); // オフラインなら、すぐに知らせる
  await deleteDoc(doc(assignmentsRef(uid), id));
}

// ===== 成績・単位のメモ =====
// 時間割の科目とは別にする（2コマ続きの授業でも1件にして、単位を二重に数えないため）
//   users/{uid}/grades/{自動の ID}

// 成績の、画面で使う項目だけを取り出す（日時などは除く）
function pickGradeFields(data) {
  return {
    termId: data.termId,         // 学期（例："y2-s2"）。時間割にない単位は "other"
    name: data.name,             // 科目名
    credits: data.credits,       // 単位数（整数）
    status: data.status,         // GRADE_STATUSES の id（履修中・取得・不可）
    gradeNote: data.gradeNote,   // 評価のメモ（例：A、優）。なしは ""
    syllabusId: data.syllabusId, // 授業コード（時間割から取り込んだとき）。なしは ""
  };
}

// 成績の入れ物（コレクション）
function gradesRef(uid) {
  return collection(db, "users", uid, "grades");
}

// 成績を全部読み込む。{ ID: 成績, ... } の形で返す
export async function loadGrades(uid) {
  const snapshot = await getDocs(gradesRef(uid));
  const grades = {};
  for (const d of snapshot.docs) {
    grades[d.id] = pickGradeFields(d.data());
  }
  return grades;
}

// 成績を保存する（登録・編集の両方）
//   id：編集のときはその ID、新しく登録するときは null
// 保存した成績の ID を返す
export async function saveGrade(uid, id, grade) {
  assertOnline(); // オフラインなら、すぐに知らせる
  const fields = pickGradeFields(grade);
  if (id === null) {
    const ref = doc(gradesRef(uid)); // ID は Firestore に自動で決めてもらう
    await setDoc(ref, {
      ...fields,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  }
  await updateDoc(doc(gradesRef(uid), id), {
    ...fields,
    updatedAt: serverTimestamp(),
  });
  return id;
}

// 成績を削除する
export async function deleteGrade(uid, id) {
  assertOnline(); // オフラインなら、すぐに知らせる
  await deleteDoc(doc(gradesRef(uid), id));
}

// ===== 掲示板 =====
// ほかのデータとちがい、ログインした人みんなが読める（書けるのは大学のメールの人と管理者。firestore.rules）
//   posts/{自動ID}   … 書き込み：type, title, body, authorUid, authorName（ニックネーム）, hidden, reportCount, createdAt, updatedAt
//   replies/{自動ID} … 回答・コメント：postId, body, authorUid, authorName, hidden, reportCount, createdAt, updatedAt
//   reports/{kind_targetId_uid} … 通報（1人1回）：kind（post / reply）, targetId, postId（どの書き込みのページか）, reporterUid, reason, createdAt。読めるのは管理者と本人
//   likes/{kind_targetId_uid} … 「役に立った」（1人1回）：kind, targetId, likerUid, createdAt。読めるのは本人だけ
//   meta/admin       … 管理者だけが読める場所（読めたら管理者）
//   書き込みの likeCount（役に立ったの数）・solvedReplyId（解決にした回答）は、前の書き込みにはないことがある

// 管理者か（管理者だけが読める場所を読めるかどうかで見分ける。管理者のメールアドレスはアプリに書かない）
export async function checkAdmin() {
  try {
    await getDoc(doc(db, "meta", "admin"));
    return true;
  } catch {
    return false;
  }
}

// 書き込み・回答の、画面で使う項目だけを取り出す（id も付ける）
function pickPost(d) {
  const x = d.data();
  return {
    id: d.id, type: x.type, title: x.title, body: x.body, authorUid: x.authorUid, authorName: x.authorName,
    hidden: x.hidden, reportCount: x.reportCount, likeCount: x.likeCount ?? 0, solvedReplyId: x.solvedReplyId ?? "",
    // 共同編集（前に書いた書き込みにはないので、ないときの値を入れる）
    editMode: x.editMode ?? "owner", editorCount: x.editorCount ?? 0, revision: x.revision ?? 0,
    updatedByUid: x.updatedByUid ?? x.authorUid, updatedByName: x.updatedByName ?? x.authorName,
    createdAt: x.createdAt?.toDate?.() ?? null, updatedAt: x.updatedAt?.toDate?.() ?? null,
  };
}
function pickReply(d) {
  const x = d.data();
  return {
    id: d.id, postId: x.postId, body: x.body, authorUid: x.authorUid, authorName: x.authorName,
    hidden: x.hidden, reportCount: x.reportCount, likeCount: x.likeCount ?? 0,
    createdAt: x.createdAt?.toDate?.() ?? null, updatedAt: x.updatedAt?.toDate?.() ?? null,
  };
}

// 新しい順に、書き込みを読み込む
export async function loadPosts() {
  const snapshot = await getDocs(query(collection(db, "posts"), orderBy("createdAt", "desc"), limit(BOARD_PAGE_SIZE)));
  return snapshot.docs.map(pickPost);
}

// 書き込みを1つ読み込む（なければ null）
export async function loadPost(id) {
  const d = await getDoc(doc(db, "posts", id));
  return d.exists() ? pickPost(d) : null;
}

// 書き込みを保存する
//   post：新しく書くときは null、直すときは読み込んだ書き込み（直した回数 revision を使って、先に直されていないか確かめる）
//   input：{ type, title, body, editMode }（書いた本人以外が直すときは、type・editMode は使わない）
//   user：{ uid, name }（保存する人）
//   返す値：書き込みの id
export async function savePost(post, { type, title, body, editMode = "owner" }, user) {
  assertOnline();
  if (post === null) {
    const ref = doc(collection(db, "posts"));
    const batch = writeBatch(db);
    batch.set(ref, {
      type, title, body, authorUid: user.uid, authorName: user.name,
      hidden: false, reportCount: 0, likeCount: 0, solvedReplyId: "",
      editMode, editorCount: 0, revision: 0, updatedByUid: user.uid, updatedByName: user.name,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    batch.set(historyRef(ref.id, 0), historyData(ref.id, 0, title, body, user));
    if (editMode === "invited") batch.set(doc(db, "postSecrets", ref.id), { code: makeCode() });
    await batch.commit();
    return ref.id;
  }
  const isAuthor = post.authorUid === user.uid;
  const changes = { title, body };
  if (isAuthor) Object.assign(changes, { type, editMode });
  await saveRevision(post, changes, user);
  // 「選んだ人だけ」にしたのに合言葉がまだないときは作る（書いた本人だけ）
  if (isAuthor && editMode === "invited" && (await loadEditCode(post.id)) === null) {
    await setDoc(doc(db, "postSecrets", post.id), { code: makeCode() });
  }
  return post.id;
}

// 題名・本文などを直して、直した回数を1つ増やし、直した記録を作る（1つの「取引」でまとめて行う）
//   読み込んだときから、ほかの人が先に直していたら、保存せずに「edit-conflict」のエラーにする
async function saveRevision(post, changes, user) {
  const ref = doc(db, "posts", post.id);
  const revision = await runTransaction(db, async (tx) => {
    const now = await tx.get(ref);
    if (!now.exists()) throw Object.assign(new Error("deleted"), { code: "not-found" });
    const current = now.data().revision ?? 0;
    if (current !== post.revision) throw Object.assign(new Error("conflict"), { code: "edit-conflict" });
    const next = current + 1;
    tx.update(ref, { ...changes, revision: next, updatedByUid: user.uid, updatedByName: user.name, updatedAt: serverTimestamp() });
    tx.set(historyRef(post.id, next), historyData(post.id, next, changes.title, changes.body, user));
    return next;
  });
  // 最新の20件だけ残す（21件前の記録を消す。消せなくても困らない）
  const old = revision - BOARD_HISTORY_LIMIT;
  if (old >= 0) deleteDoc(historyRef(post.id, old)).catch(() => {});
  return revision;
}

function historyRef(postId, revision) {
  return doc(db, "postHistory", `${postId}_${revision}`);
}

function historyData(postId, revision, title, body, user) {
  return { postId, revision, title, body, editorUid: user.uid, editorName: user.name, createdAt: serverTimestamp() };
}

// 書き込みを消す（その書き込みへの回答も消す。書いた本人と管理者だけ）
export async function deletePost(id) {
  assertOnline();
  const replies = await getDocs(query(collection(db, "replies"), where("postId", "==", id)));
  const refs = [...replies.docs.map((r) => r.ref), ...(await coEditRefs(id))];
  // 1回にまとめられるのは500件までなので、書き込み本体は最後の回で消す
  for (let i = 0; i < refs.length; i += 499) {
    const batch = writeBatch(db);
    for (const ref of refs.slice(i, i + 499)) batch.delete(ref);
    if (i + 499 >= refs.length) batch.delete(doc(db, "posts", id));
    await batch.commit();
  }
  if (refs.length === 0) await deleteDoc(doc(db, "posts", id));
}

// その書き込みの、共同編集のデータ（合言葉・直す人・直した記録）の場所の一覧（書き込みを消すとき用）
async function coEditRefs(postId) {
  const post = await getDoc(doc(db, "posts", postId));
  const revision = post.exists() ? (post.data().revision ?? 0) : 0;
  const refs = [doc(db, "postSecrets", postId)];
  for (let r = Math.max(0, revision - BOARD_HISTORY_LIMIT); r <= revision; r++) refs.push(historyRef(postId, r));
  const editors = await getDocs(query(collection(db, "postEditors"), where("postId", "==", postId)));
  refs.push(...editors.docs.map((d) => d.ref));
  return refs;
}

// その書き込みへの回答を、古い順に読み込む（並べかえは、ここでする。Firestore の複合インデックスがいらないように）
export async function loadReplies(postId) {
  const snapshot = await getDocs(query(collection(db, "replies"), where("postId", "==", postId)));
  return snapshot.docs.map(pickReply).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

// 回答を書く・直す（直せるのは本文だけ）
export async function saveReply(id, postId, body, author) {
  assertOnline();
  if (id === null) {
    const ref = doc(collection(db, "replies"));
    await setDoc(ref, {
      postId, body, authorUid: author.uid, authorName: author.name,
      hidden: false, reportCount: 0, likeCount: 0, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    return ref.id;
  }
  await updateDoc(doc(db, "replies", id), { body, updatedAt: serverTimestamp() });
  return id;
}

// 回答を消す（書いた本人・その書き込みを書いた人・管理者）
export async function deleteReply(id) {
  assertOnline();
  await deleteDoc(doc(db, "replies", id));
}

// 通報する（1人1回。通報の記録を作り、通報の数を1つ増やす。ルールで「同時に」行うことを確かめている）
//   kind："post" か "reply"、postId：その書き込み（回答なら、回答が書かれた書き込み）の id
export async function reportItem(kind, targetId, postId, uid, reason) {
  assertOnline();
  const batch = writeBatch(db);
  batch.set(doc(db, "reports", `${kind}_${targetId}_${uid}`), {
    kind, targetId, postId, reporterUid: uid, reason, createdAt: serverTimestamp(),
  });
  batch.update(doc(db, kind === "post" ? "posts" : "replies", targetId), { reportCount: increment(1) });
  await batch.commit();
}

// 自分が通報したか
export async function hasReported(kind, targetId, uid) {
  try {
    return (await getDoc(doc(db, "reports", `${kind}_${targetId}_${uid}`))).exists();
  } catch {
    return false;
  }
}

// 「役に立った」を押す（on：true）・やめる（false）。記録と数を同時に変える（ルールで確かめている）
export async function setLike(kind, targetId, uid, on) {
  assertOnline();
  const batch = writeBatch(db);
  const ref = doc(db, "likes", `${kind}_${targetId}_${uid}`);
  if (on) batch.set(ref, { kind, targetId, likerUid: uid, createdAt: serverTimestamp() });
  else batch.delete(ref);
  batch.update(doc(db, kind === "post" ? "posts" : "replies", targetId), { likeCount: increment(on ? 1 : -1) });
  await batch.commit();
}

// 自分が「役に立った」を押したか
export async function hasLiked(kind, targetId, uid) {
  try {
    return (await getDoc(doc(db, "likes", `${kind}_${targetId}_${uid}`))).exists();
  } catch {
    return false;
  }
}

// 質問を書いた人：解決にした回答を決める（replyId）・やめる（""）
export async function setSolved(postId, replyId) {
  assertOnline();
  await updateDoc(doc(db, "posts", postId), { solvedReplyId: replyId });
}

// 管理者：隠す・戻す
export async function setHidden(kind, id, hidden) {
  assertOnline();
  await updateDoc(doc(db, kind === "post" ? "posts" : "replies", id), { hidden });
}

// 管理者：通報の一覧（新しい順）
export async function loadReports() {
  const snapshot = await getDocs(query(collection(db, "reports"), orderBy("createdAt", "desc"), limit(100)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data(), createdAt: d.data().createdAt?.toDate?.() ?? null }));
}

// ===== 共同編集 =====

// 合言葉を作る（まぎらわしい 0・O・1・I を使わない英大文字と数字の8文字）
function makeCode() {
  const values = crypto.getRandomValues(new Uint32Array(BOARD_CODE_LENGTH));
  return [...values].map((v) => BOARD_CODE_CHARS[v % BOARD_CODE_CHARS.length]).join("");
}

// 合言葉を読む（書いた本人と管理者だけ。まだなければ null）
export async function loadEditCode(postId) {
  const d = await getDoc(doc(db, "postSecrets", postId));
  return d.exists() ? d.data().code : null;
}

// 合言葉を作り直す（前の合言葉では入れなくなる。もう入っている人はそのまま）
export async function renewEditCode(postId) {
  assertOnline();
  const code = makeCode();
  await setDoc(doc(db, "postSecrets", postId), { code });
  return code;
}

// 書いた本人：直せる人の設定だけを変える（自分だけ・みんな・選んだ人だけ）
export async function setEditMode(postId, editMode) {
  assertOnline();
  await updateDoc(doc(db, "posts", postId), { editMode });
  if (editMode === "invited" && (await loadEditCode(postId)) === null) {
    await setDoc(doc(db, "postSecrets", postId), { code: makeCode() });
  }
}

// 合言葉を入れて「直す人」になる（直す人の記録を作り、入った人の数を1つ増やす。ルールで合言葉と人数を確かめる）
export async function joinAsEditor(postId, code, user) {
  assertOnline();
  const batch = writeBatch(db);
  batch.set(doc(db, "postEditors", `${postId}_${user.uid}`), {
    postId, uid: user.uid, name: user.name, code, createdAt: serverTimestamp(),
  });
  batch.update(doc(db, "posts", postId), { editorCount: increment(1) });
  await batch.commit();
}

// 自分が、合言葉で入った「直す人」か
export async function isPostEditor(postId, uid) {
  try {
    return (await getDoc(doc(db, "postEditors", `${postId}_${uid}`))).exists();
  } catch {
    return false;
  }
}

// 直す人の一覧（書いた本人と管理者だけ。入った順）
export async function loadEditors(postId) {
  const snapshot = await getDocs(query(collection(db, "postEditors"), where("postId", "==", postId)));
  return snapshot.docs
    .map((d) => ({ uid: d.data().uid, name: d.data().name, createdAt: d.data().createdAt?.toDate?.() ?? null }))
    .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
}

// 直す人から外す（書いた本人・管理者・その人自身）。記録を消し、入った人の数を1つ減らす
export async function removeEditor(postId, uid) {
  assertOnline();
  const batch = writeBatch(db);
  batch.delete(doc(db, "postEditors", `${postId}_${uid}`));
  batch.update(doc(db, "posts", postId), { editorCount: increment(-1) });
  await batch.commit();
}

// 直した記録を、新しい順に読み込む（最新20件。書いた本人と管理者だけ）
export async function loadHistory(post) {
  const list = [];
  for (let r = post.revision; r >= 0 && r > post.revision - BOARD_HISTORY_LIMIT; r--) {
    try {
      const d = await getDoc(historyRef(post.id, r));
      if (d.exists()) {
        const x = d.data();
        list.push({ revision: x.revision, title: x.title, body: x.body, editorName: x.editorName, createdAt: x.createdAt?.toDate?.() ?? null });
      }
    } catch {
      // 読めない記録（前の版のアプリで直した回など）は飛ばす
    }
  }
  return list;
}

// 前の版に戻す（書いた本人・管理者）。戻すのも「直す」の1回として記録に残る
export async function revertPost(post, version, user) {
  assertOnline();
  await saveRevision(post, { title: version.title, body: version.body }, user);
}

// ===== 自分のデータを全部消す =====

// その人のデータを全部消す（設定、全学期の時間割と集中講義、課題、成績、掲示板の書き込み・回答・通報・役に立った）
// Firestore には、ブラウザから「どんな学期のフォルダがあるか」を調べる機能がないので、
// 決まっている8つの学期（TERMS）を1つずつ見て消す
export async function deleteAllUserData(uid) {
  assertOnline(); // オフラインなら、すぐに知らせる
  const refs = [];
  for (const term of TERMS) {
    for (const name of ["courses", "intensives"]) {
      const snapshot = await getDocs(collection(db, "users", uid, "terms", term.id, name));
      refs.push(...snapshot.docs.map((d) => d.ref));
    }
  }
  const assignments = await getDocs(assignmentsRef(uid));
  refs.push(...assignments.docs.map((d) => d.ref));
  const grades = await getDocs(gradesRef(uid));
  refs.push(...grades.docs.map((d) => d.ref));
  // 掲示板：自分の書き込み（とそれへの回答）、自分の回答、自分の通報
  const myPosts = await getDocs(query(collection(db, "posts"), where("authorUid", "==", uid)));
  for (const p of myPosts.docs) {
    const replies = await getDocs(query(collection(db, "replies"), where("postId", "==", p.id)));
    refs.push(...replies.docs.map((d) => d.ref), ...(await coEditRefs(p.id)), p.ref);
  }
  // 共同編集：ほかの人の書き込みで「直す人」になっているものから抜ける（入った人の数も減らす）
  const myPostIds = new Set(myPosts.docs.map((p) => p.id));
  const memberships = await getDocs(query(collection(db, "postEditors"), where("uid", "==", uid)));
  for (const m of memberships.docs) {
    if (myPostIds.has(m.data().postId)) continue;
    await removeEditor(m.data().postId, uid).catch(() => deleteDoc(m.ref)); // 書き込みが消えていたら、記録だけ消す
  }
  // 共同編集：ほかの人の書き込みの「直した記録」に残った自分の名前を「退会した人」にする（直した中身は残す）
  const myHistory = await getDocs(query(collection(db, "postHistory"), where("editorUid", "==", uid)));
  for (const h of myHistory.docs) {
    if (myPostIds.has(h.data().postId)) continue;
    await updateDoc(h.ref, { editorName: "退会した人" }).catch(() => {});
  }
  const myReplies = await getDocs(query(collection(db, "replies"), where("authorUid", "==", uid)));
  refs.push(...myReplies.docs.map((d) => d.ref).filter((r) => !refs.some((x) => x.path === r.path)));
  const myReports = await getDocs(query(collection(db, "reports"), where("reporterUid", "==", uid)));
  refs.push(...myReports.docs.map((d) => d.ref));
  const myLikes = await getDocs(query(collection(db, "likes"), where("likerUid", "==", uid)));
  refs.push(...myLikes.docs.map((d) => d.ref));
  refs.push(userDocRef(uid)); // 最後に設定

  // まとめて消す（1回にまとめられるのは500件までなので、分けて送る）
  for (let i = 0; i < refs.length; i += 500) {
    const batch = writeBatch(db);
    for (const ref of refs.slice(i, i + 500)) batch.delete(ref);
    await batch.commit();
  }
  return refs.length;
}

// ===== エラー =====

// 読み書きに失敗したときのエラーを、日本語のメッセージに変える
export function dataErrorMessage(error) {
  switch (error.code) {
    case "slot-taken":
      return "その曜日・時限には、すでに科目が登録されています。";
    case "offline":
      return "オフラインのため保存できません。インターネットにつながってから、もう一度試してください。";
    case "edit-conflict":
      return "ほかの人が先に直しました。書き込みを開き直して、新しい内容を見てから直してください。";
    case "not-found":
      return "この書き込みは消されています。";
    case "permission-denied":
      return "データを読み書きする権限がありません。Firestore のセキュリティルールを反映したか確認してください。";
    case "unavailable":
      return "サーバーと通信できません。インターネットの接続を確認してください。";
    default:
      return `データの読み書きに失敗しました（${error.code ?? "原因不明"}）。`;
  }
}
