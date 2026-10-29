// 「授業を探す」で使う授業の一覧（data/catalog-*.json）と、
// 「シラバスを見る」で使うシラバスの詳細（data/syllabus/*/授業コード.json）を読み込む
import { CATALOG_FILES } from "./constants.js";

// 一度読み込んだデータは取っておき、2回目からは読み込まない
const cache = {};

// ファイルを読み込んで、JSON として返す（同じファイルは1回だけ読み込む）
//   notFoundMessage：ファイルがなかったときのメッセージ
function fetchJson(file, notFoundMessage) {
  if (!cache[file]) {
    cache[file] = fetch(file)
      .then((response) => {
        if (response.status === 404) throw new Error(notFoundMessage);
        if (!response.ok) throw new Error(`データを読み込めませんでした（${response.status}）`);
        return response.json();
      })
      .catch((error) => {
        delete cache[file]; // 失敗したら、次はもう一度読み込みにいく
        throw error;
      });
  }
  return cache[file];
}

// 前期・後期（"s1" / "s2"）の授業の一覧を返す
// その学期のデータがなければ null を返す
//   返す形：{ label: "2026年度 後期", courses: [ ... ] }
//   courses の1件：{ code（授業コード。ないときは ""）, name, class, teachers, type（開講区分の配列）,
//                   intensive, slots（曜日・時限と教室）, rooms（集中講義の教室）, grades, credits, remote,
//                   targets（対象の学科・学年。例：["文化2", "共通1"]。「文化2」は国際文化学科の2年以上。わからない授業は []） }
export async function loadCatalog(semester) {
  const entry = CATALOG_FILES[semester];
  if (!entry) return null;
  const data = await fetchJson(entry.catalog, "授業の一覧のファイルが見つかりません");
  return { label: data.label, courses: data.courses };
}

// 授業コードから、シラバスの詳細を返す
//   返す形：{ code, name, class, teachers, type, slots, grades, credits,
//            detail: { nameEn, capacity, office, officeHours, scheduleText, sections（本文。入っていないこともある） } }
export async function loadSyllabus(semester, code) {
  const entry = CATALOG_FILES[semester];
  if (!entry) throw new Error("この学期のシラバスのデータはまだありません");
  return fetchJson(`${entry.syllabusDir}/${code}.json`, "この授業のシラバスが見つかりません");
}
