// 「キャンパス」の画面（トップと詳しいページ）で共通に使う部品

// 詳しいページの住所（URL の「#…」）
export const campusHref = {
  guide: (id) => `#campus/guide/${id}`,
  building: (id) => `#campus/building/${id}`,
  office: (id) => `#campus/office/${id}`,
  room: (name) => `#campus/room/${encodeURIComponent(name)}`,
};

// 見出しつきのまとまり
export function createSection(title) {
  const section = document.createElement("section");
  section.className = "campus-section";
  const h2 = document.createElement("h2");
  h2.textContent = title;
  section.append(h2);
  return section;
}

// 押すと詳しいページに移る1行（名前・説明・確認中の印）
export function createLinkItem(href, title, detail, verified) {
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

// 1行ずつの一覧（ul）
export function createList(items) {
  const list = document.createElement("ul");
  list.className = "campus-list";
  list.append(...items);
  return list;
}

// 「確認中」の印
export function badge() {
  const span = document.createElement("span");
  span.className = "campus-badge";
  span.textContent = "確認中";
  return span;
}

// 灰色の短い文
export function note(text) {
  const p = document.createElement("p");
  p.className = "home-none";
  p.textContent = text;
  return p;
}
