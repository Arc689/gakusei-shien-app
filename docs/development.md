# 開発のための資料（ファイル構成・データの形・よくある変更）

## よくある変更

| 変えたいもの | 直す場所 |
|---|---|
| 時限の時間 | `js/constants.js` の `PERIODS` |
| 時限の数（8限を足すなど） | `js/constants.js` の `PERIODS` と、`firestore.rules` の `period <= 7`（設定で ON/OFF したい時限は、設定の項目も足す） |
| 入力できる文字数 | `js/constants.js` の `MAX_LENGTH` と、`firestore.rules` の `isValidCourse` |
| 学期の種類 | `js/constants.js` の `TERMS` と、`firestore.rules` の `isValidTermId` |
| 前期・後期が始まる月 | `js/constants.js` の `TERM_START_MONTH`（今は前期4月・後期9月。正しい日付は大学の学年暦で確かめる） |
| 学部・学科 | `js/constants.js` の `FACULTIES` と、`firestore.rules` の `department` の一覧 |
| 関心のあること | `js/constants.js` の `INTERESTS` と、`firestore.rules` の `interests` の一覧 |
| 締切の種類 | `js/constants.js` の `ASSIGNMENT_KINDS` と、`firestore.rules` の `kind` の一覧 |
| アクセントカラー | `css/style.css` の最初にある `--accent` と `--accent-light` |
| 地図の印の位置 | `tools/map-editor.html` で動かして書き出し、`python tools/build_campus.py --map map-positions.json` |
| キャンパスマップを公開中のアプリに出すか | `js/constants.js` の `CAMPUS_MAP_PUBLIC`（今は `true`。`false` にするときは `firebase.json` の `ignore` に `images/campus/**` を足す） |
| 「キャンパス」を公開中のアプリに出すか | `js/constants.js` の `CAMPUS_PUBLIC`（今は `true`。`false` にすると、localhost で開いたときだけ出る） |
| Firebase のバージョン | `js/firebase.js` の URL にある `13.0.0`（全部） |

`firestore.rules` を変えたら、README の「セキュリティルールを反映する」をやり直してください。

## ファイル構成

### 全体

| ファイル | 役割 |
|---|---|
| `index.html` | 画面は1枚。中身を JavaScript で切り替える |
| `help.html` | 使い方ガイド（ログインしていなくても読める別のページ）。アプリの画面や動きを変えたら、ここも直す |
| `images/help/` | 使い方ガイドの画面の写真（呼び名を描きかえ、公開前のキャンパスのタブは切り取ってある）。画面を大きく変えたら撮り直す |
| `privacy.html` | プライバシーポリシー（ログインしていなくても読める別のページ）。問い合わせ先：gakuseishien.app@gmail.com。内容を変えたら「変えた日」も書きかえる |
| `css/style.css` | 見た目 |
| `js/app.js` | 起動、ログイン状態に合わせた画面の切り替え（最初の画面・学期の切り替えのお知らせも）、タブ（URL の `#home` など）による切り替え |
| `js/constants.js` | 時限の時間・曜日名・学期の一覧・文字数の上限・学部学科・関心のあることなど、決まった値 |
| `js/state.js` | ログイン中のユーザー、設定、今の学期の科目など、アプリ全体で共有する状態 |
| `js/firebase-config.js` | Firebase の設定値（各自で作る。Git に入れない） |
| `js/firebase-config.example.js` | 上のファイルの見本 |
| `js/firebase.js` | Firebase の準備。Firebase の機能はすべてここ経由で使う |
| `js/auth.js` | ログイン・ログアウト |
| `js/db.js` | Firestore（データベース）の読み書き |
| `js/views/form-parts.js` | 小窓の入力欄やボタンを作る、共通の部品 |
| `firestore.rules` | Firestore のセキュリティルール |
| `manifest.webmanifest`、`sw.js`、`js/pwa.js`、`icons/` | PWA（下の「PWA」の節を参照） |

### 画面ごと

