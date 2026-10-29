# 授業支援アプリ

大学の在学生向けの授業支援ウェブアプリです。
HTML / CSS / JavaScript だけで作っていて、ビルド（変換の作業）は必要ありません。
ログインとデータの保存には Firebase（Authentication と Firestore）を使います。

## できること

| 画面 | 内容 |
|---|---|
| ログイン | Google アカウントでログイン。ログイン後はホームへ移動（プロフィールを入れていない人は、先に「はじめに」の画面で入学年度・学部学科〔必須〕とニックネーム・関心のあること〔なくてもよい〕を入れる。入学年度から今の学期が決まる）。ログイン画面と設定画面から、プライバシーポリシー（`privacy.html`）を読める |
| ホーム | 今日の授業を時限の順に表示（時限と時間・科目名・教室）。授業ごとに出席・欠席・遅刻・公欠のボタンで今日の出席を記録でき、これまでの回数と、欠席の上限まであと何回かも出る。授業がない日は「今日の授業はありません」。その下に「持ち物」（今日／明日を切り替え。授業ごとの持ち物といつもの持ち物をまとめて出し、チェックできる。チェックはその端末だけに日付ごとに保存）、「締切が近いもの」（期限切れ・今日・明日の未完了のもの） |
| 時間割 | 縦が時限・横が曜日の表。空きマスをタップして登録、登録済みのマスをタップして編集・削除。上の選択欄で学期（1年前期〜4年後期）を切り替え。表の下に、曜日・時限のない「集中講義」の欄。登録画面の「授業を探す」で、大学のシラバスと時間割から授業を選べる（科目名・先生・教室・授業コードが入る）。授業コードのある科目は「シラバスを見る」で本文などを表示。編集画面で欠席の上限（自分で入れる回数）と、出席の記録（日付ごとに直す・消す・過去の日付を足す）を扱える。いちばん下の「📊 成績・単位」から成績の画面へ |
| 成績・単位（時間割の下から） | 取れた単位の合計と、目標（設定で変えられる。初期は124）までの残り。学期ごとに、科目名・単位数・状態（履修中・取得・不可）・評価のメモを登録・編集・削除。「時間割から取り込む」で、今の学期の科目と集中講義を「履修中」としてまとめて入れる（同じ科目名のコマは1つに。単位数は授業の一覧から。わからないものは2単位）。時間割にない単位は「その他（認定など）」に入れる |
| 締切（もとの「課題」） | 課題・小テスト/試験・手続き・就活・その他の締切の登録・編集・削除（種類の印つき）。上のボタンで種類ごとに絞り込める。未完了のものを締切の近い順に、「期限切れ」「今日」「明日」「1週間以内」「それ以降」「締切なし」に分けて表示。左のチェックで完了にすると、下の「完了済み」（押すと開く）に移る |
| キャンパス（作成中） | 探す欄・こんなときは・建物・窓口と、それぞれの詳しいページ（建物の教室は階ごと、地図アプリで開く、窓口の電話）と、空き教室さがし（曜日・時限を選ぶと、時間割上、授業の入っていない教室が建物ごとに出る）。ホームの教室名と、科目の編集画面の「教室の場所を見る」から、教室のページへ移れる。**今は仮のデータで、localhost で開いたときだけタブが出る** |
| 設定（右上の歯車） | 土曜・日曜、6限・7限の表示 ON/OFF（初期はすべて OFF）、いつもの持ち物（1行に1つ。「保存」で保存）、目標の単位数、ログアウト、データをすべて削除（全学期の時間割・集中講義・課題・成績・設定と、Firebase のログインの記録） |

## 必要なもの

- ブラウザ（Chrome、Edge、Safari など）
- Python（ローカルの簡易サーバーを動かすため）
- Git
- Firebase プロジェクト（チームで1つ。持ち主がメンバーを招待する）

## 最初の準備

### 1. Firebase の設定値を入れる

1. `js/firebase-config.example.js` をコピーして、名前を `js/firebase-config.js` に変える
2. Firebase コンソール →「プロジェクトの設定」（歯車）→「全般」→ 下の「マイアプリ」→「SDK の設定と構成」で「構成」を選ぶ
3. 出てきた `firebaseConfig` の値を、`js/firebase-config.js` の `""` の中に入れる
   - 1行目の `export const firebaseConfig = {` は消さない

`js/firebase-config.js` は `.gitignore` に書いてあるので、Git には入りません。

