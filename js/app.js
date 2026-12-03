// アプリの入り口。ログイン状態に合わせた画面の切り替えを担当する
import { isFirebaseConfigured } from "./firebase.js";
import { watchLoginState, logout } from "./auth.js";
import { loadSettings, saveSettings, loadCourses, loadIntensives, loadAssignments, loadGrades, checkAdmin, dataErrorMessage } from "./db.js";
import { TERMS } from "./constants.js";
import { expectedTerm } from "./profile.js";
import { prepareCalendar } from "./calendar.js";
import { state, DEFAULT_SETTINGS, hasProfile } from "./state.js";
import { dateKey } from "./due.js";
import { setupPwa } from "./pwa.js";
import { setupDialogSize } from "./dialog-size.js";
import { setupDialogClose } from "./dialog-close.js";
import { renderLogin } from "./views/login.js";
import { renderProfileSetup } from "./views/profile-setup.js";
import { renderHome } from "./views/home.js";
import { renderTimetable } from "./views/timetable.js";
import { renderAssignments } from "./views/assignments.js";
import { renderSettings } from "./views/settings.js";
import { renderCampus } from "./views/campus.js";
import { renderGrades } from "./views/grades.js";
import { renderCalendarView } from "./views/calendar-view.js";
import { renderBoard } from "./views/board.js";
import { campusEnabled } from "./campus-data.js";

// ログイン後の画面の一覧。名前（URLの #〇〇）と、見出し、表示する関数の組み合わせ
//   tab：下のタブに専用のものがない画面で、印をつけるタブ（成績・単位は「時間割」、学年暦は「ホーム」）
const VIEWS = {
  home: { title: "ホーム", render: renderHome },
  timetable: { title: "時間割", render: renderTimetable },
  assignments: { title: "締切", render: renderAssignments },
  campus: { title: "キャンパス", render: renderCampus },
  grades: { title: "成績・単位", render: renderGrades, tab: "timetable" },
  calendar: { title: "学年暦", render: renderCalendarView, tab: "home" },
  board: { title: "掲示板", render: renderBoard },
  settings: { title: "設定", render: renderSettings },
};

// URLに画面名がないとき（最初に開いたときなど）に出す画面
const DEFAULT_VIEW = "home";

// 最後に画面を描いた日（"YYYY-MM-DD"）。日付が変わったかを調べるため
let renderedDate = "";

// 大きな画面（お知らせ・ログイン・ログイン後）を切り替える
function showScreen(name) {
  for (const el of document.querySelectorAll("[data-screen]")) {
    el.hidden = el.dataset.screen !== name;
  }
}

// お知らせ画面に文章を出す
// withLogout が true なら、ログアウトボタンも出す（データを読めないときの逃げ道）
function showMessage(text, withLogout = false) {
  document.getElementById("message-text").textContent = text;
  document.getElementById("message-logout").hidden = !withLogout;
  showScreen("message");
}

// URLの「#〇〇」を見て、その画面を表示する（ログイン中だけ）
//   「#campus/building/lecture2」のように「/」で区切った後ろの部分は、画面に渡す（詳しいページ用）
function showCurrentView() {
  if (!state.user) return;

  const [name, ...rest] = location.hash.slice(1).split("/"); // 「#campus/building/x」→「campus」と ["building","x"]
  const params = rest.map((p) => decodeURIComponent(p));
  const usable = VIEWS[name] && (name !== "campus" || campusEnabled()); // キャンパスは出してよいときだけ
  const viewName = usable ? name : DEFAULT_VIEW;
  const view = VIEWS[viewName];

  // 対象の画面だけを表示し、ほかは隠す
  for (const section of document.querySelectorAll(".view")) {
    section.hidden = section.id !== `view-${viewName}`;
  }

  // 今の画面のタブに印をつける（CSSで色が変わる）。設定画面ではどれにもつけない
  for (const tab of document.querySelectorAll(".tab")) {
    if (tab.dataset.view === (view.tab ?? viewName)) {
      tab.setAttribute("aria-current", "page");
    } else {
      tab.removeAttribute("aria-current");
    }
  }

  // 見出しを変えて、画面の中身を作る
  document.getElementById("page-title").textContent = view.title;
  document.title = `${view.title} | まるごと名桜ナビ`;
  view.render(document.getElementById(`view-${viewName}`), usable ? params : []);
  renderedDate = dateKey(new Date());
}

// 今の画面を描き直す（「今日の授業」や締切の「今日」「明日」を、今の日時に合わせるため）
//   onlyIfDateChanged：true なら、日付が変わったときだけ描き直す
// 小窓（ダイアログ）を開いて入力している途中は、描き直さない
function refreshView(onlyIfDateChanged) {
  if (!state.user || document.querySelector("dialog[open]")) return;
  if (onlyIfDateChanged && dateKey(new Date()) === renderedDate) return;
  showCurrentView();
}

