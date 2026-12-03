// 「キャンパス」の詳しいページ（こんなときは・建物・窓口・教室）
//   kind：ページの種類（"guide" | "building" | "office" | "room"）
//   key ：その id（教室は教室名）
import { campusHref, createSection, createLinkItem, createList, badge, note } from "./campus-parts.js";
import { mapEnabled } from "../campus-data.js";
import { createCampusMap } from "./campus-map.js";

// 自習に使えるか（data/campus.json の study）の表示
export const STUDY_LABELS = {
  ok: "使える",
  ng: "使えない",
  reserve: "予約が必要",
  unknown: "わからない（確認中）",
};

export function renderCampusDetail(container, data, kind, key) {
  const pages = { guide: guidePage, building: buildingPage, office: officePage, room: roomPage };
  const item = findItem(data, kind, key);
  container.append(backLink());
  if (!pages[kind] || !item) {
    container.append(note("このページは見つかりませんでした。"));
    return;
  }
  container.append(...pages[kind](data, item), sourceNote(item), backLink());
}

function findItem(data, kind, key) {
  if (kind === "guide") return data.guides.find((g) => g.id === key);
  if (kind === "building") return data.buildings.find((b) => b.id === key);
  if (kind === "office") return data.offices.find((o) => o.id === key);
  if (kind === "room") return data.rooms.find((r) => r.name === key);
  return undefined;
}

// ===== それぞれのページ（ページに並べる部品の配列を返す） =====

// --- こんなときは ---
function guidePage(data, guide) {
  const parts = [title(guide.title, guide.verified, guide.category)];
  const answer = document.createElement("p");
  answer.className = "campus-answer";
  answer.textContent = guide.answer;
  parts.push(answer);

  // 行く場所（窓口・建物・教室・大学のページ）
  const links = guide.links.map((link) => linkItem(data, link)).filter((x) => x);
  if (links.length > 0) {
    const section = createSection("行く場所");
    section.append(createList(links));
    parts.push(section);
  }

  // 名前の一覧（例：サークルの名前。なくてもよい）。くわしい内容は、大学のページやリンク先で見る
  //   1件は「名前」の文字か、{ name, links: [{ label, url }] }（Instagram・活動レポートなどへのリンク）
  for (const list of guide.lists ?? []) {
    const section = createSection(list.title);
    const ul = document.createElement("ul");
    ul.className = "campus-names";
    for (const entry of list.names) {
      const li = document.createElement("li");
      const name = document.createElement("span");
      name.className = "campus-name";
      name.textContent = entry.name ?? entry;
      li.append(name);
      const links = entry.links ?? [];
      if (links.length > 0) {
        const row = document.createElement("span");
        row.className = "campus-name-links";
        for (const link of links) {
          // アプリの外のページなので、新しいタブで開く
          const a = document.createElement("a");
          a.className = "btn-small";
          a.href = link.url;
          a.target = "_blank";
          a.rel = "noopener";
          a.textContent = link.label;
          a.setAttribute("aria-label", `${name.textContent}の${link.label}（新しいタブで開く）`);
          row.append(a);
        }
        li.append(row);
      }
      ul.append(li);
    }
    section.append(ul);
    parts.push(section);
  }
  return parts;
}

// --- 建物 ---
function buildingPage(data, building) {
  const parts = [title(building.name, building.verified)];
  parts.push(infoList([
    ["ほかの呼び方", building.aliases.join("、")],
    ["場所", building.description],
    ["入口・行き方", building.entrance],
  ]));
  // キャンパスマップに、この建物の印を目立たせて出す（出してよいときで、位置が決まっている建物だけ）
  if (mapEnabled() && building.map) parts.push(createCampusMap(data, building.id));
  parts.push(mapButton(building));

  // 中にある窓口
  const offices = data.offices.filter((o) => o.building === building.id);
  if (offices.length > 0) {
    const section = createSection("この建物の窓口");
    section.append(createList(offices.map((o) =>
      createLinkItem(campusHref.office(o.id), o.name, [o.place, o.category].filter((s) => s).join("・"), o.verified))));
    parts.push(section);
  }

  // 中にある教室（階ごと。階がわからない教室は最後）
  const rooms = data.rooms.filter((r) => r.building === building.id);
  if (rooms.length > 0) {
    const section = createSection(`この建物の教室（${rooms.length}）`);
    const floors = [...new Set(rooms.map((r) => r.floor))].sort((a, b) => (a ?? 99) - (b ?? 99));
    for (const floor of floors) {
      const heading = document.createElement("h3");
      heading.className = "campus-category";
      heading.textContent = floor ? `${floor}階` : "階は確認中";
      const items = rooms
        .filter((r) => r.floor === floor)
        .sort((a, b) => a.name.localeCompare(b.name, "ja", { numeric: true }))
        .map((r) => createLinkItem(campusHref.room(r.name), r.name, r.kind, r.verified));
      section.append(heading, createList(items));
    }
    parts.push(section);
  }
  return parts;
}

