// プロフィールの入力欄（入学年度・学部学科・ニックネーム・関心のあること）
// 最初の画面（profile-setup.js）と、設定画面で同じものを使う
import { FACULTIES, INTERESTS, MAX_NICKNAME } from "../constants.js";
import { academicYear, entryYearChoices } from "../profile.js";
import { createField, createTextInput } from "./form-parts.js";

// settings：今の設定（入っている値を最初から入れておく）
// 返す形：{ element：画面に置く部品, read()：入力された値 { entryYear, department, nickname, interests }
//          入学年度・学部学科・ニックネームのどれかが空なら、かわりに { error：メッセージ, focus：その入力欄 } }
export function createProfileForm(settings) {
  const wrap = document.createElement("div");
  wrap.className = "profile-form";

  // 入学年度（例：「2025年度（今 2年）」）
  const yearSelect = document.createElement("select");
  yearSelect.append(new Option("選んでください", ""));
  const thisYear = academicYear();
  for (const year of entryYearChoices()) {
    const grade = thisYear - year + 1;
    yearSelect.append(new Option(`${year}年度（今 ${grade}年）`, String(year)));
  }
  yearSelect.value = settings.entryYear === null ? "" : String(settings.entryYear);

  // 学部・学科（学部ごとにまとめて出す）
  const departmentSelect = document.createElement("select");
  departmentSelect.append(new Option("選んでください", ""));
  for (const faculty of FACULTIES) {
    const group = document.createElement("optgroup");
    group.label = faculty.name;
    for (const department of faculty.departments) {
      group.append(new Option(department.name, department.id));
    }
    departmentSelect.append(group);
  }
  departmentSelect.value = settings.department;

  const nicknameInput = createTextInput(settings.nickname, MAX_NICKNAME);
  nicknameInput.placeholder = "例：さくら";

  // 関心のあること（いくつでも選べる）
  const interests = document.createElement("fieldset");
  interests.className = "interest-choices";
  const legend = document.createElement("legend");
  legend.textContent = "関心のあること（いくつでも。なくてもよい）";
  interests.append(legend);
  const checks = INTERESTS.map((interest) => {
    const label = document.createElement("label");
    const check = document.createElement("input");
    check.type = "checkbox";
    check.value = interest.id;
    check.checked = settings.interests.includes(interest.id);
    label.append(check, interest.label);
    interests.append(label);
    return check;
  });

  wrap.append(
    createField("入学年度（必須）", yearSelect),
    createField("学部・学科（必須）", departmentSelect),
    createField("ニックネーム（必須。ホームのあいさつに使います）", nicknameInput),
    interests,
  );

  function read() {
    if (yearSelect.value === "") return { error: "入学年度を選んでください。", focus: yearSelect };
    if (departmentSelect.value === "") return { error: "学部・学科を選んでください。", focus: departmentSelect };
    if (nicknameInput.value.trim() === "") return { error: "ニックネームを入れてください。", focus: nicknameInput };
    return {
      entryYear: Number(yearSelect.value),
      department: departmentSelect.value,
      nickname: nicknameInput.value.trim(),
      interests: checks.filter((c) => c.checked).map((c) => c.value),
    };
  }

  return { element: wrap, read };
}