### 2. セキュリティルールを反映する（`firestore.rules` を変えたときも毎回）

1. `firestore.rules` の中身を全部コピーする
2. Firebase コンソール →「Firestore Database」→「ルール」タブ
3. 中身を全部置きかえて「公開」を押す

反映していないと、ログイン後に「データを読み書きする権限がありません」と表示されます。

## ローカルで動かす方法

JavaScript の import / export を使っているので、ファイルをダブルクリックで開くと動きません。
簡易サーバーを起動して、ブラウザで開いてください。

1. このフォルダでターミナル（PowerShell）を開く
2. 次のコマンドを実行する

   ```
   python -m http.server 8000
   ```

3. ブラウザで http://localhost:8000 を開く
   - `127.0.0.1` ではなく `localhost` で開く（Firebase の「承認済みドメイン」に入っているのは `localhost` のため）
   - スマホの見た目で確認するには、`F12` で開発者ツールを開き、`Ctrl + Shift + M`
4. 終わるときは、ターミナルで `Ctrl + C` を押す

## よくある変更

| 変えたいもの | 直す場所 |
|---|---|
| 時限の時間 | `js/constants.js` の `PERIODS` |
| 時限の数（8限を足すなど） | `js/constants.js` の `PERIODS` と、`firestore.rules` の `period <= 7`（設定で ON/OFF したい時限は、設定の項目も足す） |
| 入力できる文字数 | `js/constants.js` の `MAX_LENGTH` と、`firestore.rules` の `isValidCourse` |
| 学期の種類 | `js/constants.js` の `TERMS` と、`firestore.rules` の `isValidTermId` |
| アクセントカラー | `css/style.css` の最初にある `--accent` と `--accent-light` |
| 「キャンパス」を公開中のアプリにも出す | `js/constants.js` の `CAMPUS_PUBLIC` を `true` にする（`false` のあいだは、localhost で開いたときだけ出る） |
| Firebase のバージョン | `js/firebase.js` の URL にある `13.0.0`（全部） |

`firestore.rules` を変えたら、上の「セキュリティルールを反映する」をやり直してください。

## 時間割データ（大学の公開 Excel）を作り直す

大学のホームページで公開されている時間割の Excel から、`data/timetable-{年度}-{学期}.json` を作ります。
学期が変わったときや、大学が Excel を更新したときに行います（Python と openpyxl が必要）。

1. 大学のホームページから時間割の Excel をダウンロードし、`教室/` に置く（`教室/` は Git に入らない）
2. 次を実行する（ファイル名・更新日は、そのときのものに変える）

   ```
   python tools/convert_timetable.py 教室/【R8年度後学期時間割】.xlsx data/timetable-2026-s2.json --source-updated 2026-10-07
   ```

3. 「確認してほしいこと」が出たら、元の Excel を見て確認する
   - 「同時履修時限と合いません」は、元の Excel の書き方のゆれや誤りで出ることが多い。
     実際の行（曜日・時限・教室）のほうを正しいものとして使っている
   - 名前全体がかっこで囲まれた行（例：`(教務課:会議)`）は、授業ではない教室の予約として除いている
4. 下の「アプリ用のファイルを作る」も行う（アプリの「授業を探す」は、そこで作る `data/catalog-*.json` を使う）
   新しい年度・学期のファイルを作ったら、`js/constants.js` の `CATALOG_FILES` を書きかえる（前期は `s1`、後期は `s2`）

## シラバスのデータを作る

大学のシラバス（授業計画）の「シラバス照会」から科目の一覧と詳細を集めて、
`data/syllabus-{年度}-{学期}.json` を作ります（型は `docs/syllabus-format.md`）。
プログラムは `tools/scrape_syllabus.py` です。

シラバスのサイトは、ボタンを押すと画面の一部だけを裏の通信で書き換える仕組み（JSF / PrimeFaces）なので、
URL を開くだけではデータが取れません。そこで **Playwright**（Python から本物のブラウザを自動で動かす道具）を使い、
人と同じように「検索」や科目名のリンクを押して集めます。

### 準備（最初の1回だけ）

```
pip install playwright
python -m playwright install chromium
```

- 1行目：Playwright 本体（Python のパッケージ）を入れる
- 2行目：Playwright が動かす専用のブラウザ（Chromium）をダウンロードする。入れたあとの大きさは、合わせて 700MB ほど（2026年10月、Playwright 1.63 で確認）
- すでに入っているかは `python -m playwright --version` で確かめられる

### 動かし方