// --- 窓口 ---
function officePage(data, office) {
  const building = data.buildings.find((b) => b.id === office.building);
  const parts = [title(office.name, office.verified, office.category)];
  // 電話は「／」で区切って複数書けるので、1つずつ電話のリンクにする
  //   例：「0980-51-1066（保健室）」→ 番号の部分だけをリンク先に使う
  const phones = (office.phone ?? "").split("／").map((s) => s.trim()).filter((s) => s);
  const phoneRows = phones.map((p) => {
    const number = p.match(/[\d-]{9,}/)?.[0] ?? "";
    return ["電話", p, number ? `tel:${number.replace(/-/g, "")}` : ""];
  });
  parts.push(infoList([
    ["正式な名前", office.fullName],
    ["場所", [building?.name, office.place].filter((s) => s).join(" "), building ? campusHref.building(building.id) : ""],
    ...phoneRows,
    ["メール", office.email, office.email ? `mailto:${office.email}` : ""],
    ["受付時間", office.hours],
    ["休み・注意", office.closed],
    ["できること", office.services],
    ["大学の案内", office.url ? "大学のページを開く" : "", office.url, true],
  ]));
  if (!office.phone && !office.hours && !office.closed && !office.services) {
    parts.push(note("場所・電話・受付時間などは、いま調べているところです。"));
  }

  // この窓口へ行く「こんなときは」
  const guides = data.guides.filter((g) => g.links.some((l) => l.type === "office" && l.id === office.id));
  if (guides.length > 0) {
    const section = createSection("こんなときは、ここへ");
    section.append(createList(guides.map((g) => createLinkItem(campusHref.guide(g.id), g.title, g.answer, g.verified))));
    parts.push(section);
  }
  return parts;
}

// --- 教室 ---
function roomPage(data, room) {
  const building = data.buildings.find((b) => b.id === room.building);
  const parts = [title(room.name, room.verified, room.kind)];
  parts.push(infoList([
    ["建物", building?.name ?? "確認中", building ? campusHref.building(building.id) : ""],
    ["階", room.floor ? `${room.floor}階` : "確認中"],
    ["部屋の種類", room.kind],
    ["自習に使えるか", STUDY_LABELS[room.study] ?? ""],
    ["使える時間帯・注意", room.studyNote],
  ]));
  if (building) parts.push(mapButton(building));
  return parts;
}

// ===== 部品 =====

// ページの見出し（名前・確認中の印・分類）
export function title(text, verified, sub) {
  const wrap = document.createElement("div");
  wrap.className = "campus-title";
  const h2 = document.createElement("h2");
  h2.textContent = text;
  if (!verified) h2.append(badge());
  wrap.append(h2);
  if (sub) {
    const p = document.createElement("p");
    p.className = "campus-item-detail";
    p.textContent = sub;
    wrap.append(p);
  }
  return wrap;
}

// 「見出し：値」の一覧。値が空の行は出さない
//   rows：[見出し, 値, リンク先（なくてもよい）, 新しいタブで開くか]
function infoList(rows) {
  const dl = document.createElement("dl");
  dl.className = "syllabus-info";
  for (const [label, value, href, external] of rows) {
    if (!value) continue;
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    if (href) {
      const a = document.createElement("a");
      a.href = href;
      a.textContent = value;
      if (external) {
        a.target = "_blank";
        a.rel = "noopener";
      }
      dd.append(a);
    } else {
      dd.textContent = value;
    }
    dl.append(dt, dd);
  }
  return dl;
}

// 「地図アプリで開く」ボタン（Google マップ。スマホでは地図アプリが開く）
//   緯度・経度がわかっていればその場所を、わからなければ「名桜大学 ＋ 建物名」で地図を検索する
function mapButton(building) {
  const query = building.lat !== null && building.lng !== null
    ? `${building.lat},${building.lng}`
    : `名桜大学 ${building.name}`;
  const a = document.createElement("a");
  a.className = "btn btn-outline btn-search campus-map";
  a.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  a.target = "_blank";
  a.rel = "noopener";
  a.textContent = `📍 「${building.name}」を地図アプリで開く`;
  const wrap = document.createElement("div");
  wrap.append(a);
  if (building.lat === null) {
    wrap.append(note("正確な位置は確認中です。地図で建物名を検索します。"));
  }
  return wrap;
}

// こんなときは の「行く場所」の1行
function linkItem(data, link) {
  if (link.type === "office") {
    const o = data.offices.find((x) => x.id === link.id);
    return o && createLinkItem(campusHref.office(o.id), o.name, "窓口", o.verified);
  }
  if (link.type === "building") {
    const b = data.buildings.find((x) => x.id === link.id);
    return b && createLinkItem(campusHref.building(b.id), b.name, "建物", b.verified);
  }
  if (link.type === "room") {
    const r = data.rooms.find((x) => x.name === link.name);
    return r && createLinkItem(campusHref.room(r.name), r.name, "教室", r.verified);
  }
  if (link.type === "url") {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.className = "campus-item";
    a.href = link.url;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = link.label || link.url;
    li.append(a);
    return li;
  }
  return null;
}

// 出どころと確かめた日
function sourceNote(item) {
  const p = document.createElement("p");
  p.className = "campus-source";
  p.textContent = item.verified
    ? `出どころ：${item.source || "—"}（${item.checkedAt || "日付不明"} に確認）`
    : `まだ確かめていない情報です。${item.source ? `（下書きのもと：${item.source}）` : ""}`;
  return p;
}

// 「キャンパスにもどる」
export function backLink() {
  const a = document.createElement("a");
  a.className = "campus-back";
  a.href = "#campus";
  a.textContent = "← キャンパスにもどる";
  return a;
}
