# 小圖示、分享預覽圖、404 頁（2026-12-22）

使用者：「補上」（網站缺分頁小圖示、分享預覽圖、404 頁）。測試：test/share-icon-404.test.mjs。

## 要做到的事

- **F1** 每一頁（信眾看的、後台、短網址 h/、404）的分頁上都有小圖示：深藍底、金色標誌。
- **F2** 小圖示只用標誌上半的圖，不放「慈惠道場」小字：縮到 32 點時字會糊成一團。加到手機桌面用 180 點、四邊滿版的那張。
- **F3** 小圖示由 `tools/make_favicon.py` 從 `assets/brand-logo.png` 做出來，素材後台不能單獨換。
- **O1** 首頁、關於道場、法會活動、服務、相簿的網址貼到 LINE、FB，會有標題、說明和圖。
- **O2** 圖用素材後台那張「LINE 分享時的預覽圖」（assets/og-muniang.jpg），換一次全部頁面一起換。
- **O3** 標題跟分頁標題一樣，說明跟那一頁的 description 一樣，不會兩邊寫不同。
- **E1** 網址打錯時看到道場自己的 404 頁：說找不到、有「回首頁」和同一條選單。
- **E2** 打錯的網址不管有幾層（/cihui-website/a/b/c），404 頁的樣式、圖、連結都要正常。
- **E3** 404 頁不給搜尋引擎收錄；日／夜跟其他頁一樣。

## 業界怎麼做、我們怎麼超越

### 業界

- 分享預覽：Open Graph 的 og:title、og:type、og:image、og:url（https://ogp.me/）。
- 404：GitHub Pages 會自動用根目錄的 404.html（https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site）。

### 我們的

這三樣照業界做，沒有要超越。只多一道檢查：測試會看標題、說明有沒有兩邊寫不同（O3），還有每一頁都有小圖示（F1），以後加新頁漏掉會紅。

### 不做的

- 每一頁各做一張預覽圖：要多維護五張圖，現在一張就認得出是道場。
- 404 頁自動跳回首頁：人會不知道發生什麼事。

## 搬家時要改

`404.html` 的 `<base href="/cihui-website/">` 和各頁的 `og:url`、`og:image` 都寫死現在的網址；換到別的網址要一起改。
