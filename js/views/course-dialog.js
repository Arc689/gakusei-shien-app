// 科目の登録・編集ダイアログ（画面の上に重ねて出す小窓）
import { PERIODS, DAY_NAMES, MAX_LENGTH, MAX_ABSENCE_LIMIT, DEFAULT_ABSENCE_LIMIT } from "../constants.js";
import { saveCourse, deleteCourse, dataErrorMessage } from "../db.js";
import { state, courseId, findCourse, visibleDays, visiblePeriods, normalizeItems, currentSemester } from "../state.js";
import { loadCatalog } from "../catalog.js";
import {
  createField, createTextInput, createTextArea, createButton,
  courseNameText, teachersText, roomsText,
} from "./form-parts.js";
import { openCourseSearch } from "./course-search-dialog.js";
import { openSyllabusDialog } from "./syllabus-dialog.js";
import { campusEnabled, loadCampus, matchRoom } from "../campus-data.js";
import { campusHref } from "./campus-parts.js";
import { createAttendanceEditor } from "./attendance-editor.js";

// ダイアログを開く
//   day, period：タップしたマスの曜日と時限
//   onChange：保存・削除が終わったあとに呼ぶ関数（時間割を描き直すため）
export function openCourseDialog(day, period, onChange) {
  const course = findCourse(day, period); // 登録済みならその科目、空きなら undefined
  const isEdit = course !== undefined;
  const oldId = isEdit ? courseId(day, period) : null;

  // --- ダイアログの中身を作る ---
  const dialog = document.createElement("dialog");
  dialog.className = "course-dialog";

  const form = document.createElement("form");

  const title = document.createElement("h2");
  title.textContent = isEdit ? "科目の編集" : "科目の登録";

  // 入力欄
  const nameInput = createTextInput(course?.name, MAX_LENGTH.name);
  nameInput.required = true;
  const daySelect = createDaySelect(day);
  const periodSelect = createPeriodSelect(period);
  const roomInput = createTextInput(course?.room, MAX_LENGTH.room);
  const teacherInput = createTextInput(course?.teacher, MAX_LENGTH.teacher);
  const memoInput = createTextArea(course?.memo, MAX_LENGTH.memo);
  // 持ち物（1行に1つ）。ホームの「今日の持ち物」に出る
  const itemsInput = createTextArea(course?.items, MAX_LENGTH.items);
  itemsInput.placeholder = "1行に1つ（例）\n運動靴\nタオル";
  // 欠席の上限（自分で入れる回数。空なら入れていない）。新しく足すときは、最初から目安の回数を入れておく
  const limitInput = document.createElement("input");
  limitInput.type = "number";
  limitInput.inputMode = "numeric";
  limitInput.min = "0";
  limitInput.max = String(MAX_ABSENCE_LIMIT);
  limitInput.step = "1";
  limitInput.placeholder = "例：4（空なら出さない）";
  limitInput.value = isEdit ? (course.absenceLimit ?? "") : String(DEFAULT_ABSENCE_LIMIT);
  // 出席の記録の欄（編集のときだけ）
  const attendanceEditor = isEdit ? createAttendanceEditor(course, limitInput) : null;

  // 曜日と時限は横に並べる
  const dayPeriodRow = document.createElement("div");
  dayPeriodRow.className = "field-row";
  dayPeriodRow.append(createField("曜日", daySelect), createField("時限", periodSelect));

  // エラーを出す場所
  const error = document.createElement("p");
  error.className = "error-text";
  error.setAttribute("role", "alert");

  // ボタン
  const cancelButton = createButton("キャンセル", "btn btn-outline");
  const saveButton = createButton("保存", "btn btn-primary");
  saveButton.type = "submit";
  const buttons = document.createElement("div");
  buttons.className = "dialog-buttons";
  buttons.append(cancelButton, saveButton);

  // 新しく登録するときだけ「授業を探す」ボタンを出す
  // 押すと、今選んでいる曜日・時限の授業を、大学の時間割データから探せる
  const searchButton = createButton("🔍 授業を探す", "btn btn-outline btn-search");
  let picked = null; // 「授業を探す」で選んだ授業（保存のとき、ほかのコマにも登録するかを聞くため）
  searchButton.addEventListener("click", () => {
    const target = { day: Number(daySelect.value), period: Number(periodSelect.value) };
    openCourseSearch(target, ({ course: found, slot }) => {
      picked = found;
      // 選んだ授業の内容を、入力欄に入れる（保存の前に直せる）
      nameInput.value = courseNameText(found);
      teacherInput.value = teachersText(found.teachers);
      roomInput.value = roomsText(slot.rooms);
      showRoomChoices(roomChoiceArea, slot.rooms, roomInput);
      error.textContent = "";
    });
  });

  // 教室が2つ以上ある授業（大学の時間割に、教室がいくつも書いてある授業）は、
  // 教室の欄の下に候補のボタンを出し、自分の教室を選んでもらう
  const roomChoiceArea = document.createElement("div");
  if (isEdit) {
    // 登録してある科目は、大学のデータから同じ授業を探して、候補を出す（見つからなければ出さない）
    findCatalogRooms(course, day, period)
      .then((rooms) => showRoomChoices(roomChoiceArea, rooms, roomInput))
      .catch(() => {
        // 読み込めなければ、候補を出さないだけ
      });
  }

  // 授業コードがある科目を編集するときは「シラバスを見る」ボタンを出す
  const syllabusButton = createButton("📄 シラバスを見る", "btn btn-outline btn-search");
  syllabusButton.addEventListener("click", () => openSyllabusDialog(course.syllabusId));
  const topButton = isEdit ? (course.syllabusId ? [syllabusButton] : []) : [searchButton];

  // 編集のとき、教室が「キャンパス」のデータにある教室なら「教室の場所を見る」ボタンを出す
  // （キャンパスのデータは読み込みに少し時間がかかるので、読み込めたあとで足す）
  const roomLinkArea = document.createElement("div");
  if (isEdit && course.room && campusEnabled()) {
    loadCampus()
      .then((data) => {
        const room = matchRoom(data, course.room);
        if (!room) return;
        const button = createButton("📍 教室の場所を見る", "btn-small room-link");
        button.addEventListener("click", () => {
          dialog.close();
          location.hash = campusHref.room(room.name);
        });
        roomLinkArea.append(button);
      })
      .catch(() => {
        // 読み込めなければ、ボタンを出さないだけ
      });
  }

  form.append(
    title,
    ...topButton,
    createField("科目名（必須）", nameInput),
    dayPeriodRow,
    createField("教室", roomInput),
    roomChoiceArea,
    roomLinkArea,
    createField("先生名", teacherInput),
    createField("持ち物（1行に1つ。同じ科目名のコマにもまとめて入ります）", itemsInput),
    createField(`欠席の上限（回）。新しい科目は${DEFAULT_ABSENCE_LIMIT}回から。シラバスや先生の説明を見て、ちがえば直します`, limitInput),
    ...(attendanceEditor ? [attendanceEditor.element] : []),
    createField("メモ", memoInput),
    error,
    buttons,
  );

  // 編集のときだけ削除ボタンを出す
  const deleteButton = createButton("この科目を削除", "btn btn-danger");
  if (isEdit) form.append(deleteButton);

  dialog.append(form);
  document.body.append(dialog);

  // 保存中などに、ボタンを押せなくする／戻す
  function setBusy(busy) {
    for (const b of [cancelButton, saveButton, deleteButton]) b.disabled = busy;
  }

  // --- ボタンを押したときの動き ---

  cancelButton.addEventListener("click", () => dialog.close());

  // 保存（フォームの送信）
  form.addEventListener("submit", async (event) => {
    event.preventDefault(); // ページの再読み込みを止める
    const input = {
      name: nameInput.value.trim(),
      day: Number(daySelect.value),
      period: Number(periodSelect.value),
      room: roomInput.value.trim(),
      teacher: teacherInput.value.trim(),
      memo: memoInput.value.trim(),
      // 授業コード（「シラバスを見る」で使う）。「授業を探す」で選んだときは、その授業のコード
      syllabusId: picked ? picked.code : (course?.syllabusId ?? ""),
      items: normalizeItems(itemsInput.value), // 空の行や重なりを消してそろえる
      // 出席の記録（編集のときは「出席の記録」の欄で直したもの）
      attendance: attendanceEditor ? attendanceEditor.getAttendance() : {},
      absenceLimit: limitInput.value === "" ? null : Number(limitInput.value),
    };
    if (input.name === "") {
      error.textContent = "科目名を入力してください。";
      nameInput.focus();
      return;
    }
    if (input.absenceLimit !== null
      && !(Number.isInteger(input.absenceLimit) && input.absenceLimit >= 0 && input.absenceLimit <= MAX_ABSENCE_LIMIT)) {
      error.textContent = `欠席の上限は、0〜${MAX_ABSENCE_LIMIT} の数で入れてください（入れないときは空のまま）。`;
      limitInput.focus();
      return;
    }
    // 新しく登録する科目で持ち物が空なら、同じ科目名のコマの持ち物を引き継ぐ
    // （空のまま保存して、ほかのコマの持ち物まで消してしまわないように）
    if (!isEdit && input.items === "") {
      input.items = Object.values(state.courses).find((c) => c.name === input.name && c.items)?.items ?? "";
    }

    // 「授業を探す」で選んだ授業に、ほかのコマ（週2回目や、続けての2コマ目）があれば、
    // まとめて登録するかを聞く
    const otherSlots = otherSlotsOf(picked, input.day, input.period);
    const addOthers = otherSlots.length > 0 && confirm(
      `この授業は ${slotsText(otherSlots)} にもあります。\nまとめて登録しますか？\n`
      + `（「キャンセル」を押すと、${slotsText([input])} だけ登録します）`,
    );

    setBusy(true);
    error.textContent = "";
    try {
      const newId = await saveCourse(state.user.uid, state.settings.currentTerm, oldId, input);
      // アプリの中の科目一覧も更新する（もう一度読み込まなくてよいように）
      if (oldId !== null) delete state.courses[oldId];
      state.courses[newId] = input;
    } catch (e) {
      error.textContent = dataErrorMessage(e);
      setBusy(false);
      return;
    }

    if (addOthers) {
      await saveOtherSlots(input, otherSlots);
    }
    // 同じ科目名のほかのコマにも、持ち物をそろえる
    await syncItems(input.name, input.items);
    dialog.close();
    onChange();
  });

  // 削除
  deleteButton.addEventListener("click", async () => {
    if (!confirm(`「${course.name}」を削除しますか？`)) return;
    setBusy(true);
    error.textContent = "";
    try {
      await deleteCourse(state.user.uid, state.settings.currentTerm, oldId);
      delete state.courses[oldId];
      dialog.close();
      onChange();
    } catch (e) {
      error.textContent = dataErrorMessage(e);
      setBusy(false);
    }
  });

  // 閉じたら（Esc キーを含む）、ダイアログを消す
  dialog.addEventListener("close", () => dialog.remove());

  // モーダル（後ろの画面を操作できない状態）で開く
  dialog.showModal();
}