| ファイル | 役割 |
|---|---|
| `js/views/login.js` | ログイン画面 |
| `js/views/profile-setup.js` | 最初の画面「はじめに」（プロフィールの入力。入れないと先に進めない） |
| `js/views/profile-form.js` | プロフィールの入力欄（最初の画面と設定で共通） |
| `js/profile.js` | 入学年度と日付から学期を決める計算（4月1日から前期、9月1日から後期）、学科を id から探す |
| `js/views/home.js` | ホーム（あいさつ、今日の授業、持ち物、締切が近いもの） |
| `js/views/home-attendance.js` | ホームの「今日の授業」の出席の記録のボタン（出席・欠席・遅刻・公欠。もう一度押すと消える） |
| `js/calendar.js` | 学年暦の読み込みと、その日に講義があるか・何曜日の講義か・ホームに出す一言の判断。予定の一覧（行事＋講義を行わない日＋振替）と、これからの予定 |
| `js/views/home-calendar.js` | ホームの「次の予定」の欄（予定の1行の作り方は学年暦の画面でも使う） |
| `js/views/calendar-view.js` | 学年暦の画面（`#calendar`） |
| `js/views/home-items.js` | ホームの「持ち物」の欄（チェックは localStorage に、ログインした人ごと・日付ごとに保存） |
| `js/attendance.js` | 出席の記録の数え方（種類ごとの回数、欠席の上限まであと何回か） |
| `js/views/timetable.js` | 時間割（学期の選択欄と表、集中講義の欄、成績・単位への入り口） |
| `js/views/course-dialog.js` | 科目の登録・編集・削除の小窓 |
| `js/views/attendance-editor.js` | 科目の編集画面の「出席の記録」の欄（日付ごとに直す・消す・過去の日付を足す。科目の「保存」でまとめて保存） |
| `js/views/intensive-dialog.js` | 集中講義の登録・編集・削除の小窓 |
| `js/views/course-search-dialog.js` | 「授業を探す」の小窓（授業の一覧から、そのコマの授業や集中講義を選ぶ。自分の学科・学年と、シラバスの有無で絞り込む） |
| `js/views/syllabus-dialog.js` | 「シラバスを見る」の小窓（本文がデータにないときは「準備中」と表示） |
| `js/catalog.js` | 「授業を探す」で使う授業の一覧（`data/catalog-*.json`）と、「シラバスを見る」で使う詳細（`data/syllabus/*/授業コード.json`）の読み込み |
| `js/views/grades.js` | 成績・単位の画面（合計と目標までの残り、学期ごとの一覧、時間割から取り込む） |
| `js/views/grade-dialog.js` | 成績の登録・編集・削除の小窓 |
| `js/views/assignments.js` | 締切の一覧（種類での絞り込み） |
| `js/views/assignment-dialog.js` | 締切の登録・編集・削除の小窓 |
| `js/due.js` | 締切の計算（どのグループに入るか、並べる順番、表示の文字） |
| `js/views/campus.js` | 「キャンパス」の画面のトップ（探す欄・空き教室さがしへの入り口・あなたへのおすすめ・こんなときは・建物・窓口） |
| `js/views/campus-detail.js` | 「キャンパス」の詳しいページ（こんなときは・建物・窓口・教室。地図アプリで開く） |
| `js/views/campus-free.js` | 「キャンパス」の中の、空き教室さがしの画面 |
| `js/views/campus-map.js` | キャンパスマップ（大学の地図の画像に建物の印。トップではすべて、建物のページではその建物を目立たせる） |
| `images/campus/map.jpg` | 大学のキャンパスマップの画像（2026年5月版の PDF から取り出したもの）。**2026-11-05 に大学から使う許可を得た**。出どころを必ず書く。地図が新しくなったら差し替える |
| `tools/map-editor.html` | 地図の印の位置を直す開発用のページ（http://localhost:8000/tools/map-editor.html 。印をドラッグして「位置を書き出す」） |
| `js/views/campus-parts.js` | 「キャンパス」の画面で共通に使う部品 |
| `js/campus-data.js` | 「キャンパス」のデータ（`data/campus.json`）の読み込みと、探す処理（ひらがな・カタカナ、全角・半角のちがいは無視） |
| `js/free-rooms.js` | 空き教室を数える処理（授業の一覧の曜日・時限・教室と、`data/campus.json` の教室を比べる。体育施設・屋外は出さない） |
| `js/views/board.js` | 掲示板（`#board`：一覧、`#board/post/<id>`：詳しいページと回答、`#board/reports`：管理者だけの通報の一覧） |
| `js/views/board-dialogs.js` | 掲示板の小窓（書く・直す、利用のルールへの同意、通報）。利用のルールの文もここ |
| `js/views/board-coedit.js` | 掲示板の共同編集（直せる人の欄、書き込みのページの「みんなで直す」、合言葉を入れる小窓、直した記録の小窓） |
| `js/views/settings.js` | 設定（プロフィール、土日・6限7限の表示、いつもの持ち物、目標の単位数、ログアウト、データをすべて削除） |

