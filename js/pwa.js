// PWA（ホーム画面に追加できるアプリ）の準備
//   ・Service Worker（sw.js）を登録する
//   ・新しいバージョンの sw.js が届いたら、「新しいバージョンがあります［更新］」を出す
//   ・「更新」を押したら、新しいバージョンに切り替えて、ページを読み込み直す

// 「更新」が押されたか（最初に Service Worker が入ったときに、勝手に読み込み直さないため）
let updateRequested = false;

export function setupPwa() {
  if (!("serviceWorker" in navigator)) return; // Service Worker が使えないブラウザでは何もしない

  navigator.serviceWorker.register("sw.js")
    .then((registration) => {
      // すでに新しい版が待っているとき（前に開いたときに届いていた、など）
      if (registration.waiting && navigator.serviceWorker.controller) {
        showUpdateBanner(registration.waiting);
      }
      // 新しい版が届いたとき
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        worker.addEventListener("statechange", () => {
          // controller があるとき＝前の版が動いているとき（はじめて入れたときは出さない）
          if (worker.state === "installed" && navigator.serviceWorker.controller) {
            showUpdateBanner(worker);
          }
        });
      });
      // 開きっぱなしでも新しい版に気づけるように、1時間ごとに確かめる
      setInterval(() => registration.update(), 60 * 60 * 1000);
    })
    .catch((error) => {
      // 登録に失敗しても、アプリはふつうに使える（オフラインで使えないだけ）
      console.warn("Service Worker を登録できませんでした", error);
    });

  // 新しい版に切り替わったら、ページを読み込み直す（「更新」を押したときだけ）
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (updateRequested) location.reload();
  });
}

// 「新しいバージョンがあります［更新］」を出す
function showUpdateBanner(worker) {
  const banner = document.getElementById("update-banner");
  const button = document.getElementById("update-button");
  banner.hidden = false;
  button.onclick = () => {
    updateRequested = true;
    button.disabled = true;
    worker.postMessage({ type: "SKIP_WAITING" });
  };
}