このフォルダで実行します。

```
python tools/scrape_syllabus.py --year 2026 --semester s2
```

| オプション | 意味 |
|---|---|
| `--year 2026` | 開講年度 |
| `--semester s2` | `s1`＝前期、`s2`＝後期 |
| `--limit 5` | 最初の5件だけ集める（お試し用） |
| `--no-detail` | 詳細を開かず、一覧だけ集める（1分ほど。`grades` は `[]`、`detail` なし） |
| `--wait 3` | ページを開く・ボタンを押すたびに待つ秒数（標準 3秒。大学のサーバーに負担をかけないため、短くしない） |
| `--show` | ブラウザの画面を表示しながら動かす（動きを見たいとき） |
| `--restart` | 途中経過を捨てて、最初から集める |
| `--out ファイル名` | 書き出すファイルを変える（お試しのときに、本物のファイルを上書きしたくない場合など） |

終わったら、型どおりかをチェックします。

```
python tools/check_syllabus.py data/syllabus-2026-s2.json
```

### かかる時間

- 詳細まで集めると、1科目 5〜6秒 × 665科目（2026年度後期）で、**1時間ほど**
- 一覧だけ（`--no-detail`）なら 1分ほど

### 途中で止まったとき

- 集めた詳細は、1件ごとに一時ファイル `data/.syllabus-{年度}-{学期}.partial.json` に保存しています
- `Ctrl + C` で止めても、通信が切れても、**同じコマンドをもう一度動かせば続きから**集めます
- 全部集め終わると、一時ファイルは自動で消えます（一時ファイルは Git に入りません）
- 通信のエラーで止まったときは、プログラムが60秒待ってから自動でやり直します（3回まで）

### 注意

- **毎日 深夜1時〜5時はメンテナンス**でサイトが使えません。この時間は動き出さず、途中でこの時間になったら保存して止まります
- 同時に2つ以上動かさないでください（大学のサーバーの負担になるため）
- 最後に「集められなかった・型に合わなかったもの」が出たら、その科目をシラバスの画面で確認してください
- できたファイルには**先生のメールアドレスと、シラバスの本文**が入っています。リポジトリは Private のままにし、
  アプリを公開（デプロイ）するときに `data/` のこのファイルが一緒に公開されないか、必ず確認してください。
  本文をアプリで表示することは、先生に確認して OK をもらいました
- シラバスの画面の作りが変わると動かなくなります。そのときは `--show` で画面を見ながら、
  プログラムの最初にある画面の部品の id（`funcForm:search` など）を確認してください
- このやり方（自動で集めること）がサイトの利用条件に合うかは、このプログラムでは確認できていません

## アプリ用のファイルを作る（シラバスと時間割の照らし合わせ）

シラバスのデータと時間割のデータを照らし合わせて、アプリが読み込むファイルを作ります。
シラバスか時間割のデータを作り直したら、毎回これも行います（Python だけで動く）。

```
python tools/build_catalog.py data/syllabus-2026-s2.json data/timetable-2026-s2.json
```

- 作るもの：
  - `data/catalog-2026-s2.json`：「授業を探す」で使う一覧（約180KB）。本文とメールアドレスは入らない
  - `data/syllabus/2026-s2/{授業コード}.json`：「シラバスを見る」で、1科目ずつ読み込む詳細
- アプリを公開すると、これらのファイルは誰でもダウンロードできます。そのため、何を入れるかは**ここで決めます**
  - 先生のメールアドレスは入れない（本文やオフィスアワーに書かれたアドレスも伏せる）。入れるときは `--with-email`
  - 本文は入れる。入れないときは `--no-sections`（アプリでは「本文は準備中」と表示する）
  - 大学院の科目（授業コードが `jgy` で始まる）は入れない。入れるときは `--with-graduate`
- 照らし合わせ方：①科目名＋先生＋曜日・時限（候補が2件以上ならクラスでしぼる）、②科目名＋クラス、の順に試し、
  候補が1件に決まったときだけつなぐ。つながらなかった科目も、別々の科目として一覧に入る
  （シラバスにしかない科目は教室なし、時間割にしかない科目は授業コードなし）。結果は実行したときに表示される

## うまく動かないとき

