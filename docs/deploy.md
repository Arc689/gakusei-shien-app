# 公開する（デプロイ）

Firebase Hosting で公開します。設定は `firebase.json`（公開するファイル・しないファイル）と `.firebaserc`（公開先のプロジェクト）。

- 本番のアドレス：https://gakusei-shien-app.web.app （https://gakusei-shien-app.firebaseapp.com でも同じものが開く）

## はじめの1回だけ

1. Node.js（LTS 版）を https://nodejs.org からインストールする
2. コマンドプロンプトで `npm install -g firebase-tools` を実行する（Firebase CLI のインストール）
3. `firebase login` を実行し、Firebase プロジェクトの持ち主の Google アカウントでログインする

## 公開するたび

1. `firestore.rules` を変えたときは、**先に**ルールを反映する（README の「セキュリティルールを反映する」）。
   新しいアプリが新しい項目を保存するので、ルールが古いままだと保存が断られる
2. このフォルダでコマンドプロンプトを開く
3. （おすすめ）まず試しの場所に公開して確かめる：`firebase hosting:channel:deploy kakunin --expires 1d`
4. 本番に公開する：`firebase deploy --only hosting`
5. 公開したアドレスで、次を確かめる
   - アプリが開いて、ログインできる
   - `（アドレス）/data/syllabus-2026-s2.json`、`（アドレス）/.git/HEAD`、`（アドレス）/README.md`、`（アドレス）/tools/build_catalog.py` が **開けない**（404）

`firebase deploy --only hosting` では、Firestore のルールは変わりません。ルールは今までどおり Firebase コンソールに貼り付けて反映します。

## 公開しないもの（`firebase.json` の `ignore`）

元のシラバスのデータ（`data/syllabus-*.json`。先生のメールアドレス入り）、時間割の元のデータ（`data/timetable-*.json`）、
`tools/`、`docs/`、`元データ/`、`調べもの/`、`受け渡し/`、`README.md`、`firestore.rules`、
`.` で始まるファイルとフォルダの中身（`.git` など）。
ファイルやフォルダを足したら、公開してよいものか確かめて、必要ならここに足す。

- **注意**：`ignore` の書き方は「ファイル1つ1つの道のり」に当てはめて判断される。`**/.*` だけでは `.git` フォルダの**中身**（`.git/HEAD` など）は除けない
  （中身まで除くには `**/.*/**` が必要）。`.git` が公開されると、Git に入れた全部のファイルを取り出されるおそれがあるので、
  公開したら必ず `（アドレス）/.git/HEAD` が **開けない**（404）ことも確かめる
- すべてのファイルに `Cache-Control: no-cache` を付けている（ブラウザが古いファイルを使い続けないように）

## APIキーの制限（Google Cloud の画面で設定済み）

`js/firebase-config.js` の APIキーは、次のアドレスから来たときだけ使えるように制限している
（Google Cloud コンソール →「API とサービス」→「認証情報」→ そのキー →「アプリケーションの制限：ウェブサイト」）。

- `https://gakusei-shien-app.web.app/*`（本番）
- `https://gakusei-shien-app.firebaseapp.com/*`（Google ログインの小窓が開くアドレス。これがないとログインできない）
- `http://localhost:8000/*`（開発用）

公開するアドレスを増やしたとき（自分のドメインを使う、など）や、開発で別のポート番号を使うときは、ここにも足す。
試しの公開（`firebase hosting:channel:deploy`）のアドレスは入っていないので、そこではログインやデータの読み込みはできない。
「API の制限」はかけていない（どの API を許可すれば足りるかを確かめていないため）。
この制限は、ほかのサイトでキーを使い回されるのを防ぐためのもの。データを守っているのは Firestore のルール。
