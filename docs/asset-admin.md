# 素材管理後台（asset-admin.html）規格

寫於 2026-12-05。使用者選「全部圖都能換」＋相簿新增照片。測試：`test/asset-admin.test.mjs`（下面每一點的編號就是測試名稱開頭）。

## 怎麼運作（一句話）

管理的人在 `asset-admin.html` 選圖 → 瀏覽器先縮成網站要的大小 → 送到現有的光明燈 Apps Script →
Apps Script 用 GitHub 金鑰把圖 commit 進這個 repo → GitHub Pages（或之後的 Netlify）1～2 分鐘後換好。

```
asset-admin.html ──POST（JSON，圖是 base64）──▶ Apps Script（tools/asset-sheet.gs）
                                                   │ 密碼：設定「素材密碼」
                                                   │ 紀錄：試算表「素材紀錄」分頁
                                                   ▼
                                     GitHub Git Data API（一次改動＝一個 commit）
```

## 要做到的事（可驗證）

### A. 能換哪些圖
- A1 能換的圖列在 `js/asset-slots.js`（下稱「圖位」）：網站用到的每一張單張圖都在裡面，每個圖位寫著中文名稱、在哪一頁、寬高、是不是去背圖。
- A2 測試會掃 html、css、js 裡用到的 `assets/…` 圖：沒列進圖位、也不在「不能換」名單的 → 測試紅。
- A3 不能換（寫明理由）：動畫用的拼圖檔（旁邊有同名 `.json` 的：青鳥、錦鯉、鳳凰飛、風火輪動畫）、影片（`.mp4`）。
- A4 每個圖位記的寬高、去背，跟 repo 裡真的檔案一樣（測試讀檔頭比對）。

### B. 換圖（瀏覽器這邊）
- B1 上傳的圖會被裁成圖位的寬高（置中裁切、填滿），存成跟原檔一樣的格式（webp／jpg／png）。
- B2 去背圖位：上傳的圖沒有透明的地方 → 顯示警告「這張沒有透明背景，換上去會變成方塊」，要再按一次才換。
- B3 存出來超過 3 MB → 不送，請換一張小一點的。
- B4 瀏覽器存不出 webp（舊 Safari）→ 不送，請改用 Chrome。
- B5 換之前先給看「現在的」和「換了以後」並排。

### C. 換圖（Apps Script 這邊）
- C1 每個動作都要「素材密碼」（設定分頁的「素材密碼」那一列，跟光明燈密碼分開）。錯 10 次 10 分鐘內不能試。沒設密碼 → 全部不能用。
- C2 換圖只能換 repo 裡**已經有**的 `assets/` 圖（副檔名 webp／png／jpg），`assets/raw/`、`assets/gallery/` 不行。其他路徑（js、html…）一律拒絕。
- C3 圖的內容要真的是那種格式（看檔頭：webp 是 `RIFF…WEBP`、png 是 `\x89PNG`、jpg 是 `FF D8 FF`），跟副檔名不合 → 拒絕。超過 4 MB → 拒絕。
- C4 一次改動＝一個 commit。更新 main 時不強制（`force: false`）：如果這中間 main 被別人 push 過，這次失敗、回「忙碌，請再按一次」，不會蓋掉別人的。
- C5 每次改動在「素材紀錄」寫一列：時間、動作、路徑、改了哪些檔（每個檔的舊版、新版代號）、commit、備註。

### D. 換回
- D1 紀錄裡每一列都有「換回」：把那次改的每個檔放回改之前的版本（原本沒有的檔就刪掉）。
- D2 那次之後，同一個檔又被改過 → 不能換回，回「後來又改過，請先換回比較新的那次」。
- D3 換回也是一次改動：一個 commit、寫一列紀錄（動作「換回」）。

### E. 相簿
- E1 相簿清單改放 `assets/gallery/albums.json`：`[{id, title, date, photos:[{src, thumb, w, h, alt}]}]`。相簿頁讀它（不再是 `js/gallery.js` 寫死）。
- E2 加照片：瀏覽器把照片縮成長邊最多 1800（看大圖用）和高 480（畫卷上的小圖），webp。手機照片的方向要對。
- E3 Apps Script 給檔名（`assets/gallery/<相簿 id>/<8 碼亂碼>.webp`、`-t.webp`），跟 albums.json 一起一個 commit。
- E4 可以新開相簿（名稱、日期）、改名稱日期、刪一張照片、調相簿順序。刪掉的照片能從紀錄換回（照 D1、D2）。
- E5 相簿 id 固定 `dojo` 的那本叫「道場照片」，跟其他相簿一樣出現在相簿頁（2026-12-06 起「關於道場」頁不再顯示它）。

### F. 管理頁
- F1 跟光明燈管理頁同一種登入（密碼記在分頁，關掉就忘）。
- F2 三個分頁：換圖（照頁面分組）、相簿、紀錄。
- F3 送出後顯示「好了，大約 1～2 分鐘後網站會換好」。
- F4 `?demo=1`：不碰 GitHub、不碰試算表，用瀏覽器暫存假裝成功（給自己試、給我驗畫面）。

### G. 文字（2026-12-05 使用者選「網站上全部的字都能改」）
- G1 能改的字：給信眾看的頁（index、new-home、about、events、gallery、services、services-story、household、lamp）上**寫在網頁裡的字**，每一段都有 `data-t="t<n>"`；
  加上 `js/texts.js` 裡的字（神明頁的標題、副標、說明；法會名稱和備註；服務頁的祭改說明、一年四站）。
