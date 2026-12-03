// 「授業を探す」ダイアログ
// 授業の一覧（シラバスと大学の公開時間割を照らし合わせたもの）から、
// 指定したコマ（曜日・時限）の授業、または集中講義（曜日・時限のない授業）を一覧にして、選んでもらう
import { DAY_NAMES, COMMON_TARGET } from "../constants.js";
import { loadCatalog } from "../catalog.js";
import { state, currentGrade, currentSemester } from "../state.js";
import { findDepartment } from "../profile.js";
import { createButton } from "./form-parts.js";
import { openSyllabusDialog } from "./syllabus-dialog.js";

// ダイアログを開く
//   target：何を探すか
//     { day, period }      … そのコマ（曜日・時限）の授業
//     { intensive: true }  … 集中講義
//   onSelect：授業を選んだときに呼ぶ関数。({ course, slot }) が渡される
//     course：時間割データの授業
//     slot：そのコマの情報（教室など）。集中講義では { rooms: 集中講義の教室 }
export function openCourseSearch(target, onSelect) {
  const grade = currentGrade(); // 時間割で選んでいる学期の学年
  const department = findDepartment(state.settings.department); // プロフィールの学科（なければ null）

  const dialog = document.createElement("dialog");
  dialog.className = "course-dialog search-dialog";

  const title = document.createElement("h2");
  title.textContent = target.intensive
    ? "集中講義"
    : `${DAY_NAMES[target.day]}曜${target.period}限の授業`;

  // データの出どころ（例：2026年度 後期 の時間割より）
  const source = document.createElement("p");
  source.className = "search-source";

  // 絞り込み：キーワードと、自分の学科・学年
  const keyword = document.createElement("input");
  keyword.type = "search";
  keyword.className = "search-keyword";
  keyword.placeholder = "科目名・先生・教室で絞り込み";
  keyword.setAttribute("aria-label", "キーワードで絞り込み");

  const gradeLabel = document.createElement("label");
  gradeLabel.className = "search-grade";
  const gradeCheck = document.createElement("input");
  gradeCheck.type = "checkbox";
  gradeCheck.checked = true; // 最初は自分向けの授業だけ
  gradeLabel.append(gradeCheck, department
    ? `${department.name} ${grade}年が取れる授業だけ表示`
    : `${grade}年が取れる授業だけ表示`);

  // シラバスがある授業（授業コードがあり、「シラバス」ボタンが出る授業）だけにするか
  const syllabusLabel = document.createElement("label");
  syllabusLabel.className = "search-grade";
  const syllabusCheck = document.createElement("input");
  syllabusCheck.type = "checkbox";
  syllabusCheck.checked = true; // 最初はシラバスがある授業だけ
  syllabusLabel.append(syllabusCheck, "シラバスがある授業だけ表示");

  // 件数やお知らせを出す場所
  const status = document.createElement("p");
  status.className = "search-status";
  status.setAttribute("role", "status");
  status.textContent = "読み込み中…";

  const list = document.createElement("ul");
  list.className = "search-list";

  const closeButton = createButton("閉じる", "btn btn-outline search-close");
  closeButton.addEventListener("click", () => dialog.close());

  dialog.append(title, source, keyword, gradeLabel, syllabusLabel, status, list, closeButton);
  document.body.append(dialog);
  dialog.addEventListener("close", () => dialog.remove());
  dialog.showModal();

  // このコマにある授業（読み込んだあとに入る）
  let candidates = [];

  // 自分（プロフィールの学科と、今の学年）が取れる授業か
  //   「文化2」は「国際文化学科の2年以上が取れる」という意味。シラバスの学年（配当年次）も同じ
  //   時間割の「対象」があれば、「共通○」か「自分の学科○」で、○が今の学年以下のものがあるか
  //   「対象」がない授業（シラバスにしかない授業など）は、学年だけで決める（わからなければ出す。見落とさないため）
  function isForMe(course) {
    if (course.targets?.length > 0) {
      return course.targets.some((t) => {
        const [, who, from] = t.match(/^(\D+)(\d)$/) ?? [];
        if (!who || Number(from) > grade) return false;
        // プロフィールの学科がないときは、学年だけで決める
        return !department || who === COMMON_TARGET || who === department.target;
      });
    }
    return course.grades.length === 0 || Math.min(...course.grades) <= grade;
  }

  // 絞り込みの条件に合う授業だけを、一覧に出す
  function renderList() {
    const words = keyword.value.trim().toLowerCase().split(/\s+/).filter((w) => w !== "");
    const shown = candidates.filter(({ course, slot }) => {
      if (gradeCheck.checked && !isForMe(course)) return false;
      if (syllabusCheck.checked && !course.code) return false;
      // キーワード：全部の言葉が、科目名・クラス・時間割での名前・先生・教室・授業コード・対象のどこかに入っているか
      // 時間割での名前（ttName。シラバスと書き方がちがう授業だけ）でも見つかるようにする
      const text = [course.name, course.class, course.ttName ?? "", ...course.teachers, ...slot.rooms, course.code, ...(course.targets ?? [])]
        .join(" ").toLowerCase();
      return words.every((w) => text.includes(w));
    });

    list.replaceChildren(...shown.map(createItem));
    status.textContent = shown.length > 0
      ? `${shown.length}件`
      : "条件に合う授業がありません。チェックを外したり、キーワードを変えたりしてみてください。";
  }

  // 一覧の1行を作る
  function createItem({ course, slot }) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "search-item";

    const name = document.createElement("span");
    name.className = "search-name";
    name.textContent = course.class ? `${course.name}（${course.class}）` : course.name;

    // 先生・教室・その授業のコマ（例：月1/木1）
    const detail = document.createElement("span");
    detail.className = "search-detail";
    const slots = course.slots.map((s) => `${DAY_NAMES[s.day]}${s.period}`).join("/");
    detail.textContent = [course.teachers.join("、"), slot.rooms.join("、"), slots]
      .filter((s) => s !== "")
      .join("・");

    // 授業コードと、開講区分・対象などの印（例：「jgk0480」「集中講義」「遠隔」「対象 文化2〜・観光2〜」）
    // 対象の数字は「その学年以上」なので「〜」を付ける
    // 「週間授業」はほとんどの授業がそうなので、出さない
    const meta = document.createElement("span");
    meta.className = "search-meta";
    if (course.code) {
      const code = document.createElement("span");
      code.className = "search-code";
      code.textContent = course.code;
      meta.append(code);
    }
    const tags = course.type.filter((t) => t !== "週間授業");
    if (course.remote) tags.push("遠隔");
    if (course.targets?.length > 0) tags.push(`対象 ${course.targets.map((t) => `${t}〜`).join("・")}`);
    for (const t of tags) {
      const tag = document.createElement("span");
      tag.className = "search-tag";
      tag.textContent = t;
      meta.append(tag);
    }

    button.append(name, detail);
    if (meta.childElementCount > 0) button.append(meta);
    button.addEventListener("click", () => {
      dialog.close();
      onSelect({ course, slot });
    });
    item.append(button);

    // 授業コードがある授業には、右に「シラバス」ボタンを付ける（選ぶ前に中身を確かめられる）
    if (course.code) {
      item.className = "search-row";
      const syllabusButton = createButton("シラバス", "btn-small search-syllabus");
      syllabusButton.setAttribute("aria-label", `${name.textContent}のシラバスを見る`);
      syllabusButton.addEventListener("click", () => openSyllabusDialog(course.code));
      item.append(syllabusButton);
    }
    return item;
  }

  keyword.addEventListener("input", renderList);
  gradeCheck.addEventListener("change", renderList);
  syllabusCheck.addEventListener("change", renderList);

  // --- 授業の一覧を読み込む ---
  loadCatalog(currentSemester())
    .then((catalog) => {
      if (catalog === null) {
        status.textContent = "この学期の授業のデータはまだありません。";
        keyword.disabled = true;
        gradeCheck.disabled = true;
        syllabusCheck.disabled = true;
        return;
      }
      source.textContent = `${catalog.label} のシラバスと時間割（大学の公開データ）より`;
      // 探すものに合う授業を取り出す
      for (const course of catalog.courses) {
        if (target.intensive) {
          // 集中講義：曜日・時限がないので、教室は授業全体のもの
          if (course.intensive) candidates.push({ course, slot: { rooms: course.rooms } });
          continue;
        }
        if (course.intensive) continue;
        const slot = course.slots.find((s) => s.day === target.day && s.period === target.period);
        if (slot) candidates.push({ course, slot });
      }
      renderList();
    })
    .catch((error) => {
      status.textContent = `${error.message}。ページを読み込み直してください。`;
    });
}