### データと道具

| ファイル | 役割 |
|---|---|
| `data/catalog-2026-s2.json` | 「授業を探す」で使う一覧（`tools/build_catalog.py` で作ったもの。本文・メールなし） |
| `data/syllabus/2026-s2/` | 「シラバスを見る」で使う、1科目ずつの詳細（同上。メールアドレスは伏せてある） |
| `data/timetable-2026-s2.json` | 2026年度後期の時間割（`tools/convert_timetable.py` で作ったもの。公開はしない） |
| `data/syllabus-2026-s2.json` | 集めたままのシラバス（先生のメール入り）。**Git に入れない・公開しない**。集めた人の PC にだけある |
| `data/syllabus.example.json` | シラバスのデータの見本 |
| `data/calendar-2026.json` | 2026年度の学年暦（学部生に関係する行事、講義を行わない日、講義日程の変更、学期の日付）。**今は下書き**（`"draft": true`）。型は `docs/calendar-format.md` |
| `data/campus.json` | 「キャンパス」の画面のデータ（建物・教室・窓口・こんなときは）。**今は仮のデータ**（`"draft": true`、すべて確認中） |
| `tools/convert_timetable.py` | 大学の公開している時間割の Excel を JSON に変換する |
| `tools/scrape_syllabus.py` | シラバスのサイトから科目を集める |
| `tools/check_syllabus.py` | シラバスのデータが型どおりかをチェックする |
| `tools/build_catalog.py` | シラバスと時間割を照らし合わせて、アプリ用のファイルを作る |
| `tools/make_icons.py` | 前の仮のアイコンを作る（今は使っていない） |
| `tools/build_campus.py` | 窓口の CSV から `data/campus.json` の窓口を作り直す |
| `data/src/campus-offices.csv` | メンバーが調べた窓口の一覧（元のデータ。公開はしない） |
| `docs/data.md` | データの作り方 |
| `docs/deploy.md` | 公開のしかた |
| `docs/syllabus-format.md` | シラバスのデータの型（メンバー向け） |
| `docs/syllabus-scraping-notes.md` | シラバスのサイトの調べたこと（集め方のメモ） |
| `docs/campus-format.md` | キャンパスのデータの型 |
| `docs/calendar-format.md` | 学年暦のデータの型 |
| `docs/design-brief-for-ai.md` | メンバーが AI にデザイン（色・ボタンなど）を頼むための資料 |
| `docs/layout-brief.md` | メンバーが AI にアプリ全部の画面の配置を頼むための資料（画面ごとに並んでいるもの・条件・頼む順番） |
| `docs/layout-brief-home.md` | 上のうち、ホームのくわしい資料 |

### Git に入らないフォルダ（各自の PC にだけある）

| フォルダ | 中身 |
|---|---|
| `元データ/` | 大学が公開している時間割の Excel など、元のファイル |
| `調べもの/` | メンバーが書き込む調べものの Excel（Google ドライブで共有する） |
| `受け渡し/` | Claude に見てほしいファイルを入れる場所（「受け渡し の ○○ を見て」と頼む）。使い終わったら `受け渡し/使用済み/` へ |

## データの形（Firestore）

