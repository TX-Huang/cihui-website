// 素材管理後台能換的圖（規格 docs/asset-admin.md A1～A4，測試 test/asset-admin.test.mjs）。
// 網站新加了圖，要在這裡加一列（或加進 NOT_REPLACEABLE 寫理由），不然測試 A2 會紅。
// w、h、alpha 要跟檔案一樣（測試 A4 會讀檔頭比對）：上傳的圖會被裁成這個大小。
const slot = (page, label, path, w, h, alpha, hint = "") => ({ page, label, path, w, h, alpha, hint });
const VIDEO_FRAME = "影片的第一格或最後一格：換了以後，影片播放前後會跟這張對不上";

export const SLOTS = [
  slot("內頁共用", "頁首的道場照片", "assets/brand-temple.jpg", 1536, 1025, false),
  slot("內頁共用", "LOGO 標誌", "assets/brand-logo.png", 229, 360, true),
  slot("內頁共用", "LINE 分享時的預覽圖", "assets/og-muniang.jpg", 1200, 630, false, "LINE 會記住舊的預覽圖好幾天"),
  slot("內頁共用", "瑤池背景", "assets/bg-yaochi.webp", 1536, 1024, false),

  slot("首頁・開場", "開場影片第一格", "assets/opening/opening-first.webp", 1920, 1080, false, VIDEO_FRAME),
  slot("首頁・開場", "開場影片最後一格", "assets/opening/opening-last.webp", 1920, 1080, false, VIDEO_FRAME),
  slot("首頁・開場", "開門影片第一格", "assets/opening/gate-opening-first.webp", 1920, 1080, false, VIDEO_FRAME),
  slot("首頁・開場", "雲（前面那層）", "assets/intro-clouds.webp", 1536, 1024, true),
  slot("首頁・開場", "雲（後面那層）", "assets/intro-clouds-2.webp", 1536, 1024, true),
  slot("首頁・開場", "大地", "assets/intro-earth.webp", 1024, 1536, false),
  slot("首頁・開場", "雲（油畫版，前面那層）", "assets/oil/intro-clouds.webp", 1536, 1024, true),
  slot("首頁・開場", "雲（油畫版，後面那層）", "assets/oil/intro-clouds-2.webp", 1536, 1024, true),
  slot("首頁・開場", "大地（油畫版）", "assets/oil/intro-earth.webp", 1024, 1536, false),

  slot("首頁・山門", "山門", "assets/gate.webp", 1400, 1869, true),
  slot("首頁・山門", "山門後的道場", "assets/gate-dojo.webp", 3552, 2368, true),
  slot("首頁・山門", "山門（油畫版）", "assets/oil/gate.webp", 3054, 2043, true),
  slot("首頁・山門", "山門（油畫版，紅）", "assets/oil/gate-red.webp", 3054, 2043, true),
  slot("首頁・山門", "背景（油畫版）", "assets/oil/bg.webp", 1536, 1024, false),
  slot("首頁・山門", "背景（油畫版，紅）", "assets/oil/bg-red.webp", 1536, 1024, false),
  slot("首頁・山門", "匾額的字", "assets/plaque-text.webp", 957, 249, true),

  slot("首頁・神明", "鳳凰的光暈", "assets/phoenix2/glow.webp", 512, 512, false),
  slot("首頁・神明", "鳳凰後面的光芒", "assets/phoenix2/rays.webp", 1280, 725, false),
  slot("首頁・神明", "拂塵", "assets/elements/fuchen.webp", 394, 900, true),
  slot("首頁・神明", "雲絲", "assets/elements/cloud-wisp.webp", 700, 204, true),
  slot("首頁・神明", "火尖槍", "assets/elements/huojianqiang.webp", 900, 897, true),
  slot("首頁・神明", "乾坤圈", "assets/elements/qiankunquan.webp", 386, 420, true),
  slot("首頁・神明", "風火輪（單個輪子）", "assets/elements/fenghuolun-wheel.webp", 226, 113, true),
  slot("首頁・神明", "老虎", "assets/elements/tiger.webp", 349, 300, true),
  slot("首頁・神明", "稻穗", "assets/elements/rice.webp", 184, 600, true),

  slot("服務", "蟠桃樹", "assets/elements/peach-tree.webp", 694, 1000, true),
  slot("服務", "蓮花（花苞）", "assets/elements/lotus-bud.webp", 153, 300, true),
  slot("服務", "蓮花（開花）", "assets/elements/lotus-open.webp", 331, 300, true),
  slot("服務", "蓮葉", "assets/elements/lotus-leaf.webp", 306, 300, true),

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
  { match: /\.mp4$/, why: "影片：檔案太大（幾十 MB），後台一次送不了；要換請找開發的人" }
];