// ===== 持ち物を、同じ科目名のコマにそろえる =====

// 今の学期で、科目名が name の科目のうち、持ち物が items と違うものを書きかえる
// （例：月1のフランス語II で持ち物を登録したら、木1のフランス語II にも同じ持ち物が入る）
async function syncItems(name, items) {
  const targets = Object.entries(state.courses)
    .filter(([, c]) => c.name === name && (c.items ?? "") !== items);
  for (const [id, c] of targets) {
    const updated = { ...c, items };
    try {
      await saveCourse(state.user.uid, state.settings.currentTerm, id, updated);
      state.courses[id] = updated;
    } catch (e) {
      alert(`${slotsText([c])} の「${name}」に、持ち物をそろえられませんでした。${dataErrorMessage(e)}`);
      return;
    }
  }
}

// ===== 「授業を探す」で選んだ授業を、ほかのコマにも登録する =====

// 選んだ授業の、今登録するコマ以外のコマを返す
// （今登録するコマが、その授業のコマでないとき＝曜日・時限を変えたときは、何も返さない）
function otherSlotsOf(found, day, period) {
  if (!found) return [];
  const isSame = (s) => s.day === day && s.period === period;
  if (!found.slots.some(isSame)) return [];
  return found.slots.filter((s) => !isSame(s));
}

