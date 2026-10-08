// ホーム画面
import { DAY_NAMES } from "../constants.js";

// ホーム画面を container の中に表示する
export function renderHome(container) {
  container.replaceChildren(); // 前に表示していた中身を消す

  // 今日の日付と曜日（例：10月8日（木））
  const today = new Date();
  const dateText = `${today.getMonth() + 1}月${today.getDate()}日（${DAY_NAMES[today.getDay()]}）`;

  const heading = document.createElement("p");
  heading.className = "today-date";
  heading.textContent = dateText;

  // 今日の授業の一覧は段階5で作る
  const note = document.createElement("p");
  note.className = "placeholder";
  note.textContent = "今日の授業は、段階5で表示できるようにします";

  container.append(heading, note);
}
