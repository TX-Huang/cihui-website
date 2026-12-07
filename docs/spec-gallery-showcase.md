# 相簿展示：照片圓環慢轉（取代畫卷）

日期：2026-12-07。使用者選了 A「圓環慢轉」（參考 animos.app 的 Showcase Stream 範本，截圖 `docs/previews/animos-a-ring.jpg`）。
畫卷（手卷／掛軸）展開動畫整個拿掉。

## 要做到的事（每一條都有測試，test/gallery.test.mjs）

S1. 相簿頁一打開：每本相簿一張卡片（封面＝第一張照片、相簿名稱、日期），卡片排成一個斜斜的圓環，在 3D 空間裡慢慢轉、一直循環。
S2. 轉得慢：一圈至少 60 秒。一開始從靜止慢慢加速（不是一開就全速）；滑鼠移上去、或按「暫停轉動」，慢慢減速停下（不是一格就停）。
S3. 不跳格：每一格轉的角度跟經過的時間成正比；但一格最多算 50 毫秒（切到別的分頁再回來，不會一下子轉一大段）。
S4. 相簿太少（少於 10 本）時，卡片重複排滿一圈，圓環才像圓環。重複的那幾張 `aria-hidden="true"`、`tabindex="-1"`：讀螢幕軟體和 Tab 鍵只會遇到每本相簿一次。
S5. 每張卡片是真的連結 `<a href="gallery.html?album=<id>">`，讀出來是「相簿名稱，日期」。Tab 可以走到每一張，按 Enter 進去。
S6. 用鍵盤 Tab 到一張卡片時，圓環慢慢轉到那張在正前方（走比較近的那一邊），焦點離開後再慢慢恢復轉動。
S7. 轉到後面的卡片，蒙上一層跟紙一樣顏色的薄霧（越後面越淡），像雲霧裡的畫。
S8. 有「暫停轉動」按鈕（`aria-pressed`）：WCAG 2.2.2 要求自己動超過 5 秒的東西要能停。
S9. 要求減少動畫（`prefers-reduced-motion: reduce`）：不轉、不做 3D，卡片靜靜地排成格子；設定中途改了也跟著換。
S10. 圓環的大小跟著卡片寬度和張數算（半徑＝卡片寬 × 間距 ÷ 2 ÷ tan(π/張數)），手機（390 寬）和電腦（1440 寬）都排得下；圓環外面的部分裁掉，不會把頁面撐寬。
S11. 3D 和轉動是「加上去的」：程式先放一排普通的卡片連結，3D 的程式掛上 `is-ring` 才變圓環。3D 那段壞了，清單照樣能點。
    真的完全沒有 JavaScript：相簿清單在 `assets/gallery/albums.json`，只有程式讀得到，所以顯示 `<noscript>` 說明（限制，見「不做的」）。
S12. 點進一本相簿（`gallery.html?album=<id>`）：上面是相簿名稱和日期、「← 回相簿」連結，下面是照片格子；點照片放大看（左右換張、到頭繞回、Esc 或點外面關掉）。找不到這本相簿：照常顯示圓環。
S13. 還沒有任何照片：不顯示文字（使用者 2026-12-07：文字不需要），照樣轉一圈空白卡片（紙色、沒有照片）。空白卡片 `aria-hidden`、不能 Tab；提示「點一本相簿」不顯示，暫停按鈕照樣有（還是在動）。要求減少動畫時排幾張不動的空白卡片。
S15. 圓環的底（使用者 2026-12-07：白底刺眼；比過暖沙、淡墨灰、青瓷綠和宣紙／毛玻璃卡片，選「淡墨灰配毛玻璃」）：白天是淡墨灰漸層（#cfc9bf），卡片是半透明毛玻璃（`backdrop-filter: blur`），背面的霧也是灰色；按月亮切到夜晚時底變深藍灰，卡片變成一小片星空（幾顆不會動的小星星，各張錯開）。進到一本相簿時不套這個底。
S14. 圓環看不到的時候（捲到下面去）不轉（省電）。