| 場所 | 中身 |
|---|---|
| `users/{uid}` | 設定：`showSaturday`, `showSunday`, `showPeriod6`, `showPeriod7`（true / false。全学期共通）, `currentTerm`（今の学期）, `commonItems`（いつもの持ち物。1行に1つ）, `goalCredits`（目標の単位数。0〜300。ないときは124）, プロフィール：`entryYear`（入学年度か null）, `department`（学科の id：intl-culture・intl-tourism・sports-health・nursing・health-info か ""）, `nickname`（20文字まで）, `interests`（関心：study・job・abroad・license・club・life の配列）, `termPromptAsked`（「学期を切り替えますか？」を最後に聞いた学期） |
| `users/{uid}/terms/{学期}/courses/{曜日-時限}` | 科目：`name`, `day`（0=日〜6=土）, `period`（1〜7）, `room`, `teacher`, `memo`, `syllabusId`（授業コード）, `items`（持ち物。1行に1つ。同じ科目名のコマでそろえる）, `attendance`（出席の記録。`{ "2026-10-22": "present" }` の形。present 出席／absent 欠席／late 遅刻／excused 公欠）, `absenceLimit`（欠席の上限。自分で入れる回数か null）, `createdAt`, `updatedAt` |
| `users/{uid}/terms/{学期}/intensives/{自動ID}` | 集中講義：`name`, `schedule`（日程。自由に書ける）, `room`, `teacher`, `memo`, `syllabusId`, `createdAt`, `updatedAt` |
| `users/{uid}/grades/{自動ID}` | 成績・単位のメモ（学期に関係なく1つのリスト。1つの授業が1件）：`termId`（学期の ID か `other`）, `name`, `credits`（0〜20）, `status`（taking 履修中・earned 取得・failed 不可）, `gradeNote`（評価のメモ。10文字まで）, `syllabusId`, `createdAt`, `updatedAt` |
| `posts/{自動ID}` | 掲示板の書き込み（**ログインした人みんなが読める**）：`type`（question・tip・tutorial・notice）, `title`（60文字まで）, `body`（2000文字まで）, `authorUid`, `authorName`（ニックネーム）, `hidden`（管理者が隠した）, `reportCount`（通報の数。3以上で隠れる）, `likeCount`（役に立ったの数）, `solvedReplyId`（質問を書いた人が「解決」にした回答。なしは ""）, `editMode`（直せる人：owner 自分だけ・everyone みんな・invited 合言葉で選んだ人）, `editorCount`（合言葉で入った人の数。20まで）, `revision`（直した回数）, `updatedByUid`・`updatedByName`（最後に直した人）, `createdAt`, `updatedAt`。`likeCount` から `updatedByName` までは前の書き込みにはないことがある |
| `postSecrets/{postId}` | 共同編集の合言葉：`code`（まぎらわしい 0・O・1・I を使わない英大文字と数字の8文字）。読み書きできるのは書いた本人と管理者だけ |
| `postEditors/{postId_uid}` | 合言葉で入った「直す人」：`postId`, `uid`, `name`, `code`（入ったときの合言葉。ルールで postSecrets と照らし合わせる）, `createdAt`。読めるのは本人・書いた本人・管理者 |
| `postHistory/{postId_回数}` | 直した記録（1回の保存ごとに1つ。0 は最初の版）：`postId`, `revision`, `title`, `body`, `editorUid`, `editorName`, `createdAt`。読めるのは書いた本人・管理者・その回を直した本人。最新20件だけ残す |
| `replies/{自動ID}` | 掲示板の回答・コメント：`postId`, `body`（1000文字まで）, `authorUid`, `authorName`, `hidden`, `reportCount`, `createdAt`, `updatedAt` |
| `reports/{kind_targetId_uid}` | 通報（1人1回）：`kind`（post・reply）, `targetId`, `postId`, `reporterUid`, `reason`（200文字まで）, `createdAt`。読めるのは管理者と本人 |
| `likes/{kind_targetId_uid}` | 「役に立った」（1人1回）：`kind`, `targetId`, `likerUid`, `createdAt`。読めるのは本人だけ。書き込み・回答の `likeCount` と同時に増やす・減らす |
| `meta/admin` | 管理者だけが読める場所（アプリは、ここを読めるかで管理者かを見分ける。中身はなくてよい） |
| `users/{uid}/assignments/{自動ID}` | 締切（学期に関係なく1つのリスト）：`title`, `courseName`（科目名のコピー）, `courseRef`（例：`y1-s2/courses/2-1`）, `dueDate`（`YYYY-MM-DD`）, `dueTime`（`HH:MM`）, `memo`, `done`, `kind`（種類：task・exam・procedure・job・other。ないものは task）, `createdAt`, `updatedAt` |

