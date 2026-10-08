# 授業支援アプリ

大学の在学生向けの授業支援ウェブアプリです（HTML / CSS / JavaScript のみ。ビルド不要）。

## 最初の準備：Firebase の設定値を入れる

1. `js/firebase-config.example.js` をコピーして、名前を `js/firebase-config.js` に変える
2. Firebase コンソール →「プロジェクトの設定」（歯車）→「マイアプリ」にある `firebaseConfig` の値を、
   `js/firebase-config.js` の `""` の中に入れる

`js/firebase-config.js` は `.gitignore` に書いてあるので、Git には入りません。

## ローカルで動かす方法

JavaScript の import / export を使っているので、ファイルをダブルクリックで開くと動きません。
簡易サーバーを起動して、ブラウザで開いてください。

1. このフォルダでターミナル（PowerShell）を開く
2. 次のコマンドを実行する（Python が必要）

   ```
   python -m http.server 8000
   ```

3. ブラウザで http://localhost:8000 を開く
   （`127.0.0.1` ではなく `localhost` で開く。Firebase の「承認済みドメイン」に入っているのは `localhost` のため）
4. 終わるときは、ターミナルで `Ctrl + C` を押す

## ファイル構成

| ファイル | 役割 |
|---|---|
| `index.html` | 画面は1枚。中身を JavaScript で切り替える |
| `css/style.css` | 見た目 |
| `js/constants.js` | 時限の時間・曜日名（時間を変えるときはここだけ直す） |
| `js/firebase-config.js` | Firebase の設定値（各自で作る。Git に入れない） |
| `js/firebase.js` | Firebase の準備。Firebase のバージョンを変えるときはここだけ直す |
| `js/auth.js` | ログイン・ログアウト |
| `js/db.js` | Firestore（データベース）の読み書き |
| `js/state.js` | ログイン中のユーザーや設定など、アプリ全体で共有する状態 |
| `firestore.rules` | Firestore のセキュリティルール（Firebase コンソールの「ルール」に貼り付けて反映する） |
| `js/app.js` | 起動と画面の切り替え |
| `js/views/` | 画面ごとの処理（`course-dialog.js` は科目の登録・編集の小窓） |

## データの形（Firestore）

| 場所 | 中身 |
|---|---|
| `users/{uid}` | 設定：`showSaturday`, `showSunday`（true / false。全学期共通）, `currentTerm`（今の学期） |
| `users/{uid}/terms/{学期}/courses/{曜日-時限}` | 科目：`name`, `day`（0=日〜6=土）, `period`（1〜5）, `room`, `teacher`, `memo`, `syllabusId`, `createdAt`, `updatedAt` |

- 学期の ID は `y学年-s学期`（例：2年後期なら `y2-s2`。s1=前期、s2=後期）
- 科目の ID は「曜日-時限」（例：月曜3限なら `1-3`）。同じ学期の同じコマに2つの科目は入らない
- `syllabusId` は、シラバスの科目番号を入れるための項目（手で登録した科目は空）
