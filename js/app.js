// アプリの入り口。画面の切り替えを担当する
import { renderHome } from "./views/home.js";
import { renderTimetable } from "./views/timetable.js";
import { renderAssignments } from "./views/assignments.js";

// 画面の一覧。名前（URLの #〇〇）と、見出し、表示する関数の組み合わせ
const VIEWS = {
  home: { title: "ホーム", render: renderHome },
  timetable: { title: "時間割", render: renderTimetable },
  assignments: { title: "課題", render: renderAssignments },
};

// URLに画面名がないとき（最初に開いたときなど）に出す画面
const DEFAULT_VIEW = "home";

// URLの「#〇〇」を見て、その画面を表示する
function showCurrentView() {
  const name = location.hash.slice(1); // 「#home」→「home」
  const viewName = VIEWS[name] ? name : DEFAULT_VIEW;
  const view = VIEWS[viewName];

  // 対象の画面だけを表示し、ほかは隠す
  for (const section of document.querySelectorAll(".view")) {
    section.hidden = section.id !== `view-${viewName}`;
  }

  // 今の画面のタブに印をつける（CSSで色が変わる）
  for (const tab of document.querySelectorAll(".tab")) {
    if (tab.dataset.view === viewName) {
      tab.setAttribute("aria-current", "page");
    } else {
      tab.removeAttribute("aria-current");
    }
  }

  // 見出しを変えて、画面の中身を作る
  document.getElementById("page-title").textContent = view.title;
  document.title = `${view.title} | 授業支援アプリ`;
  view.render(document.getElementById(`view-${viewName}`));
}

// タブが押されて URL の「#〇〇」が変わったら、画面を切り替える
window.addEventListener("hashchange", showCurrentView);

// 最初の表示
showCurrentView();