| 症状 | 確認すること |
|---|---|
| 真っ白な画面 | `js/firebase-config.js` があるか。`F12` →「Console」に赤い文字が出ていないか |
| 「Firebase の設定値がありません」 | `js/firebase-config.js` に値が入っているか |
| 「このアドレスからはログインできません」 | `localhost` で開いているか。Authentication →「設定」→「承認済みドメイン」に `localhost` があるか |
| 「ポップアップがブロックされました」 | ブラウザの設定で、このページのポップアップを許可する |
| 「データを読み書きする権限がありません」 | 最新の `firestore.rules` を反映したか |

## ファイル構成

| ファイル | 役割 |
|---|---|
| `index.html` | 画面は1枚。中身を JavaScript で切り替える |
| `privacy.html` | プライバシーポリシー（ログインしていなくても読める別のページ）。問い合わせ先：gakuseishien.app@gmail.com。内容を変えたら「決めた日」も書きかえる |
| `manifest.webmanifest`、`sw.js`、`js/pwa.js`、`icons/` | PWA（下の「PWA」の節を参照） |
| `tools/make_icons.py` | 仮のアイコンを作る |
| `css/style.css` | 見た目 |
| `js/app.js` | 起動、ログイン状態に合わせた画面の切り替え、タブ（URL の `#home` など）による切り替え |
| `js/constants.js` | 時限の時間・曜日名・学期の一覧・文字数の上限 |
| `js/state.js` | ログイン中のユーザー、設定、今の学期の科目など、アプリ全体で共有する状態 |
| `js/firebase-config.js` | Firebase の設定値（各自で作る。Git に入れない） |
| `js/firebase-config.example.js` | 上のファイルの見本 |
| `js/firebase.js` | Firebase の準備。Firebase の機能はすべてここ経由で使う |
| `js/auth.js` | ログイン・ログアウト |
| `js/db.js` | Firestore（データベース）の読み書き |
| `js/views/login.js` | ログイン画面 |
| `js/views/home.js` | ホーム（今日の授業、持ち物、締切が近い課題） |
| `js/views/attendance-editor.js` | 科目の編集画面の「出席の記録」の欄（日付ごとに直す・消す・過去の日付を足す。科目の「保存」でまとめて保存） |
| `js/views/home-attendance.js` | ホームの「今日の授業」の出席の記録のボタン（出席・欠席・遅刻・公欠。もう一度押すと消える） |
| `js/attendance.js` | 出席の記録の数え方（種類ごとの回数、欠席の上限まであと何回か） |
| `js/views/home-items.js` | ホームの「持ち物」の欄（チェックは localStorage に、ログインした人ごと・日付ごとに保存） |
| `js/views/timetable.js` | 時間割（学期の選択欄と表） |
| `js/views/course-dialog.js` | 科目の登録・編集・削除の小窓 |
| `js/views/intensive-dialog.js` | 集中講義の登録・編集・削除の小窓 |
| `js/views/course-search-dialog.js` | 「授業を探す」の小窓（授業の一覧から、そのコマの授業や集中講義を選ぶ。授業コードと開講区分も表示） |
| `js/catalog.js` | 「授業を探す」で使う授業の一覧（`data/catalog-*.json`）と、「シラバスを見る」で使う詳細（`data/syllabus/*/授業コード.json`）の読み込み |
| `js/views/syllabus-dialog.js` | 「シラバスを見る」の小窓（本文がデータにないときは「準備中」と表示） |
| `js/views/campus.js` | 「キャンパス」の画面のトップ（探す欄・こんなときは・建物・窓口） |
| `js/views/campus-detail.js` | 「キャンパス」の詳しいページ（こんなときは・建物・窓口・教室。地図アプリで開く） |
| `js/views/campus-free.js` | 「キャンパス」の中の、空き教室さがしの画面 |
| `js/free-rooms.js` | 空き教室を数える処理（授業の一覧の曜日・時限・教室と、`data/campus.json` の教室を比べる。体育施設・屋外は出さない） |
| `js/views/campus-parts.js` | 「キャンパス」の画面で共通に使う部品 |
| `js/campus-data.js` | 「キャンパス」のデータ（`data/campus.json`）の読み込みと、探す処理（ひらがな・カタカナ、全角・半角のちがいは無視） |
| `js/views/form-parts.js` | 小窓の入力欄やボタンを作る、共通の部品 |
| `docs/syllabus-format.md` | シラバスのデータの型（メンバー向け） |
| `tools/check_syllabus.py` | シラバスのデータが型どおりかをチェックする |
| `tools/convert_timetable.py` | 大学の公開している時間割の Excel を JSON に変換する |
| `data/timetable-2026-s2.json` | 2026年度後期の時間割（上のプログラムで作ったもの） |
| `tools/build_catalog.py` | シラバスと時間割を照らし合わせて、アプリ用のファイルを作る |
| `data/catalog-2026-s2.json` | 「授業を探す」で使う一覧（上のプログラムで作ったもの。本文・メールなし） |
| `data/syllabus/2026-s2/` | 「シラバスを見る」で使う、1科目ずつの詳細（同上。メールアドレスは伏せてある） |
| `data/campus.json` | 「キャンパス」の画面のデータ（建物・教室・窓口・こんなときは）。**今は仮のデータ**（`"draft": true`、すべて確認中）。型は `docs/campus-format.md` |
| `docs/campus-format.md` | キャンパスのデータの型 |
| `js/views/assignments.js` | 課題の一覧 |
| `js/views/assignment-dialog.js` | 課題の登録・編集・削除の小窓 |
| `js/due.js` | 締切の計算（どのグループに入るか、並べる順番、表示の文字） |
| `js/views/profile-setup.js` | 最初の画面（プロフィールの入力。入れないと先に進めない） |
| `js/views/profile-form.js` | プロフィールの入力欄（最初の画面と設定で共通） |
| `js/profile.js` | 入学年度と日付から学期を決める計算（4月1日から前期、9月1日から後期）、学部学科の名前 |
| `js/views/settings.js` | 設定（土日・6限7限の表示、いつもの持ち物、目標の単位数、ログアウト、データをすべて削除） |
| `js/views/grades.js` | 成績・単位の画面（合計と目標までの残り、学期ごとの一覧、時間割から取り込む） |
| `js/views/grade-dialog.js` | 成績の登録・編集・削除の小窓 |
| `firestore.rules` | Firestore のセキュリティルール |

