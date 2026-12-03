// Service Worker（ページの裏で動いて、アプリのファイルを保存しておく仕組み）
//
// やっていること：
//   ・アプリのファイル（HTML・CSS・JS・アイコン）と、授業のデータを、ブラウザに保存しておく
//   ・ネットにつながっているときは、いつも最新のファイルを取りにいき、保存しておいたものも新しくする
//   ・つながらないとき、または3秒たっても返事がないときは、保存しておいたファイルを使う
//     （こうすると、公開し直したときに古いファイルが残り続けることがない）
//   ・Firebase のプログラム（CDN）は、URL にバージョンが入っていて中身が変わらないので、保存したものを先に使う
//
// このファイル（sw.js）を書きかえて公開すると、アプリに「新しいバージョンがあります［更新］」が出る。
// このファイルを書きかえたときは、CACHE_VERSION も上げる（古い保存を消すため）
const CACHE_VERSION = "v39";
const APP_CACHE = `app-${CACHE_VERSION}`;    // アプリのファイル
const DATA_CACHE = `data-${CACHE_VERSION}`;  // 授業のデータ（data/ の中）
const LIB_CACHE = "firebase-lib";            // Firebase のプログラム（中身が変わらないので版は付けない）
const NETWORK_TIMEOUT = 3000;                // ネットの返事を待つ時間（ミリ秒）

// 最初に保存しておくファイル（電波がなくても、最初の画面が開けるように）
// ファイルを足したり消したりしたら、ここも直す（なくても動くが、そのファイルはオフラインで開けない）
const APP_FILES = [
  "./",
  "index.html",
  "privacy.html",
  "help.html",
  "manifest.webmanifest",
  "css/style.css",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/favicon-32.png",
  "js/app.js",
  "js/attendance.js",
  "js/calendar.js",
  "js/auth.js",
  "js/campus-data.js",
  "js/catalog.js",
  "js/constants.js",
  "js/db.js",
  "js/dialog-close.js",
  "js/dialog-size.js",
  "js/due.js",
  "js/firebase.js",
  "js/free-rooms.js",
  "js/firebase-config.js",
  "js/profile.js",
  "js/pwa.js",
  "js/state.js",
  "js/views/assignment-dialog.js",
  "js/views/assignments.js",
  "js/views/attendance-editor.js",
  "js/views/board.js",
  "js/views/board-dialogs.js",
  "js/views/board-format.js",
  "js/views/board-coedit.js",
  "js/views/calendar-view.js",
  "js/views/campus.js",
  "js/views/campus-detail.js",
  "js/views/campus-free.js",
  "js/views/campus-map.js",
  "js/views/campus-parts.js",
  "js/views/course-dialog.js",
  "js/views/course-search-dialog.js",
  "js/views/form-parts.js",
  "js/views/grade-dialog.js",
  "js/views/grades.js",
  "js/views/home.js",
  "js/views/home-items.js",
  "js/views/home-attendance.js",
  "js/views/home-calendar.js",
  "js/views/intensive-dialog.js",
  "js/views/profile-form.js",
  "js/views/profile-setup.js",
  "js/views/login.js",
  "js/views/settings.js",
  "js/views/syllabus-dialog.js",
  "js/views/timetable.js",
];

// --- 入れたとき：最初のファイルを保存する ---
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) =>
      // 1つ取れなくても、ほかは保存する（全部が失敗にならないように）
      Promise.all(APP_FILES.map((url) => cache.add(url).catch(() => {}))),
    ),
  );
  // すぐには切り替えない。アプリの「更新」ボタンが押されたら切り替える（下の message）
});

// --- 切り替わったとき：古い版の保存を消す ---
self.addEventListener("activate", (event) => {
  const keep = [APP_CACHE, DATA_CACHE, LIB_CACHE];
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => !keep.includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// --- アプリから「更新」と言われたら、新しい版に切り替える ---
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

// --- ファイルを取りにいくとき ---
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Firebase のプログラム（CDN）：保存したものを先に使う
  if (url.origin === "https://www.gstatic.com" && url.pathname.startsWith("/firebasejs/")) {
    event.respondWith(cacheFirst(request, LIB_CACHE));
    return;
  }
  // ほかのサイト（Firestore・Google のログインなど）は、何もしない（ブラウザにまかせる）
  if (url.origin !== self.location.origin) return;

  // このアプリのファイル：最新を取りにいき、だめなら保存したものを使う
  const cacheName = url.pathname.includes("/data/") ? DATA_CACHE : APP_CACHE;
  event.respondWith(networkFirst(request, cacheName));
});

// 保存したものを先に使う。なければネットから取って保存する
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

// ネットからファイルを取る。ブラウザが前に取っておいたもの（HTTP のキャッシュ）をそのまま使わず、
// 変わっていないかを必ずサーバーに確かめる（cache: "no-cache"）
function fetchFresh(request) {
  // ページを開くときの request には設定を足せないので、URL だけで取りにいく
  if (request.mode === "navigate") return fetch(request.url, { cache: "no-cache" });
  return fetch(new Request(request, { cache: "no-cache" }));
}

// 最新をネットから取る（取れたら保存しておく）。つながらないか、時間がかかりすぎたら、保存したものを使う
async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const network = fetchFresh(request).then((response) => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  });
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), NETWORK_TIMEOUT));

  try {
    return await Promise.race([network, timeout]);
  } catch {
    // ページを開くとき（例：http://…/ や …/#home）は、保存した index.html を使う
    const cached = (await cache.match(request, { ignoreSearch: true }))
      || (request.mode === "navigate" ? await cache.match("index.html") : undefined);
    if (cached) return cached;
    return network; // 保存したものもなければ、ネットの返事を待つ
  }
}