// コマの一覧を文字にする（例：「木曜5限・金曜1限」）
function slotsText(slots) {
  return slots.map((s) => `${DAY_NAMES[s.day]}曜${s.period}限`).join("・");
}

// ほかのコマにも登録する。教室はそのコマのものにする
//   ただし、選んだ教室（候補のボタンで選んだ1部屋）がそのコマの教室にもあれば、同じ教室にする
// すでに科目が入っているコマには登録せず、最後にまとめて知らせる
async function saveOtherSlots(input, slots) {
  const skipped = [];
  for (const s of slots) {
    const course = {
      ...input,
      day: s.day,
      period: s.period,
      room: s.rooms.includes(input.room) ? input.room : roomsText(s.rooms),
      attendance: {}, // 出席の記録はコマごとなので、新しいコマは空から
    };
    try {
      const id = await saveCourse(state.user.uid, state.settings.currentTerm, null, course);
      state.courses[id] = course;
    } catch (e) {
      if (e.code !== "slot-taken") {
        alert(`${slotsText([s])} の登録に失敗しました。${dataErrorMessage(e)}`);
        return;
      }
      skipped.push(s);
    }
  }
  if (skipped.length > 0) {
    alert(`${slotsText(skipped)} には、すでに科目が登録されているので、登録しませんでした。`);
  }
}

