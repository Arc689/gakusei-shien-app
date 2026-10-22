// 「キャンパス」の中の、空き教室さがし（#campus/free）
//   曜日と時限を選ぶと、時間割上、授業が入っていない教室を建物ごとに出す
import { DAY_NAMES, PERIODS } from "../constants.js";
import { state } from "../state.js";
import { loadCatalog } from "../catalog.js";
import { currentSlot, findFreeRooms } from "../free-rooms.js";
import { campusHref, createList, createLinkItem, note } from "./campus-parts.js";
import { title, backLink } from "./campus-detail.js";

// 曜日の並び（月曜から）
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

// 自習に使えるか（data/campus.json の study）の短い表示
const STUDY_SHORT = {
  ok: "自習OK",
  ng: "自習NG",
  reserve: "予約が必要",
  unknown: "自習できるかは確認中",
};

// 選んでいる曜日・時限（ほかのタブに移って戻ってきても、そのままにする）。null なら「今」
let selected = null;

// 空き教室さがしを container の中に表示する（campus：キャンパスのデータ）
export function renderFreeRooms(container, campus) {
  container.append(backLink(), title("空き教室さがし", true));

  const body = document.createElement("div");
  body.append(note("読み込み中…"));
  container.append(body, backLink());

  // 今の学期（例：「y2-s2」→「s2」）の授業の一覧を読み込む
  const semester = state.settings.currentTerm.split("-")[1];
  loadCatalog(semester)
    .then((catalog) => {
      body.replaceChildren();
      if (!catalog) {
        body.append(note("この学期の時間割のデータはまだないため、空き教室をさがせません。"));
        return;
      }
      const rerender = () => {
        body.replaceChildren();
        renderBody(body, campus, catalog, rerender);
      };
      rerender();
    })
    .catch((error) => {
      body.replaceChildren(note(`${error.message}。ページを読み込み直してください。`));
    });
}

// 選ぶボタンと、空き教室の一覧
function renderBody(body, campus, catalog, rerender) {
  const now = currentSlot();
  const slot = selected ?? now;
  const isNow = !selected || (selected.day === now.day && selected.period === now.period);

  // 曜日のボタン
  body.append(createChoices("曜日", DAY_ORDER.map((day) => ({
    label: DAY_NAMES[day],
    pressed: day === slot.day,
    onClick: () => { selected = { day, period: slot.period }; rerender(); },
  }))));

  // 時限のボタン
  body.append(createChoices("時限", PERIODS.map((p) => ({
    label: `${p.period}限`,
    pressed: p.period === slot.period,
    onClick: () => { selected = { day: slot.day, period: p.period }; rerender(); },
  }))));

  // 今選んでいる時間（例：「木曜 3限（13:00〜14:30）・今の授業時間」）と、「今にもどす」
  const p = PERIODS.find((x) => x.period === slot.period);
  const heading = document.createElement("div");
  heading.className = "free-heading";
  const label = document.createElement("strong");
  const whenText = isNow ? (now.when === "now" ? "・今の授業時間" : "・次の授業時間") : "";
  label.textContent = `${DAY_NAMES[slot.day]}曜 ${slot.period}限（${p.start}〜${p.end}）${whenText}`;
  heading.append(label);
  if (!isNow) {
    const back = document.createElement("button");
    back.type = "button";
    back.className = "btn-small";
    back.textContent = "今にもどす";
    back.addEventListener("click", () => { selected = null; rerender(); });
    heading.append(back);
  }
  body.append(heading);

  const result = findFreeRooms(catalog.courses, campus, slot.day, slot.period);

  // 授業のない時間（土日・夜など）
  if (result.classCount === 0) {
    body.append(note("この時間は授業がないので、時間割上はすべて空いています（建物が開いているかは確認できません）。"));
    return;
  }

  // 注意書き（わかること・わからないこと）
  const caution = document.createElement("p");
  caution.className = "campus-draft";
  caution.textContent = `${catalog.label}の時間割で、この時間に授業が入っていない教室です。`
    + "補講・試験・集中講義・行事などで使われていたり、鍵がかかっていたりすることがあります。";
  if (result.noRoomCount > 0) {
    caution.textContent += `この時間の授業のうち${result.noRoomCount}件は教室が書かれていないため、その教室も空いているように見えます。`;
  }
  body.append(caution, note(`授業 ${result.classCount}件・空いている教室 ${result.freeCount}`));

  // 建物ごとの一覧
  for (const group of result.groups) {
    const h3 = document.createElement("h3");
    h3.className = "campus-category";
    h3.textContent = group.building?.name ?? "建物は確認中";
    const items = group.rooms.map((room) => {
      const detail = [room.floor ? `${room.floor}階` : "", room.kind, STUDY_SHORT[room.study] ?? ""]
        .filter((s) => s).join("・");
      return createLinkItem(campusHref.room(room.name), room.name, detail, room.verified);
    });
    body.append(h3, createList(items));
  }
}

// 横に並んだ選ぶボタン（締切の絞り込みと同じ見た目）
//   choices：[{ label, pressed, onClick }, ...]
function createChoices(groupLabel, choices) {
  const bar = document.createElement("div");
  bar.className = "kind-filter";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", groupLabel);
  for (const choice of choices) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = choice.label;
    button.setAttribute("aria-pressed", String(choice.pressed));
    button.addEventListener("click", choice.onClick);
    bar.append(button);
  }
  return bar;
}
