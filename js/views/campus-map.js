// キャンパスマップ（大学の地図の画像の上に、建物の印を置く）
//   ・キャンパスのトップ：すべての建物の印。押すと、その建物のページへ
//   ・建物のページ：その建物の印だけを目立たせる
//   地図の画像は大学のもの（images/campus/map.jpg）。使う許可が取れるまでは localhost でだけ出す（mapEnabled）
//   建物の位置は campus.json の buildings[].map（左からの %、上からの %）
import { CAMPUS_MAP } from "../constants.js";
import { campusHref } from "./campus-parts.js";

// data：キャンパスのデータ。current：目立たせる建物の id（なければ null ＝ すべて同じ印）
export function createCampusMap(data, current = null) {
  const wrap = document.createElement("figure");
  wrap.className = "campus-mapview";

  // 地図は横に長いので、スマホでは横にずらして見られるようにする
  const scroll = document.createElement("div");
  scroll.className = "campus-mapview-scroll";
  const inner = document.createElement("div");
  inner.className = "campus-mapview-inner";

  const img = document.createElement("img");
  img.src = CAMPUS_MAP.file;
  img.alt = "名桜大学のキャンパスマップ";
  img.width = CAMPUS_MAP.width;
  img.height = CAMPUS_MAP.height;
  inner.append(img);

  for (const b of data.buildings) {
    if (!b.map) continue;
    const pin = document.createElement("a");
    pin.className = b.id === current ? "map-pin is-current" : "map-pin";
    pin.href = campusHref.building(b.id);
    pin.style.left = `${b.map.x}%`;
    pin.style.top = `${b.map.y}%`;
    pin.setAttribute("aria-label", b.name);
    pin.title = b.name;
    inner.append(pin);
  }
  scroll.append(inner);

  const caption = document.createElement("figcaption");
  caption.append(`地図：${CAMPUS_MAP.source}。印の位置は確認中です。`);
  wrap.append(scroll, caption);

  // 建物のページでは、その建物の印が見えるところまで横にずらす（画面に置かれたあとで）
  const target = data.buildings.find((b) => b.id === current)?.map;
  if (target) {
    requestAnimationFrame(() => {
      scroll.scrollLeft = (inner.offsetWidth * target.x) / 100 - scroll.clientWidth / 2;
    });
  }
  return wrap;
}