## データの形（Firestore）

| 場所 | 中身 |
|---|---|
| `users/{uid}` | 設定：`showSaturday`, `showSunday`, `showPeriod6`, `showPeriod7`（true / false。全学期共通）, `currentTerm`（今の学期）, `commonItems`（いつもの持ち物。1行に1つ）, `goalCredits`（目標の単位数。0〜300。ないときは124）, プロフィール：`entryYear`（入学年度か null）, `department`（学科の id：intl-culture・intl-tourism・sports-health・nursing・health-info か ""）, `nickname`（20文字まで）, `interests`（関心：study・job・abroad・license・club・life の配列）, `termPromptAsked`（「学期を切り替えますか？」を最後に聞いた学期） |
| `users/{uid}/terms/{学期}/courses/{曜日-時限}` | 科目：`name`, `day`（0=日〜6=土）, `period`（1〜7）, `room`, `teacher`, `memo`, `syllabusId`（授業コード）, `items`（持ち物。1行に1つ。同じ科目名のコマでそろえる）, `attendance`（出席の記録。`{ "2026-10-22": "present" }` の形。present 出席／absent 欠席／late 遅刻／excused 公欠）, `absenceLimit`（欠席の上限。自分で入れる回数か null）, `createdAt`, `updatedAt` |
| `users/{uid}/terms/{学期}/intensives/{自動ID}` | 集中講義：`name`, `schedule`（日程。自由に書ける）, `room`, `teacher`, `memo`, `syllabusId`, `createdAt`, `updatedAt` |
| `users/{uid}/grades/{自動ID}` | 成績・単位のメモ（学期に関係なく1つのリスト。1つの授業が1件）：`termId`（学期の ID か `other`）, `name`, `credits`（0〜20）, `status`（taking 履修中・earned 取得・failed 不可）, `gradeNote`（評価のメモ。10文字まで）, `syllabusId`, `createdAt`, `updatedAt` |
| `users/{uid}/assignments/{自動ID}` | 課題（学期に関係なく1つのリスト）：`title`, `courseName`（科目名のコピー）, `courseRef`（例：`y1-s2/courses/2-1`）, `dueDate`（`YYYY-MM-DD`）, `dueTime`（`HH:MM`）, `memo`, `done`, `kind`（種類：task・exam・procedure・job・other。ないものは task）, `createdAt`, `updatedAt` |

- `{uid}` は、Firebase がログインした人ごとに付ける番号
- 学期の ID は `y学年-s学期`（例：2年後期なら `y2-s2`。s1=前期、s2=後期）
- 科目の ID は「曜日-時限」（例：月曜3限なら `1-3`）。同じ学期の同じコマに2つの科目は入らない
- `syllabusId` は、シラバスの科目番号を入れるための項目（手で登録した科目は空）

