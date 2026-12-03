// 「キャンパス」の画面で使うデータ（data/campus.json）の読み込みと、探すための関数
// データの型は docs/campus-format.md
import { CAMPUS_PUBLIC, CAMPUS_FILE, CAMPUS_MAP_PUBLIC } from "./constants.js";

// 「キャンパス」の画面を出してよいか（公開の設定が true か、自分の PC で開いているとき）
export function campusEnabled() {
  return CAMPUS_PUBLIC || ["localhost", "127.0.0.1"].includes(location.hostname);
}

// キャンパスマップ（大学の地図の画像）を出してよいか（公開の設定が true か、自分の PC で開いているとき）
export function mapEnabled() {
  return CAMPUS_MAP_PUBLIC || ["localhost", "127.0.0.1"].includes(location.hostname);
}

// 一度読み込んだデータは取っておく
let cache = null;

// データを読み込んで返す。返す形は docs/campus-format.md の「全体の形」
export function loadCampus() {
  if (!cache) {
    cache = fetch(CAMPUS_FILE)
      .then((response) => {
        if (!response.ok) throw new Error(`キャンパスのデータを読み込めませんでした（${response.status}）`);
        return response.json();
      })
      .catch((error) => {
        cache = null; // 失敗したら、次はもう一度読み込みにいく
        throw error;
      });
  }
  return cache;
}

// 探すときの文字のそろえ方：全角と半角・大文字と小文字・ひらがなとカタカナ・空白のちがいを無視する
//   （「さくらうむ」でも「サクラウム」が見つかるように、ひらがなをカタカナにそろえる）
export function normalizeText(text) {
  return (text ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .replace(/\s+/g, "");
}

// 時間割の「教室」の欄の文字から、キャンパスのデータにある教室を探す。見つからなければ null
//   「人201、人202 実験」のように複数あるときは、最初に見つかった教室。
//   「授業を探す」で入る「… ほか」は取りのぞいて比べる
export function matchRoom(data, roomText) {
  const names = (roomText ?? "").replace(/\s*ほか$/, "").split("、").map((s) => s.trim()).filter((s) => s);
  for (const name of names) {
    const room = data.rooms.find((r) => !r.notRoom && normalizeText(r.name) === normalizeText(name));
    if (room) return room;
  }
  return null;
}

// キーワードで、こんなときは・建物・窓口・教室をまとめて探す
//   こんなときは は、題名・分類・答えと、名前の一覧（lists。例：サークルの名前）から探す
//   返す形：[{ kind: "guide" | "building" | "office" | "room", item }, ...]
export function searchCampus(data, keyword) {
  const words = (keyword ?? "").split(/\s+/).map(normalizeText).filter((w) => w !== "");
  if (words.length === 0) return [];
  const hit = (...texts) => {
    const all = normalizeText(texts.flat().join(" "));
    return words.every((w) => all.includes(w));
  };
  return [
    ...data.guides.filter((g) => hit(g.title, g.category, g.answer, (g.lists ?? []).map((l) => l.names.map((n) => n.name ?? n))))
      .map((item) => ({ kind: "guide", item })),
    ...data.buildings.filter((b) => hit(b.name, b.aliases)).map((item) => ({ kind: "building", item })),
    ...data.offices.filter((o) => hit(o.name, o.fullName ?? "", o.aliases ?? [], o.category, o.services))
      .map((item) => ({ kind: "office", item })),
    ...data.rooms.filter((r) => !r.notRoom && hit(r.name, r.kind)).map((item) => ({ kind: "room", item })),
  ];
}
