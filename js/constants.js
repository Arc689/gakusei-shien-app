// アプリ全体で使う「決まった値」をまとめるファイル
// 時限の時間などを変えたいときは、このファイルだけを直せばよい

// 時限ごとの時間（開始・終了）
// settingKey がある時限は、設定で表示のON/OFFを選べる（その設定の項目名）
// ※ 時限の数を増やすときは、firestore.rules の「period <= 7」も直す
export const PERIODS = [
  { period: 1, start: "8:45", end: "10:15" },
  { period: 2, start: "10:30", end: "12:00" },
  { period: 3, start: "13:00", end: "14:30" },
  { period: 4, start: "14:45", end: "16:15" },
  { period: 5, start: "16:30", end: "18:00" },
  { period: 6, start: "18:15", end: "19:45", settingKey: "showPeriod6" },
  { period: 7, start: "20:00", end: "21:30", settingKey: "showPeriod7" },
];

// 曜日の名前。番号は JavaScript の Date.getDay() と同じ（0=日曜 〜 6=土曜）
export const DAY_NAMES = ["日", "月", "火", "水", "木", "金", "土"];

// 曜日の番号
export const SUNDAY = 0;
export const SATURDAY = 6;

// いつも表示する曜日（月〜金）
export const WEEKDAYS = [1, 2, 3, 4, 5];

// 学期の一覧（1年前期 〜 4年後期 の8つ）
// id は保存場所の名前に使う（例：2年後期 → "y2-s2"）。s1=前期、s2=後期
// ※ firestore.rules にも同じ形（y1〜y4、s1〜s2）を書いている。変えるときは両方直す
export const TERMS = [];
for (const grade of [1, 2, 3, 4]) {
  TERMS.push({ id: `y${grade}-s1`, label: `${grade}年 前期` });
  TERMS.push({ id: `y${grade}-s2`, label: `${grade}年 後期` });
}

// 初めて使う人の学期
export const DEFAULT_TERM = "y1-s1";

// 「授業を探す」「シラバスを見る」で使うファイル（tools/build_catalog.py で作ったもの）
// 前期（s1）・後期（s2）ごとに書く。学年に関係なく、同じファイルを使う
//   catalog：授業の一覧（シラバスと大学の公開時間割を照らし合わせたもの）
//   syllabusDir：シラバスの詳細が1科目1ファイルで入っているフォルダ（ファイル名は「授業コード.json」）
// 新しい年度のデータを作ったら、ここを書きかえる
export const CATALOG_FILES = {
  s2: { catalog: "data/catalog-2026-s2.json", syllabusDir: "data/syllabus/2026-s2" },
};

// 学年暦のファイル（年度ごと。型は docs/calendar-format.md）
// 新しい年度の学年暦を作ったら、ここに足す。その年度のファイルがなければ、学年暦なし（曜日だけ）で動く
export const CALENDAR_FILES = {
  2026: "data/calendar-2026.json",
};

// 「キャンパス」の画面（data/campus.json）を、公開中のアプリにも出すか
//   false：localhost（自分の PC）で開いたときだけ、下のタブに「キャンパス」を出す
//   true ：どこで開いても出す
// 2026-11-05 に公開した（データはまだ確認中のものが多い。campus.json の draft が true のあいだは、
// 画面の上に「まだチームで確かめているところです」と出る）
export const CAMPUS_PUBLIC = true;
export const CAMPUS_FILE = "data/campus.json";

// キャンパスマップ（大学の地図の画像に、建物の印を置く）を、公開中のアプリにも出すか
//   false：localhost（自分の PC）で開いたときだけ出す
//   true ：どこで開いても出す（false にするときは、firebase.json の ignore に "images/campus/**" も足す）
// 2026-11-05 に大学から地図を使う許可が取れたので、true にした
export const CAMPUS_MAP_PUBLIC = true;
export const CAMPUS_MAP = {
  file: "images/campus/map.jpg",
  width: 1600,
  height: 1248,
  source: "名桜大学 キャンパスマップ（2026年5月版）",
};

// 大学のシラバス照会のページ（アプリにない情報は、ここで見てもらう）
export const SYLLABUS_SITE_URL = "https://mup.meio-u.ac.jp/uprx/up/pk/pky001/Pky00101.xhtml?guestlogin=Kmh006";

// 締切（課題など）の種類
//   id：保存するときの名前（firestore.rules にも同じものを書いている。変えるときは両方直す）
//   label：登録画面で選ぶときの名前、short：一覧の印に出す短い名前
export const ASSIGNMENT_KINDS = [
  { id: "task", label: "課題", short: "課題" },
  { id: "exam", label: "小テスト・試験", short: "試験" },
  { id: "procedure", label: "手続き（奨学金・履修登録など）", short: "手続き" },
  { id: "job", label: "就活（説明会・ES・面接など）", short: "就活" },
  { id: "other", label: "その他", short: "その他" },
];

// 種類がないとき（種類を付ける前に登録したもの）は「課題」として扱う
export const DEFAULT_ASSIGNMENT_KIND = "task";

// 科目・集中講義・課題の各項目の最大文字数
// ※ firestore.rules にも同じ数字を書いている。変えるときは両方直す
// 出席の記録の種類（科目の attendance に、日付ごとに id を保存する）
//   公欠：就活・教育実習・忌引などで、欠席に数えない休み
//   ※ firestore.rules では中身までは確かめていない（日付の数だけ確かめる）
export const ATTENDANCE_STATUSES = [
  { id: "present", label: "出席" },
  { id: "absent", label: "欠席" },
  { id: "late", label: "遅刻" },
  { id: "excused", label: "公欠" },
];