### セキュリティルールの考え方

- ログインした本人だけが、自分の `users/{uid}` 以下を読み書きできる。ほかの場所はすべて拒否
- 保存できる項目・型・文字数を決めていて、それ以外のデータは保存できない
- 科目の ID（曜日-時限）と中身の曜日・時限が一致しないと保存できない
- **新しく足す項目は「あってもなくてもよい」にする**（例：`items`、`commonItems`）。
  ルールは Firebase コンソールで反映したときにすぐ切り替わるが、公開中のアプリは `firebase deploy` するまで前のままなので、
  新しい項目を「必ずある」にすると、前のアプリからの保存が断られてしまうため

## 公開する（デプロイ）

Firebase Hosting で公開します。設定は `firebase.json`（公開するファイル・しないファイル）と `.firebaserc`（公開先のプロジェクト）。

### はじめの1回だけ
1. Node.js（LTS 版）を https://nodejs.org からインストールする
2. コマンドプロンプトで `npm install -g firebase-tools` を実行する（Firebase CLI のインストール）
3. `firebase login` を実行し、Firebase プロジェクトの持ち主の Google アカウントでログインする

### 公開するたび
1. このフォルダでコマンドプロンプトを開く
2. （おすすめ）まず試しの場所に公開して確かめる：`firebase hosting:channel:deploy kakunin --expires 1d`
3. 本番に公開する：`firebase deploy --only hosting`
4. 公開したアドレスで、次を確かめる
   - アプリが開いて、ログインできる
   - `（アドレス）/data/syllabus-2026-s2.json`、`（アドレス）/.git/HEAD`、`（アドレス）/README.md`、`（アドレス）/tools/build_catalog.py` が **開けない**（404）

### 公開しないもの（`firebase.json` の `ignore`）
元のシラバスのデータ（`data/syllabus-2026-s2.json`。先生のメールアドレス入り）、時間割の元のデータ、`tools/`、`docs/`、`教室/`、`調べもの/`、
`README.md`、`firestore.rules`、`.` で始まるファイルとフォルダの中身（`.git` など）。ファイルやフォルダを足したら、公開してよいものか確かめて、必要ならここに足す。

- **注意**：`ignore` の書き方は「ファイル1つ1つの道のり」に当てはめて判断される。`**/.*` だけでは `.git` フォルダの**中身**（`.git/HEAD` など）は除けない
  （中身まで除くには `**/.*/**` が必要）。`.git` が公開されると、Git に入れた全部のファイル（元のシラバスなど）を取り出されるおそれがあるので、
  公開したら必ず `（アドレス）/.git/HEAD` が **開けない**（404）ことも確かめる

- すべてのファイルに `Cache-Control: no-cache` を付けている（ブラウザが古いファイルを使い続けないように）

### APIキーの制限（Google Cloud の画面で設定済み）
`js/firebase-config.js` の APIキーは、次のアドレスから来たときだけ使えるように制限している
（Google Cloud コンソール →「API とサービス」→「認証情報」→ そのキー →「アプリケーションの制限：ウェブサイト」）。

- `https://gakusei-shien-app.web.app/*`（本番）
- `https://gakusei-shien-app.firebaseapp.com/*`（Google ログインの小窓が開くアドレス。これがないとログインできない）
- `http://localhost:8000/*`（開発用）

公開するアドレスを増やしたとき（自分のドメインを使う、など）や、開発で別のポート番号を使うときは、ここにも足す。
試しの公開（`firebase hosting:channel:deploy`）のアドレスは入っていないので、そこではログインやデータの読み込みはできない。
「API の制限」はかけていない（どの API を許可すれば足りるかを確かめていないため）。
この制限は、ほかのサイトでキーを使い回されるのを防ぐためのもの。データを守っているのは Firestore のルール。
- `firestore.rules` は、今までどおり Firebase コンソールに貼り付けて反映する（`firebase deploy --only hosting` ではルールは変わらない）

## PWA（ホーム画面に追加できるアプリ）

スマホのホーム画面に「学生支援」という名前で追加できます。https で公開したページか、`localhost` で動きます。

| ファイル | 役割 |
|---|---|
| `manifest.webmanifest` | アプリの名前（学生支援）・アイコン・色 |
| `icons/` | アイコン（仮のもの。`python tools/make_icons.py` で作り直せる。デザインができたら画像を差し替える） |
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

## 今はまだ作っていないもの

休講・教室変更の共有
