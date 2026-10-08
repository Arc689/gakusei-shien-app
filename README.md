# 授業支援アプリ

大学の在学生向けの授業支援ウェブアプリです（HTML / CSS / JavaScript のみ。ビルド不要）。

## ローカルで動かす方法

JavaScript の import / export を使っているので、ファイルをダブルクリックで開くと動きません。
簡易サーバーを起動して、ブラウザで開いてください。

1. このフォルダでターミナル（PowerShell）を開く
2. 次のコマンドを実行する（Python が必要）

   ```
   python -m http.server 8000
   ```

3. ブラウザで http://localhost:8000 を開く
4. 終わるときは、ターミナルで `Ctrl + C` を押す

## ファイル構成

| ファイル | 役割 |
|---|---|
| `index.html` | 画面は1枚。中身を JavaScript で切り替える |
| `css/style.css` | 見た目 |
| `js/constants.js` | 時限の時間・曜日名（時間を変えるときはここだけ直す） |
| `js/app.js` | 起動と画面の切り替え |
| `js/views/` | 画面ごとの処理 |
