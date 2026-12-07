# 內頁日／夜主題，夜色像墨暈開（2026-12-07）

使用者看過試看影片（docs/previews/ink-theme-m.mp4、ink-theme-d.mp4）後說：「做，全部內頁」。
測試：test/ink-theme.test.mjs（N1–N10 對應下面每一條）。

## 要做到的事

- **N1** 信眾會看的內頁都有：關於道場、法會活動、相簿、堂慶邀請、光明燈（household）。後台頁不加。服務頁先不加：它是深紫色的故事頁，之後要改成紙色手繪（docs/brief-services-illustrations.md），改完再加。首頁不加，有自己的開場。
- **N2** 右下角一顆 44px 的圓鈕：白天是一彎月亮，夜晚是滿月。按了就換，`aria-label` 說會換成什麼，`aria-pressed` 說現在是不是夜晚。
- **N3** 夜色從按鈕的位置像一滴墨在宣紙上暈開：墨跡的邊緣一邊長、一邊變形（往外爬、前面滲出小墨點），不是同一張圖放大。大約 1.8 秒，從頭到尾一格一格平均播，不會前 0.5 秒就蓋滿（2026-12-07 使用者：「只是一個圖片往左上跑去換色而已，根本沒有動畫的感覺」）。最後一格全滿，而且一格的範圍一定蓋到畫面最遠的角落（`inkSquare`）。換回白天也一樣。
- **N4** 記住選擇（localStorage `cihui-theme`）。沒選過：跟著手機／電腦的深色設定。
- **N5** 不閃：選了夜晚，重新整理或換頁時不會先閃一下白天。主題在 `<head>` 裡、畫面出來之前就決定好（`js/theme-early.js`）。
- **N6** 「減少動畫」或瀏覽器不支援換頁動畫：直接換色，不暈墨。
- **N7** 墨水只在按鈕換主題那一下；換頁時原本的淡入淡出照舊。
- **N8** 夜晚的字看得清楚：內文、次要文字、金色字、標題和底色的對比都至少 4.5（WCAG AA）。
- **N9** 楷書標題（docs/spec-title-write.md）的筆畫跟著字色換，夜晚是淺色。
- **N10** 墨水暈開的連續格子圖 `assets/ink-bleed.webp` 由 `tools/make_ink_bleed.py` 產生（產生時自己檢查：每一格的墨只會多不會少、最後一格全滿），列進 `js/asset-slots.js` 的「不能換」（是遮罩形狀，不是給人看的圖）。

## 業界怎麼做、我們怎麼超越

### 業界

- Codemure「Ink Bleed」（https://github.com/codemure-official/ink-bleed-theme-changer，MIT）：用 html2canvas 把整頁拍成圖（約 200 KB），再用 WebGL 著色器畫墨水暈開。
- 常見的主題切換動畫用 View Transitions API（https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API）讓新畫面從按鈕開一個圓擴散出來。
- 用一整排動畫格子當遮罩、用 `steps()` 一格一格跳，做出墨水、筆刷的轉場：Codrops「Transition Effect with CSS Masks」（https://tympanus.net/codrops/2016/09/29/transition-effect-with-css-masks/）、CodyHouse「Ink Transition Effect」（https://codyhouse.co/gem/ink-transition-effect）。格子是用 After Effects 做好再輸出成圖。
- 深色模式預設跟系統設定（`prefers-color-scheme`），並記住使用者的選擇；這點我們照業界做。

### 我們的

- 用 View Transitions，但形狀換成宣紙上的墨跡，不是圓。不用拍整頁、不用 WebGL：多載的只有一張格子圖，在手機上比較輕。
- 格子圖照 Codrops／CodyHouse 的做法（這點照業界做），但不是用 After Effects 手做：由 `tools/make_ink_bleed.py` 用雜訊算出來，墨跡長的樣子、快慢都能改參數重出；產生時自己檢查「墨只多不少、最後全滿」，不會有一格突然縮回去或最後留一角沒蓋到。
- 第一版（一張墨跡圖放大）錄影一格一格看過：0.5 秒就蓋滿、看起來像圖片滑過去。這版錄影要看到墨跡邊緣在 1.8 秒裡一路在長。
- 不閃（N5）和對比（N8）有測試擋著；N8 用 WCAG 的公式算，不是用眼睛看。

### 不做的

- 照搬 Codemure 的 html2canvas＋WebGL：太重，拍整頁在手機上會卡。
- 用 SVG 濾鏡即時算墨水邊緣：瀏覽器支援不一，換頁動畫的遮罩不能直接用頁面裡的 SVG。
- 後台頁也加：後台是樞理用的工具頁，不需要。
- 一張墨跡圖放大（第一版）：邊緣形狀不會變，看起來是圖片滑過去，不像墨在滲。