- `{uid}` は、Firebase がログインした人ごとに付ける番号
- 学期の ID は `y学年-s学期`（例：2年後期なら `y2-s2`。s1=前期、s2=後期）
- 科目の ID は「曜日-時限」（例：月曜3限なら `1-3`）。同じ学期の同じコマに2つの科目は入らない
- `syllabusId` は、シラバスの科目番号を入れるための項目（手で登録した科目は空）

### セキュリティルールの考え方

- ログインした本人だけが、自分の `users/{uid}` 以下を読み書きできる。ほかの場所はすべて拒否（掲示板の `posts`・`replies`・`reports`・`meta` は下のとおり）
- 掲示板：読むのはログインした人。書けるのは大学のメール（`@mail.meio-u.ac.jp`、メールが確かめ済み）の人か管理者で、設定の `boardRulesAgreed` が `true` の人。
  管理者は `firestore.rules` の `isAdmin()` にメールアドレスで書いている（アプリのファイルには書かない）。管理者を変えるときは、ここを書きかえてルールを反映する
- 通報は、通報の記録（`reports`）を作るのと同時に、通報の数を「ちょうど1つ」増やすときだけ認める（1人で何回も数を増やせないように）
- 共同編集：題名・本文の保存は、`revision` をちょうど1つ増やし、同じときに `postHistory` を作るときだけ認める（記録の中身が保存後の書き込みと同じかもルールで確かめる）。
  アプリは取引（トランザクション）の中で `revision` を比べ、読み込んだあとにほかの人が直していたら保存しない。
  書いた人以外が直せるのは題名・本文だけ（種類と直せる人は書いた本人だけ）。管理者は前の版に戻すことだけできる。
  合言葉で入るときは、`postEditors` を作るのと同時に `editorCount` を1つ増やし、20人を超えないことを確かめる
- 保存できる項目・型・文字数を決めていて、それ以外のデータは保存できない
- 科目の ID（曜日-時限）と中身の曜日・時限が一致しないと保存できない
- **新しく足す項目は「あってもなくてもよい」にする**（例：`items`、`commonItems`）。
  ルールは Firebase コンソールで反映したときにすぐ切り替わるが、公開中のアプリは `firebase deploy` するまで前のままなので、
  新しい項目を「必ずある」にすると、前のアプリからの保存が断られてしまうため

## PWA（ホーム画面に追加できるアプリ）

スマホのホーム画面に「名桜ナビ」という名前で追加できます（正式な名前は「まるごと名桜ナビ」）。https で公開したページか、`localhost` で動きます。

| ファイル | 役割 |
|---|---|
| `manifest.webmanifest` | アプリの名前（name：まるごと名桜ナビ、short_name：名桜ナビ。iPhone の名前は index.html の apple-mobile-web-app-title）・アイコン・色 |
| `icons/` | アイコン（2026-11-14 からメンバーがデザインしたもの。元の絵から白いふちを除き、角の外を内側の色で塗って、各大きさに縮めた。Android 用の maskable は、絵を 80% に縮めて、まわりを同じ絵のぼかしで埋めたもの。`tools/make_icons.py` は前の仮のアイコンを作るプログラム） |
| `sw.js` | Service Worker。アプリのファイルと授業のデータをブラウザに保存しておく |
| `js/pwa.js` | Service Worker の登録と、「新しいバージョンがあります［更新］」の表示 |

- **ファイルの出し方**：ネットにつながっているときは、いつも最新のファイルを取りにいく（同時にブラウザにも保存する）。
  つながらないときや、3秒たっても返事がないときは、保存しておいたファイルを使う。
  そのため、公開し直しても古いファイルが残り続けることはない
- **Firestore のオフライン保存**も使っている（`js/firebase.js`）。電波がなくても、前に読み込んだ時間割・課題は見られる。
  オフラインのときに保存・削除しようとすると「オフラインのため保存できません」と表示する
- **気をつけること**
  - JS などのファイルを足したり消したりしたら、`sw.js` の `APP_FILES` も直す（直さなくても動くが、そのファイルはオフラインで開けない）
  - `sw.js` を書きかえたときは、`CACHE_VERSION` も上げる（例：`v1` → `v2`）。
    公開すると、利用者の画面に「新しいバージョンがあります［更新］」が出る
  - 開発中に動きがおかしいときは、`F12` →「Application」→「Service workers」で「Unregister」を押すと、Service Worker を外せる
