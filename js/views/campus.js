// 「キャンパス」の画面（大学で困ったときに見る場所）
//   トップ：探す欄・こんなときは・建物・窓口
//   詳しいページ（C3 で作る）：#campus/guide/<id>、#campus/building/<id>、#campus/office/<id>、#campus/room/<教室名>
import { loadCampus, searchCampus } from "../campus-data.js";

// 探す欄に入れた言葉（ほかのタブに移って戻ってきても、そのままにする）
let keyword = "";

// 「キャンパス」の画面を container の中に表示する
//   params：URL の「#campus/」より後ろ（例：["building", "lecture2"]）。今はトップだけ
export function renderCampus(container, params = []) {
  container.replaceChildren(note("読み込み中…"));
  loadCampus()
    .then((data) => {
      container.replaceChildren();
      renderTop(container, data);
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
    const list = document.createElement("ul");
    list.className = "campus-list";
    for (const { kind, item } of found) list.append(createResultItem(kind, item, data));
    results.append(note(`${found.length}件`), list);
  };
  search.addEventListener("input", update);

  container.append(search, results, sections);
  update();
}

// --- こんなときは（分類ごと） ---
function createGuidesSection(data) {
  const section = createSection("こんなときは");
  const categories = [...new Set(data.guides.map((g) => g.category))];
  for (const category of categories) {
    const heading = document.createElement("h3");
    heading.className = "campus-category";
    heading.textContent = category;
    const list = document.createElement("ul");
    list.className = "campus-list";
    for (const g of data.guides.filter((x) => x.category === category)) {
      list.append(createLinkItem(`#campus/guide/${g.id}`, g.title, g.answer, g.verified));
    }
    section.append(heading, list);
  }
  return section;
}

// --- 建物 ---
function createBuildingsSection(data) {
  const section = createSection("建物");
  const grid = document.createElement("div");
  grid.className = "campus-grid";
  for (const b of data.buildings) {
    const a = document.createElement("a");
    a.className = "campus-chip";
    a.href = `#campus/building/${b.id}`;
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
  const list = document.createElement("ul");
  list.className = "campus-list";
  for (const o of data.offices) {
    const detail = [o.category, o.phone].filter((s) => s).join("・");
    list.append(createLinkItem(`#campus/office/${o.id}`, o.name, detail, o.verified));
  }
  section.append(list);
  return section;
}

// --- 探した結果の1行 ---
const KIND_LABELS = { guide: "こんなときは", building: "建物", office: "窓口", room: "教室" };

function createResultItem(kind, item, data) {
  if (kind === "guide") return createLinkItem(`#campus/guide/${item.id}`, item.title, `${KIND_LABELS[kind]}・${item.answer}`, item.verified);
  if (kind === "building") return createLinkItem(`#campus/building/${item.id}`, item.name, KIND_LABELS[kind], item.verified);
  if (kind === "office") return createLinkItem(`#campus/office/${item.id}`, item.name, KIND_LABELS[kind], item.verified);
  // 教室：建物と階も出す
  const building = data.buildings.find((b) => b.id === item.building)?.name ?? "建物は確認中";
  const floor = item.floor ? `${item.floor}階` : "";
  return createLinkItem(`#campus/room/${encodeURIComponent(item.name)}`, item.name,
    [KIND_LABELS[kind], building, floor].filter((s) => s).join("・"), item.verified);
}

// ===== 部品 =====

// 見出しつきのまとまり
function createSection(title) {
  const section = document.createElement("section");
  section.className = "campus-section";
  const h2 = document.createElement("h2");
  h2.textContent = title;
  section.append(h2);
  return section;
}

// 押すと詳しいページに移る1行（名前・説明・確認中の印）
function createLinkItem(href, title, detail, verified) {
  const li = document.createElement("li");
  const a = document.createElement("a");
  a.className = "campus-item";
  a.href = href;
  const name = document.createElement("span");
  name.className = "campus-item-title";
  name.textContent = title;
  if (!verified) name.append(badge());
  a.append(name);
  if (detail) {
    const sub = document.createElement("span");
    sub.className = "campus-item-detail";
    sub.textContent = detail;
    a.append(sub);
  }
  li.append(a);
  return li;
}

// 「確認中」の印
function badge() {
  const span = document.createElement("span");
  span.className = "campus-badge";
  span.textContent = "確認中";
  return span;
}

function note(text) {
  const p = document.createElement("p");
  p.className = "home-none";
  p.textContent = text;
  return p;
}
