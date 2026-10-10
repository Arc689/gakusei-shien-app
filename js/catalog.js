// 「授業を探す」で使う、大学の時間割データ（data/timetable-*.json）を読み込む
import { CATALOG_FILES } from "./constants.js";

// 一度読み込んだデータは取っておき、2回目からは読み込まない
const cache = {};

// 前期・後期（"s1" / "s2"）の時間割データを返す
// その学期のデータがなければ null を返す
//   返す形：{ label: "2026年度 後期", courses: [ ... ] }
export async function loadCatalog(semester) {
  const entry = CATALOG_FILES[semester];
  if (!entry) return null;

  if (!cache[semester]) {
    cache[semester] = fetch(entry.file)
      .then((response) => {
        if (!response.ok) throw new Error(`時間割データを読み込めませんでした（${response.status}）`);
        return response.json();
      })
      .then((data) => ({ label: entry.label, courses: data.courses }))
      .catch((error) => {
        delete cache[semester]; // 失敗したら、次はもう一度読み込みにいく
        throw error;
      });
  }
  return cache[semester];
}
