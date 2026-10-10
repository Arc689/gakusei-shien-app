// 「授業を探す」で使う授業の一覧（data/catalog-*.json）を読み込む
import { CATALOG_FILES } from "./constants.js";

// 一度読み込んだデータは取っておき、2回目からは読み込まない
const cache = {};

// 前期・後期（"s1" / "s2"）の授業の一覧を返す
// その学期のデータがなければ null を返す
//   返す形：{ label: "2026年度 後期", courses: [ ... ] }
//   courses の1件：{ code（授業コード。ないときは ""）, name, class, teachers, type（開講区分の配列）,
//                   intensive, slots（曜日・時限と教室）, rooms（集中講義の教室）, grades, credits, remote }
export async function loadCatalog(semester) {
  const file = CATALOG_FILES[semester];
  if (!file) return null;

  if (!cache[semester]) {
    cache[semester] = fetch(file)
      .then((response) => {
        if (!response.ok) throw new Error(`授業の一覧を読み込めませんでした（${response.status}）`);
        return response.json();
      })
      .then((data) => ({ label: data.label, courses: data.courses }))
      .catch((error) => {
        delete cache[semester]; // 失敗したら、次はもう一度読み込みにいく
        throw error;
      });
  }
  return cache[semester];
}