// 最初の画面（プロフィールの入力）を出し、保存できるまで待つ
function askProfile() {
  return new Promise((resolve) => {
    renderProfileSetup(document.getElementById("profile-screen"), resolve);
    showScreen("profile");
  });
}

// 入学年度と今日の日付から決まる学期が、今の学期と違えば「切り替えますか？」と聞く
// 同じ学期について聞くのは1回だけ（「切り替えない」を選んだら、その学期のあいだはもう聞かない）
async function askTermChange(user) {
  const term = expectedTerm(state.settings.entryYear);
  if (!term || term === state.settings.currentTerm || term === state.settings.termPromptAsked) return;
  const label = TERMS.find((t) => t.id === term).label;
  const yes = confirm(`${label}になりました。時間割を「${label}」に切り替えますか？\n`
    + "（あとから、時間割の上の選択欄でも切り替えられます）");
  state.settings = {
    ...state.settings,
    termPromptAsked: term,
    currentTerm: yes ? term : state.settings.currentTerm,
  };
  try {
    await saveSettings(user.uid, state.settings);
  } catch (e) {
    // 保存できなくても、そのまま使える（次に開いたとき、もう一度聞く）
    console.error(e);
  }
}

// ログイン状態が変わったときの処理
async function handleLoginState(user) {
  state.user = user;

  if (!user) {
    // ログアウトしたら、前の人のデータが残らないように消す
    state.settings = { ...DEFAULT_SETTINGS };
    state.courses = {};
    state.intensives = {};
    state.assignments = {};
    state.grades = {};
    state.calendar = null;
    state.isAdmin = false;
    for (const section of document.querySelectorAll(".view")) {
      section.replaceChildren();
    }
    renderLogin(document.getElementById("login-screen"));
    showScreen("login");
    return;
  }

  // ログインしたら、まず設定を読み込む
  showMessage("読み込み中…");
  try {
    const settings = await loadSettings(user.uid);
    if (state.user !== user) return; // 読み込み中にログアウトされたら何もしない
    state.settings = settings;
  } catch (e) {
    console.error(e);
    showMessage(dataErrorMessage(e), true);
    return;
  }

  // プロフィールをまだ入れていなければ、最初の画面で入れてもらう（入学年度から「今の学期」も決まる）
  // 入れてあれば、学期の変わり目かを確かめる
  if (!hasProfile()) {
    await askProfile();
    if (state.user !== user) return;
    showMessage("読み込み中…");
  } else {
    await askTermChange(user);
    if (state.user !== user) return;
  }

  // 次に、今の学期の科目・集中講義と、課題・成績、学年暦を読み込む（学年暦は読めなくても先に進む）
  try {
    const term = state.settings.currentTerm;
    const [courses, intensives, assignments, grades] = await Promise.all([
      loadCourses(user.uid, term),
      loadIntensives(user.uid, term),
      loadAssignments(user.uid),
      loadGrades(user.uid),
      prepareCalendar(),
      checkAdmin().then((admin) => { state.isAdmin = admin; }),
    ]);
    if (state.user !== user) return; // 読み込み中にログアウトされたら何もしない
    state.courses = courses;
    state.intensives = intensives;
    state.assignments = assignments;
    state.grades = grades;
  } catch (e) {
    console.error(e);
    showMessage(dataErrorMessage(e), true);
    return;
  }

  showScreen("app");
  showCurrentView();
}

// --- ここから実行 ---
// ここまで来たら、ほかのファイルの読み込みは成功している（index.html の showLoadError に知らせる）
window.appStarted = true;

// PWA の準備（Service Worker の登録と、新しいバージョンのお知らせ）
setupPwa();

// 小窓の大きさを変えられるようにする（右上のボタンで画面いっぱい、パソコンでは右下の角で自由に）
setupDialogSize();

// 小窓の外側（暗い部分）を押しても閉じられるようにする（入力した内容があれば、閉じる前に聞く）
setupDialogClose();

// 「キャンパス」のタブは、出してよいとき（公開の設定が true か、自分の PC で開いているとき）だけ表示する
document.querySelector('.tab[data-view="campus"]').hidden = !campusEnabled();

if (!isFirebaseConfigured) {
  showMessage("Firebase の設定値がありません。js/firebase-config.js に値を入れてください（README を参照）。");
} else {
  // タブが押されて URL の「#〇〇」が変わったら、画面を切り替える
  window.addEventListener("hashchange", showCurrentView);
  document.getElementById("message-logout").addEventListener("click", logout);
  watchLoginState(handleLoginState);

  // アプリの画面に戻ってきたとき（スマホで別のアプリから戻ったときなど）は、描き直す
  // （開いたまま日付が変わったり、締切の時刻を過ぎたりしていることがあるため）
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshView(false);
  });
  // 開いたままの画面でも気づけるように、1分ごとに日付が変わっていないか確かめる
  setInterval(() => refreshView(true), 60 * 1000);
}
