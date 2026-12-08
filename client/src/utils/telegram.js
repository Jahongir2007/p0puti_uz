const tg = window.Telegram?.WebApp;
const hasNativeDialogs = !!tg?.isVersionAtLeast?.("6.2");

export function showAlert(message) {
  if (hasNativeDialogs) tg.showAlert(message);
  else window.alert(message);
}

export function showConfirm(message) {
  return new Promise((resolve) => {
    if (hasNativeDialogs) tg.showConfirm(message, resolve);
    else resolve(window.confirm(message));
  });
}

// The ad to open when the app was started from a group post's "Bog‘lanish" button:
// t.me/<bot>/<app>?startapp=ad_42 → Telegram passes "ad_42" as start_param. Anything else: null.
// Read on each call (not at import) so it sees Telegram's data whenever it's asked.
export function adFromStartLink() {
  const param =
    window.Telegram?.WebApp?.initDataUnsafe?.start_param ??
    new URLSearchParams(window.location.search).get("tgWebAppStartParam");
  return /^ad_(\d+)$/.exec(param ?? "")?.[1] ?? null;
}
