// 空き教室さがし：授業の一覧（data/catalog-*.json）とキャンパスのデータ（data/campus.json）から、
// 選んだ曜日・時限に「時間割上、授業が入っていない教室」を数える
//   ※ 補講・試験・集中講義・サークルや行事での使用はデータにないので、わからない
import { PERIODS } from "./constants.js";
import { normalizeText } from "./campus-data.js";

// 時刻の文字（"8:45"）を、0時からの分に直す
function toMinutes(text) {
  const [h, m] = text.split(":").map(Number);
  return h * 60 + m;
}

// 空き教室に出さない部屋の種類（campus.json の rooms[].kind）。自習する場所ではないため
const EXCLUDED_KINDS = ["体育施設", "屋外"];

// 「今」に近い曜日・時限を返す
//   授業中ならその時限（when: "now"）、休み時間や授業の前なら次の時限（when: "next"）。
//   その日の最後の時限が終わっていたら、次の日の1限（when: "next"）
//   返す形：{ day（0=日曜 〜 6=土曜）, period, when }
export function currentSlot(now = new Date()) {
  const minutes = now.getHours() * 60 + now.getMinutes();
  for (const p of PERIODS) {
    if (minutes < toMinutes(p.end)) {
      return { day: now.getDay(), period: p.period, when: minutes >= toMinutes(p.start) ? "now" : "next" };
    }
  }
  return { day: (now.getDay() + 1) % 7, period: PERIODS[0].period, when: "next" };
}

// 選んだ曜日・時限の空き教室を返す
//   courses：授業の一覧（loadCatalog の courses）、campus：キャンパスのデータ
//   返す形：{
//     classCount：その時間にある授業の数（0 なら、その時間は授業がない）
//     noRoomCount：そのうち、教室が書かれていない授業の数
//     groups：[{ building（建物。わからないときは null）, rooms：[空いている教室, ...] }, ...]
//             建物はキャンパスのデータの順。教室は階、名前の順
//     freeCount：空いている教室の数
//   }
export function findFreeRooms(courses, campus, day, period) {
  const used = new Set(); // 使われている教室の名前（そろえた文字）
  let classCount = 0;
  let noRoomCount = 0;
  for (const course of courses) {
    for (const slot of course.slots) {
      if (slot.day !== day || slot.period !== period) continue;
      classCount++;
      if (slot.rooms.length === 0) noRoomCount++;
      for (const room of slot.rooms) used.add(normalizeText(room));
    }
  }

  const free = campus.rooms
    .filter((r) => !r.notRoom && !EXCLUDED_KINDS.includes(r.kind) && !used.has(normalizeText(r.name)))
    .sort((a, b) => (a.floor ?? 99) - (b.floor ?? 99) || a.name.localeCompare(b.name, "ja"));

  // 建物ごとにまとめる（建物のわからない教室は最後）
  const groups = [];
  for (const building of [...campus.buildings, null]) {
    const id = building?.id ?? null;
    const rooms = free.filter((r) => (r.building || null) === id
      || (id === null && !campus.buildings.some((b) => b.id === r.building)));
    if (rooms.length > 0) groups.push({ building, rooms });
  }

  return { classCount, noRoomCount, groups, freeCount: free.length };
}