- G2 測試會掃上面那些頁：有中文字、沒有 `data-t`、也不在「不能改」名單的那一段 → 測試紅（跟 A2 一樣，新加的字不會漏）。
- G3 不能改（寫明理由）：經文（對過道場誦本，珠簾動畫靠它排重點句）、會自動帶入數字或名字的訊息（例如「已付 NT$…」，改了程式會壞）、價錢（跟付款計算綁在一起）、管理頁、`<head>` 裡的字。
- G4 有 `data-t` 的那一段，裡面只能是字和換行（`<br>`）；夾著連結、粗體的段落，字放在自己的 `<span data-t>` 裡。「待填」框整個是一段：填了以後變成一般的段落（「待填」標籤拿掉）。
- G5 改字：網頁送 `{ key, text }`；Apps Script 在 repo 裡找到那一段（一個檔只能有一個），換掉裡面的字：`& < >` 轉成文字、換行變 `<br />`，其他不動。一次一個 commit、寫一列紀錄、可以換回（照 C4、C5、D）。
- G6 `js/texts.js` 一定長這樣：第一行註解、`export const TEXT = ` 後面接一個 JSON 物件、最後 `;`。Apps Script 用 JSON 讀寫它，不用字串拼接改程式。
- G7 字不能空白、最多 2000 字；比原本多一倍以上時，管理頁提醒「字變多很多，換好後去看一下版面」。
- G8 管理頁多一個「文字」分頁：照頁面分組、每段上面寫它在哪個標題底下、可以打字搜尋。

## 業界怎麼做、我們怎麼超越

### 業界
- **Decap CMS**（原 Netlify CMS）：上傳的檔放進 repo 的 `media_folder`，靠 Git 存。每個編輯的人要有 GitHub 帳號或 Netlify Identity。來源：<https://decapcms.org/docs/configure-decap-cms/>、<https://decapcms.org/docs/netlify-large-media/>
- **TinaCMS**：也有存在 repo 的媒體庫。來源：<https://tina.io/docs/reference/media/repo-based>
- **WordPress「Enable Media Replace」外掛**：換檔、保留網址；只要求「同一種檔案類型」。來源：<https://wordpress.org/plugins/enable-media-replace>
- Cloudinary 這類圖庫廠商主張圖不要放 Git（廠商觀點）。來源：<https://cloudinary.com/blog/editor-friendly-image-transformation-optimized-delivery-cloudinary-decap-cms>

### 我們的
- **照業界做的**：圖存在 repo、一次改動一個 commit、換圖保留同一個網址（同 Enable Media Replace、Decap）。
- **比較好的地方（就我所知是新的，都有測試量）**：
  1. **換上去不會把版面弄壞**：業界只檢查檔案類型；我們把每個位置的寬高、去背記下來，上傳的圖自動裁成一樣大，去背位置換到不透明的圖會擋一次。量法：B1、B2、A4 的測試。
  2. **不用帳號**：Decap 要每個人有 GitHub／Identity 帳號；我們一組密碼就好，金鑰只放在 Apps Script，網頁拿不到。量法：C1 測試；`grep` 網頁檔沒有 token。
  3. **換回不會誤傷、同時改不會互蓋**：直接 git revert 舊的那次，可能把後來的改動一起蓋掉；我們只在「之後沒人改過」時才換回（D2 測試）。兩個人同時加照片、或開發的人同時 push，不會有人的改動不見（C4 測試、TLA+ 模型 `docs/tla/AssetCommit.tla`）。
  4. **漏掉的圖抓得到**：網站新加了圖沒列進圖位，測試會紅（A2）。業界的媒體庫只管你放進去的，不知道網站用了哪些。
  5. **文字**：Decap、Tina 要先把網站改成「內容放在 Markdown／JSON、由產生器組成網頁」才能改字（來源：<https://decapcms.org/docs/configure-decap-cms/>、<https://tina.io/docs/reference/media/repo-based>）。我們的網站是手寫的 HTML，所以直接在 HTML 上標 `data-t`、只換那一段的字，排版、動畫都不動。**照業界做的**：改了就 commit、留紀錄。**比較好的**：不用改網站架構；新加的字沒標到測試會紅（G2）。量法：G2、G5 測試。

### 不做的（和為什麼）
- **動畫拼圖檔、影片**：拼圖檔是很多格動畫排在一張，換成一張照片會壞；影片太大（幾十 MB），Apps Script 一次送不了。要換這些找開發的人。
- **拖拉裁切框**：先用置中裁切＋預覽；真的需要再加。
- **每人一個帳號、權限分級**：使用的人很少，一組密碼夠。
- **Cloudinary 等外部圖庫**：多一個要付錢、要管的服務；圖不多，放 repo 夠。
- **Git LFS**：GitHub Pages 不支援 LFS 的檔。

## 使用者要自己做的（做好之後）
1. GitHub 開一把 fine-grained 金鑰：只選 `TX-Huang/cihui-website`，權限只開 Contents：Read and write。
2. Apps Script：加一個檔 `asset-sheet.gs`（貼上 `tools/asset-sheet.gs`），`lamp-sheet.gs` 換成新版；
   專案設定 → 指令碼屬性 → 新增 `GITHUB_TOKEN`＝那把金鑰。
3. 部署 → 管理部署作業 → 新版本（會多要一次「連到外部服務」的授權）。
4. 試算表「設定」分頁的「素材密碼」打一個密碼。