// 欠席の上限（科目ごとに自分で入れる回数）の最大。firestore.rules と合わせている
export const MAX_ABSENCE_LIMIT = 99;

// 新しく科目を足すとき、欠席の上限に最初から入れておく回数（自分で変えられる。すでにある科目は変えない）
//   チームで決めた目安。本当の上限は授業ごとにちがうので、シラバスや先生の説明を見て直してもらう
export const DEFAULT_ABSENCE_LIMIT = 4;

// ===== プロフィール（最初のログインで入れてもらう） =====

// 学部・学科（設定の department に、学科の id を保存する）
//   ※ firestore.rules の学科の id と合わせている。変えるときは両方直す
//   target：大学の時間割の「対象」での書き方（例：「文化2」＝国際文化学科の2年以上が取れる）。「授業を探す」で使う
export const FACULTIES = [
  {
    id: "intl",
    name: "国際学部",
    departments: [
      { id: "intl-culture", name: "国際文化学科", target: "文化" },
      { id: "intl-tourism", name: "国際観光産業学科", target: "観光" },
    ],
  },
  {
    id: "health",
    name: "人間健康学部",
    departments: [
      { id: "sports-health", name: "スポーツ健康学科", target: "スポ健" },
      { id: "nursing", name: "看護学科", target: "看護" },
      { id: "health-info", name: "健康情報学科", target: "健情" },
    ],
  },
];

// 時間割の「対象」で、全学科向けの授業の書き方（例：「共通1」＝全学科の1年以上が取れる）
//   ※「学群」（2024年度になくなった国際学群の学生向け）は、どの学科の「自分向け」にも入れない
export const COMMON_TARGET = "共通";

// 関心のあること（設定の interests に、いくつでも id を保存する）。firestore.rules と合わせている
export const INTERESTS = [
  { id: "study", label: "授業・単位" },
  { id: "job", label: "就活" },
  { id: "abroad", label: "留学" },
  { id: "license", label: "資格" },
  { id: "club", label: "サークル・イベント" },
  { id: "life", label: "生活" },
];

// 入学年度として選べる範囲（今年から何年前まで）。4年より長く在学する人もいるので、少し広めにする
export const ENTRY_YEAR_RANGE = 8;

// 前期・後期が始まる月（日はどちらも1日）。正しい日付は大学の学年暦で確かめる
export const TERM_START_MONTH = { s1: 4, s2: 9 };

export const MAX_NICKNAME = 20;

// ===== 掲示板 =====

// 書き込みの種類（posts の type）。※ firestore.rules と合わせている
export const BOARD_TYPES = [
  { id: "question", label: "質問" },
  { id: "tip", label: "先輩のコツ" },
  { id: "tutorial", label: "チュートリアル" },
  { id: "notice", label: "お知らせ" },
];

// 文字数の上限。※ firestore.rules と合わせている
export const BOARD_LIMITS = { title: 60, body: 2000, reply: 1000, reason: 200 };

// 何人が通報したら、いったん隠すか
export const BOARD_HIDE_REPORTS = 3;

// 書き込めるメールアドレスのドメイン（大学のメール）。管理者は、ほかのメールでも書き込める
// ※ firestore.rules と合わせている
export const BOARD_STUDENT_DOMAIN = "mail.meio-u.ac.jp";

// 一覧で一度に読み込む書き込みの数
export const BOARD_PAGE_SIZE = 50;

// 共同編集：直せる人（posts の editMode）。※ firestore.rules と合わせている
export const BOARD_EDIT_MODES = [
  { id: "owner", label: "自分だけ" },
  { id: "everyone", label: "みんな" },
  { id: "invited", label: "選んだ人だけ（合言葉）" },
];

// 共同編集：合言葉で入れる人数・残す記録の数・合言葉の文字（まぎらわしい 0・O・1・I を使わない）と長さ
// ※ firestore.rules と合わせている
export const BOARD_MAX_EDITORS = 20;
export const BOARD_HISTORY_LIMIT = 20;
export const BOARD_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const BOARD_CODE_LENGTH = 8;

// 成績・単位のメモ（成績の一覧の status に保存する id）
//   単位の合計に数えるのは「取得」だけ
export const GRADE_STATUSES = [
  { id: "taking", label: "履修中" },
  { id: "earned", label: "取得" },
  { id: "failed", label: "不可" },
];

// 時間割にない単位（編入・認定など）を入れる「学期」の id
export const OTHER_TERM = { id: "other", label: "その他（認定など）" };

// 1つの授業の単位数の最大と、目標の単位数の最大・初期値。firestore.rules と合わせている
export const MAX_CREDITS = 20;
export const MAX_GOAL_CREDITS = 300;
export const DEFAULT_GOAL_CREDITS = 124;

export const MAX_LENGTH = {
  name: 50,
  room: 50,
  teacher: 50,
  memo: 500,
  schedule: 100, // 集中講義の日程
  assignmentTitle: 100, // 課題名
  items: 300, // 持ち物（1行に1つ。授業ごとの持ち物と、いつもの持ち物）
  gradeNote: 10, // 成績の評価のメモ（例：A、優）
};