## 業界怎麼做、我們怎麼超越

### 業界

- animos.app「Showcase Stream」範本（2026-12-07 在 https://animos.app/editor 看）：卡片排成斜的圓環、一直轉。它輸出的是 MP4 影片，影片不能點、讀螢幕軟體讀不到、不能暫停。
- 3D 圓環的做法：David DeSandro《Intro to CSS 3D transforms — Carousel》https://3dtransforms.desandro.com/carousel ——每張卡片 `rotateY(第幾張 × 角度) translateZ(半徑)`，半徑＝(卡片寬 ÷ 2) ÷ tan(π ÷ 張數)。我們照這個做。
- 自己轉的輪播要能停：W3C WAI-ARIA APG Carousel Pattern https://www.w3.org/WAI/ARIA/apg/patterns/carousel/ ——要有停止／繼續轉動的按鈕，滑鼠移上去或鍵盤焦點在裡面時停。WCAG 2.2.2 Pause, Stop, Hide https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html ——自己動超過 5 秒要能停。
- 減少動畫：MDN `prefers-reduced-motion` https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion 。
- 只動 transform／opacity，交給 GPU：web.dev Animations guide https://web.dev/articles/animations-guide 。

### 我們的（哪裡比較好、怎麼量）

1. **能點、讀得出來**（animos 的影片做不到）：每張卡片是真連結，有名稱。量：S4/S5 測試檢查每本相簿剛好一個可 Tab 的連結、名稱對。（這點業界的網頁輪播本來就有，比的是 animos。）
2. **停下來是「慢慢停」**：APG 只說要停，大部分輪播（包括 CSS `animation-play-state: paused`）是一格就停住，看起來突兀。我們讓轉速用指數平滑接近 0（時間常數 0.6 秒）。量：測試算出減速過程每一格的速度只會變小、不會一格掉到 0（`approach` 測試）。（就我所知是新的；至少常見的輪播套件沒有。）
3. **鍵盤焦點轉到正前方、走近的那邊**：一般 3D 圓環 Tab 到背面的卡片就看不到它在哪。量：`frontAngle` 測試——轉的角度永遠在 ±180° 以內。（就我所知是新的。）
4. **不會跳格**：一格最多算 50 毫秒。量：`nextAngle` 測試——停了 5 秒再回來，只轉 50 毫秒的量。（遊戲引擎常見的做法，網頁輪播少見；不算新發明。）
5. **相簿少也是圓環**：少於 10 本就重複排，重複的對讀螢幕和 Tab 隱形。量：`ringSlots` 測試。
6. **雲霧感**：背面的卡片蒙一層紙色薄霧（用 opacity，不用 filter，比較省）。量：`mist` 測試——正前方 0、正後方最濃、左右對稱。

比不過、照業界做的：圓環的幾何（照 DeSandro）、暫停按鈕的語意（照 APG）。

### 不做的（為什麼）

- **嵌 animos 的影片**：影片不能點、不能讀、檔案大。
- **用 GSAP 或 three.js**：CSS 3D 就夠；three.js 要 WebGL、檔案大、照片變成貼圖讀螢幕讀不到。GSAP 專案有，但這裡只需要一個角度每格加一點，自己寫十幾行就好、比較好測。
- **用 CSS `@keyframes` 轉**：最省，但不能「慢慢停」、不能「轉到焦點那張」。
- **滑鼠拖曳轉圓環**：手機上會跟捲動頁面打架；這次不做，之後要再加。
- **完全沒 JavaScript 也列出相簿**：清單在 albums.json，靜態網頁讀不到；要做就得讓後台（tools/asset-sheet.gs）每次加相簿時也改 gallery.html。這次只動相簿頁的檔案，所以先放 `<noscript>` 說明，列為後續。
- **畫卷的圖（assets/scroll/）和產生器（tools/prep_scroll.py）**：素材後台（js/asset-slots.js）還列著它們，那個檔案另一個 session 在改，這次不刪；js/scroll.js 只有相簿用，刪掉。
