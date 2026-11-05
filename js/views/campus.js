// 「キャンパス」の画面（大学で困ったときに見る場所）
//   トップ：探す欄・空き教室さがしへの入り口・あなたへのおすすめ・こんなときは・建物・窓口
//   詳しいページ（js/views/campus-detail.js）：
//     #campus/guide/<id>、#campus/building/<id>、#campus/office/<id>、#campus/room/<教室名>
//   空き教室さがし（js/views/campus-free.js）：#campus/free
import { loadCampus, searchCampus, mapEnabled } from "../campus-data.js";
import { createCampusMap } from "./campus-map.js";
import { INTERESTS } from "../constants.js";
import { state } from "../state.js";
import { renderCampusDetail } from "./campus-detail.js";
import { renderFreeRooms } from "./campus-free.js";
import { campusHref, createSection, createLinkItem, createList, note } from "./campus-parts.js";

// 探す欄に入れた言葉（ほかのタブに移って戻ってきても、そのままにする）
let keyword = "";

// 「キャンパス」の画面を container の中に表示する
//   params：URL の「#campus/」より後ろ（例：["building", "lecture2"]）。空ならトップ
export function renderCampus(container, params = []) {
  container.replaceChildren(note("読み込み中…"));
  loadCampus()
    .then((data) => {
      container.replaceChildren();
      if (params[0] === "free") {
        renderFreeRooms(container, data);
        window.scrollTo(0, 0);
      } else if (params.length >= 2) {
        renderCampusDetail(container, data, params[0], params[1]);
        window.scrollTo(0, 0); // 詳しいページは、いちばん上から見せる
      } else {
        renderTop(container, data);
      }
    })
    .catch((error) => {
      container.replaceChildren(note(`${error.message}。ページを読み込み直してください。`));
    });
}

// ===== トップ =====

function renderTop(container, data) {
  if (data.draft) {
    const draft = document.createElement("p");
    draft.className = "campus-draft";
    draft.textContent = "この画面の情報は、まだチームで確かめているところです（「確認中」と付いているもの）。";
    container.append(draft);
  }

  // 探す欄
  const search = document.createElement("input");
  search.type = "search";
  search.className = "search-keyword campus-search";
  search.placeholder = "教室・建物・窓口・困りごとをさがす";
  search.setAttribute("aria-label", "キャンパスの中をさがす");
  search.value = keyword;

  const results = document.createElement("div"); // 探した結果（言葉が入っているときだけ）
  const sections = document.createElement("div"); // ふだんの一覧
  sections.append(
    ...createRecommendSection(data),
    createGuidesSection(data),
    createBuildingsSection(data),
    createOfficesSection(data),
  );

  const update = () => {
    keyword = search.value;
    const found = searchCampus(data, keyword);
    sections.hidden = keyword.trim() !== "";
    results.replaceChildren();
    if (keyword.trim() === "") return;
    if (found.length === 0) {
      results.append(note("見つかりませんでした。別の言葉でさがしてみてください。"));
      return;
    }
    results.append(
      note(`${found.length}件`),
      createList(found.map(({ kind, item }) => createResultItem(kind, item, data))),
    );
  };
  search.addEventListener("input", update);

  // 空き教室さがしへの入り口
  const freeLink = document.createElement("a");
  freeLink.className = "btn btn-outline btn-search campus-map";
  freeLink.href = "#campus/free";
  freeLink.textContent = "🔍 空き教室をさがす";
  sections.prepend(freeLink);

  container.append(search, results, sections);
  update();
}

// --- あなたへのおすすめ（プロフィールの「関心のあること」に合う、こんなときは） ---
// 関心を選んでいない人や、合うものがないときは出さない（空の配列を返す）
function createRecommendSection(data) {
  const mine = state.settings.interests;
  const guides = data.guides.filter((g) => (g.interests ?? []).some((i) => mine.includes(i)));
  if (guides.length === 0) return [];

  const section = createSection("あなたへのおすすめ");
  const labels = INTERESTS.filter((i) => mine.includes(i.id)).map((i) => i.label).join("・");
  const why = document.createElement("p");
  why.className = "campus-item-detail";
  why.append(`関心のあること（${labels}）に合わせて出しています。`);
  const change = document.createElement("a");
  change.href = "#settings";
  change.textContent = "設定で変える";
  why.append(change);
  section.append(why, createList(guides.map((g) => createLinkItem(campusHref.guide(g.id), g.title, g.answer, g.verified))));
  return [section];
}

// --- こんなときは（分類ごと） ---
function createGuidesSection(data) {
  const section = createSection("こんなときは");
  const categories = [...new Set(data.guides.map((g) => g.category))];
  for (const category of categories) {
    const heading = document.createElement("h3");
    heading.className = "campus-category";
    heading.textContent = category;
    const items = data.guides
      .filter((g) => g.category === category)
      .map((g) => createLinkItem(campusHref.guide(g.id), g.title, g.answer, g.verified));
    section.append(heading, createList(items));
  }
  return section;
}

// --- 建物（キャンパスマップを出してよいときは、地図も） ---
function createBuildingsSection(data) {
  const section = createSection("建物");
  if (mapEnabled()) section.append(createCampusMap(data));
  const grid = document.createElement("div");
  grid.className = "campus-grid";
  for (const b of data.buildings) {
    const a = document.createElement("a");
    a.className = "campus-chip";
    a.href = campusHref.building(b.id);
    a.textContent = b.name;
    if (!b.verified) a.title = "確認中";
    grid.append(a);
  }
  section.append(grid);
  return section;
}

// --- 窓口 ---
function createOfficesSection(data) {
  const section = createSection("窓口・連絡先");
  const items = data.offices.map((o) => {
    const detail = [o.category, o.phone].filter((s) => s).join("・");
    return createLinkItem(campusHref.office(o.id), o.name, detail, o.verified);
  });
  section.append(createList(items));
  return section;
}

// --- 探した結果の1行 ---
const KIND_LABELS = { guide: "こんなときは", building: "建物", office: "窓口", room: "教室" };

function createResultItem(kind, item, data) {
  if (kind === "guide") return createLinkItem(campusHref.guide(item.id), item.title, `${KIND_LABELS[kind]}・${item.answer}`, item.verified);
  if (kind === "building") return createLinkItem(campusHref.building(item.id), item.name, KIND_LABELS[kind], item.verified);
  if (kind === "office") return createLinkItem(campusHref.office(item.id), item.name, KIND_LABELS[kind], item.verified);
  // 教室：建物と階も出す
  const building = data.buildings.find((b) => b.id === item.building)?.name ?? "建物は確認中";
  const floor = item.floor ? `${item.floor}階` : "";
  return createLinkItem(campusHref.room(item.name), item.name,
    [KIND_LABELS[kind], building, floor].filter((s) => s).join("・"), item.verified);
}
