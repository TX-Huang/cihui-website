// 畫面出來之前決定日／夜（docs/spec-ink-theme.md N4、N5）：放在 <head>、不要 defer/module，不然會先閃一下白天。
// 選過就照選的；沒選過就跟手機／電腦的深色設定。切換鈕在 js/theme-switch.js
(function () {
  var saved = null;
  try {
    saved = localStorage.getItem("cihui-theme");
  } catch (e) {
    saved = null; // 無痕模式等讀不到：當作沒選過
  }
  var night = saved ? saved === "night" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = night ? "night" : "day";
})();