// ===== 教室の候補（教室がいくつもある授業で、自分の教室を選ぶ） =====

// 教室の候補のボタンを area に出す。押すと、その教室だけを教室の欄に入れる
//   rooms：大学の時間割にある、そのコマの教室の一覧。2つ以上なら出す。1つなら、教室の欄が空のときだけ出す
function showRoomChoices(area, rooms, roomInput) {
  area.replaceChildren();
  area.className = "room-choices";
  // 教室が1つだけなら、教室の欄が空のときだけ出す（前に教室が入らないまま登録した科目に、入れ直せるように）
  if (!rooms || rooms.length === 0 || (rooms.length === 1 && roomInput.value.trim() !== "")) return;
  const note = document.createElement("p");
  note.className = "room-choices-note";
  note.textContent = rooms.length === 1
    ? "大学の時間割には、次の教室が書いてあります。押すと教室の欄に入ります。"
    : `大学の時間割には、教室が${rooms.length}つ書いてあります。どれが自分の教室か、シラバスや先生の説明で確かめて押してください。`;
  const list = document.createElement("div");
  list.className = "room-choices-list";
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", "教室の候補");
  const buttons = rooms.map((room) => {
    const button = createButton(room, "btn-small");
    button.addEventListener("click", () => {
      roomInput.value = room.slice(0, MAX_LENGTH.room);
      // 入力欄を変えたことを知らせる（小窓を閉じる前に「閉じますか？」と聞くため。js/dialog-close.js）
      roomInput.dispatchEvent(new Event("input", { bubbles: true }));
      update();
    });
    return button;
  });
  // 今の教室の欄と同じ候補は、押してある見た目にする
  const update = () => {
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(roomInput.value === rooms[i])));
  };
  roomInput.addEventListener("input", update);
  update();
  list.append(...buttons);
  area.append(note, list);
}

// 登録してある科目と同じ授業を大学のデータから探し、そのコマの教室の一覧を返す（見つからなければ []）
//   授業コードがあれば授業コードで、なければ科目名（「授業を探す」で入る形）で探す
//   科目名は、時間割での名前（ttName。シラバスと書き方がちがう授業だけにある）とも比べる
//   （前に、時間割にしかなかった形の名前で登録した科目のため）
async function findCatalogRooms(course, day, period) {
  const catalog = await loadCatalog(currentSemester());
  if (!catalog) return [];
  const slotOf = (c) => c.slots.find((s) => s.day === day && s.period === period);
  const found = course.syllabusId
    ? catalog.courses.find((c) => c.code === course.syllabusId && slotOf(c))
    : catalog.courses.find((c) => !c.intensive && slotOf(c)
      && (courseNameText(c) === course.name || c.ttName?.slice(0, MAX_LENGTH.name) === course.name));
  return found ? slotOf(found).rooms : [];
}

// ===== 部品を作る関数 =====

// 曜日の選択欄（表示中の曜日。表示OFFの土日でも、今の曜日なら選べるようにする）
function createDaySelect(selectedDay) {
  const select = document.createElement("select");
  const days = visibleDays();
  if (!days.includes(selectedDay)) days.push(selectedDay);
  for (const day of days) {
    select.append(new Option(`${DAY_NAMES[day]}曜日`, day, false, day === selectedDay));
  }
  return select;
}

// 時限の選択欄（例：「1限（8:45〜10:15）」）
// 表示中の時限。表示OFFの6限・7限でも、今の時限なら選べるようにする
function createPeriodSelect(selectedPeriod) {
  const select = document.createElement("select");
  const periods = PERIODS.filter(
    (p) => visiblePeriods().includes(p) || p.period === selectedPeriod,
  );
  for (const p of periods) {
    const text = `${p.period}限（${p.start}〜${p.end}）`;
    select.append(new Option(text, p.period, false, p.period === selectedPeriod));
  }
  return select;
}
