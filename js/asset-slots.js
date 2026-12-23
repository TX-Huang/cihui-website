// 素材管理後台能換的圖（規格 docs/asset-admin.md A1～A4，測試 test/asset-admin.test.mjs）。
// 網站新加了圖，要在這裡加一列（或加進 NOT_REPLACEABLE 寫理由），不然測試 A2 會紅。
// w、h、alpha 要跟檔案一樣（測試 A4 會讀檔頭比對）：上傳的圖會被裁成這個大小。
const slot = (page, label, path, w, h, alpha, hint = "") => ({ page, label, path, w, h, alpha, hint });

export const SLOTS = [
  slot("全站共用", "頁首的道場照片", "assets/brand-temple.jpg", 1536, 1025, false),
  slot("全站共用", "LOGO 標誌", "assets/brand-logo.png", 229, 360, true),
  slot("全站共用", "LINE 分享時的預覽圖", "assets/og-muniang.jpg", 1200, 630, false, "LINE 會記住舊的預覽圖好幾天"),
  slot("全站共用", "瑤池背景", "assets/bg-yaochi.webp", 1536, 1024, false),

  slot("關於道場", "瑤池金母的圖", "assets/muniang.webp", 420, 630, false),

  slot("相簿", "畫卷的軸頭", "assets/scroll/end.webp", 180, 900, true),
  slot("相簿", "掛軸上端", "assets/scroll/hang-top.webp", 1100, 363, true),
  slot("相簿", "掛軸下端", "assets/scroll/hang-bottom.webp", 1100, 163, true),
  slot("相簿", "畫卷的紙（電腦）", "assets/scroll/paper.webp", 1056, 800, false),
  slot("相簿", "掛軸的紙（手機）", "assets/scroll/paper-v.webp", 800, 1056, false)
];

const ATLAS = "動畫用的拼圖檔：很多格動畫排在同一張，旁邊的 .json 記每一格的位置，換成一張照片動畫會壞";
export const NOT_REPLACEABLE = [
  { match: /^assets\/birds\//, why: ATLAS },
  { match: /^assets\/koi\//, why: ATLAS },
  { match: /^assets\/phoenix2\/fly\.webp$/, why: ATLAS },
  { match: /^assets\/elements\/fenghuolun\.webp$/, why: ATLAS },
  { match: /^assets\/ink-bleed\.webp$/, why: "日／夜切換時墨水暈開的動畫格子（遮罩），不是給人看的圖；由 tools/make_ink_bleed.py 產生" },
  { match: /^assets\/story\/scene-[a-z]+-(line|color)\.webp$/, why: "服務頁插畫：線稿是從彩色那張轉出來的，只換一張會對不起來；要換請把新的彩色原圖用 tools/make_story_layers.py 重做兩層" },
  { match: /^assets\/icon-(32|180)\.png$/, why: "分頁和手機桌面的小圖示：由 tools/make_favicon.py 從 LOGO 標誌產生；換了標誌要重跑一次" },
  { match: /\.mp4$/, why: "影片：檔案太大（幾十 MB），後台一次送不了；要換請找開發的人" }
];
