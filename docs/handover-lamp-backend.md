# 交接：光明燈登記 ↔ Google 試算表（給後端／NAS 同步的人和他的 AI）

寫於 2026-11-29。程式版本：`main` 的 `dbd0816`。這份只寫「看程式確認過的事」；沒確認的都標了 **（未確認）**。

---

## 0. 一段話講完

慈惠道場網站（GitHub Pages 上的純靜態網頁，沒有自己的伺服器）有一套「光明燈登記」。
**所有資料都存在一份 Google 試算表**，網頁透過一支 **Google Apps Script**（`tools/lamp-sheet.gs`，部署成「網頁應用程式」）讀寫它。
現在要做的是：**把這份試算表的資料同步到道場的 NAS**。
建議做法是「NAS 定時從 Google 單向拉資料」，試算表仍然是唯一的正本（理由在第 8 節）。

---

## 1. 整體架構

```
 信眾的手機                     樞理（管理的人）
 ┌──────────────┐              ┌───────────────────┐
 │ lamp.html    │ 個人連結版    │ lamp-link.html    │ 做個人連結、改燈的名目
 │ household.html│ 一戶一連結版  │ lamp-admin.html   │ 匯入 Excel、看各戶、對帳、作廢、退款
 └──────┬───────┘              └─────────┬─────────┘
        │  fetch（GET / POST，body 是 JSON 字串、不設 Content-Type → text/plain，免 CORS 預檢）
        ▼                                ▼
 ┌─────────────────────────────────────────────────────┐
 │ Google Apps Script 網頁應用程式（tools/lamp-sheet.gs） │
 │  執行身分：擁有者「我」；誰可以存取：「所有人」          │
 │  doGet / doPost → 依 action 分派                       │
 │  寫入時用 LockService 鎖（同時兩個要求不會寫錯列）       │
 └───────────────────────┬─────────────────────────────┘
                         ▼
 ┌─────────────────────────────────────────────────────┐
 │ Google 試算表（道場的 Google 帳號擁有）                │
 │ 分頁：登記｜燈的名目｜設定｜家戶｜家戶明細｜異動紀錄      │
 └───────────────────────┬─────────────────────────────┘
                         ▼  （要新做的）
                 ┌───────────────┐
                 │  NAS（單向拉）  │
                 └───────────────┘
```

- 網站網址：https://tx-huang.github.io/cihui-website/
- 原始碼：GitHub `TX-Huang/cihui-website`，分支 `main`。
- Apps Script 網址寫在 `js/lamp.js` 的 `SHEET_URL`（這個網址本來就公開在網頁原始碼裡）。
- **試算表本身的 ID 不在程式碼裡**：要跟擁有者（道場的 Google 帳號）拿。

### 兩套登記（同一份試算表）

| | 個人連結版（2026-11-24） | 一戶一連結版（2026-11-26～29，**主要在用**） |
|---|---|---|
| 信眾頁 | `lamp.html#<base64url>` | `household.html#h=<編號>` |
| 樞理頁 | `lamp-link.html` | `lamp-admin.html` |
| 寫到 | 「登記」分頁 | 「家戶」「家戶明細」「異動紀錄」分頁 |
| 流程 | 信眾照建議或自己選燈 → 送出一列 | 樞理匯入 Excel → 每戶一個連結 → 信眾核對、同意 → 轉帳、回報末五碼 → 樞理對帳 |

---

## 2. 檔案地圖

| 檔案 | 做什麼 |
|---|---|
| `tools/lamp-sheet.gs` | **後端全部在這裡**（680 行）。試算表結構、API、狀態規則、密碼、鎖。 |
| `js/lamp-store.js` | 前端呼叫 API 的地方（`sheetStore`）。另有「試用模式」（`?demo=1`，資料存在瀏覽器 localStorage，不碰試算表）。 |
| `js/household.js` | 一戶一連結的計算：讀 Excel、分戶、算錢、狀態規則（`<shared-rules>`）。 |
| `js/lamp.js` | 個人連結版：燈的名目、連結編碼、送出的資料格式；`SHEET_URL`。 |
| `js/lamp-admin-view.js` | 樞理管理頁畫面。Excel 用 SheetJS 0.18.5（cdnjs）在瀏覽器裡讀，**檔案本身不會上傳**，只送整理好的 JSON。 |
| `js/household-view.js` | 信眾核對、付款頁畫面。 |
| `js/admin-session.js` | 樞理密碼記在 sessionStorage（分頁關掉就忘）。 |
| `test/household.test.mjs` | 一戶一連結的規格（第 1～10 點）和測試。 |
| `test/lamp-sheet-run.test.mjs` | 用假的試算表在 Node 裡**真的跑** `lamp-sheet.gs`，跟試用模式比對結果。 |
| `test/lamp.test.mjs` | 個人連結版的規格和測試。 |

跑測試：`npm test`（Node 內建測試，目前 332 個全過）。沒有 eslint；檢查語法用 `node --check <檔案>`。

---

## 3. 試算表結構

所有分頁在第一次用到時，腳本會自己建、自己寫標題列（第 1 列）。
讀取都用 `getDisplayValues()`（拿「畫面上看到的字」）。

### 3.1 「家戶」— 一戶一列（主表）

欄位順序固定（`HOME_HEADER`）。**新欄位只能加在最後面**，舊欄位不能移動（程式用欄位位置讀寫）。

| 欄 | 名稱 | 內容 |
|---|---|---|
| A | 編號 | 20 碼英數亂碼（UUID 去掉 `-` 取前 20）。**就是信眾連結裡的那串，等於通行證**。主鍵。 |
| B | 戶號 | 樞理用的 `H001`、`H002`…（`/^H\d{3,}$/`）。一戶一個、永遠不改。再匯入時用它比對同一戶。 |
| C | 戶名 | |
| D | 地址 | |
| E | 人數 | |
| F | 光明燈合計 | 元 |
| G | 祭改合計 | 元（祭改價錢空白＝另計，這裡是 0） |
| H | 應付金額 | F + G |
| I | 狀態 | 待確認／已確認／已回報付款／已付款／待退款／已作廢（有下拉選單） |
| J | 確認時間 | 信眾按「同意」的時間 |
| K | 付款方式 | 目前只有「轉帳」 |
| L | 帳號末五碼 | 存成文字（前面加 `'`），5 位數字 |
| M | 回報付款時間 | |
| N | 已收款金額 | 空白＝0 |
| O | 收款時間 | |
| P | 備註 | 程式不寫，給人用 |
| Q | 建立時間 | |
| R | 作廢時間 | **有值＝作廢了**（程式用這格判斷，不是看狀態欄） |
| S | 最後一筆收款 | 「改回未收」只扣這筆 |
| T | 資料版本 | 每次再匯入 +1；信眾頁送出時帶版本，不一樣就擋（`changed`） |

### 3.2 「家戶明細」— 每個人的每盞燈、每項祭改一列

`編號｜順序｜姓名｜生日｜時辰｜生肖｜地址｜類別｜項目｜大小｜金額`

- `編號` 對到「家戶」A 欄。**一戶有很多列**。
- `類別`：`光明燈` 或 `祭改`。`大小`：`大燈`／`小燈`（祭改空白）。`金額`：祭改沒設價錢時寫「另計」。
- `生日` 照 Excel 原樣存成文字（例如民國年 `060/01/01`），前面加 `'`，避免 Google 改成西元日期。
- **再匯入同一戶時，這戶的舊明細會被刪掉、換成新的**（列號會變）。同步時請用「編號」當鍵、每次整戶重抓，不要用列號。

### 3.3 「異動紀錄」— 只會往下加（append-only）

`時間｜動作｜戶號｜編號｜狀態（前）｜狀態（後）｜應付（前）｜應付（後）｜已收（前）｜已收（後）｜備註`

動作有：匯入新增、匯入更新、作廢、取消作廢、全部作廢、已收到款項、改回未收、已退款、信眾同意、信眾回報轉帳。
狀態和錢**真的有變**才記。很適合當同步的「增量來源」（用已讀到第幾列當游標）。

### 3.4 「登記」— 個人連結版，每登記一次一列（append-only）

`時間｜姓名｜新信眾（是/否）｜農曆生日｜地址｜照樞理建議（是/否）｜登記的燈｜樞理建議的燈｜編號`

- 燈寫成「大燈・元神光采、小燈・身體健康」這種字串。
- `編號` 是前端產生的送出編號，用來擋重複送出（同編號第二次回 `repeat: true`）。
- 舊信眾只留名字；新信眾才有生日（`民國70年 農曆四月初五 子時`，不知道時辰寫「吉時」）和地址。

### 3.5 「燈的名目」

A 欄大燈、B 欄小燈，第 2～7 列，各最多 6 個，每個最多 20 字。樞理可以直接改。

### 3.6 「設定」— **有機密，不要同步**

A 欄名稱、B 欄值。**B1 是樞理的管理密碼（明文）**。其他：大燈價錢 3600、小燈價錢 1200、祭改價錢、銀行名稱、銀行代碼、帳號、戶名、信用卡手續費 2.8%、收款條碼圖片網址。

---

## 4. API（Apps Script 網頁應用程式）

- 一律回 JSON：成功 `{ ok: true, … }`，失敗 `{ ok: false, error: "<代號>" }`。HTTP 狀態碼都是 200，**要看 `ok`**。
- Google 會先回 302 轉址，要跟著轉（`fetch` 會自己跟；`curl` 要加 `-L`）。
- POST：body 是 JSON 字串。用 curl 時用 `--data '<json>' -L`，**不要加 `-X POST`**（會拿到 411）。
- 「要密碼」＝要帶 `password`（設定!B1）。**連錯 10 次，10 分鐘內誰都不能試**（CacheService，鎖的是整支腳本，不分來源）；對一次就歸零。

| action | 方法 | 要密碼 | 送什麼 | 回什麼 |
|---|---|---|---|---|
| `lamps` | GET `?action=lamps` | 否 | | `{ big:[…], small:[…] }` |
| `household` | GET `?action=household&id=<編號>` | 否（編號就是通行證） | | `{ household, settings }`，見下 |
| `login` | POST | 是 | `{password}` | `{ok}` |
| `setLamps` | POST | 是 | `{password, big:[], small:[]}` | `{ok}` |
| `register` | POST | 否 | `{id, name, newcomer, birth, address, followed, lamps:[], suggested:[]}` | `{ok}` 或 `{ok, repeat:true}` |
| `importHouseholds` | POST | 是 | `{password, households:[…]}`（最多 500 戶） | `{made:[{id,hid,name}], updated:[…], skipped:[hid]}` |
| `listHouseholds` | POST | 是 | `{password}` | `{households:[…], prices}`（這裡 `people` 是人數） |
| `markPaid` | POST | 是 | `{password, id, paid:true/false, seen}` | `{household}` |
| `voidHousehold` / `unvoidHousehold` | POST | 是 | `{password, id}` | `{household}` |
| `voidAll` | POST | 是 | `{password}` | `{voided:[…], kept:[…]}` |
| `refundHousehold` | POST | 是 | `{password, id, seen}` | `{household}` |
| `confirmHousehold` | POST | 否 | `{id, version}` | `{household}` |
| `reportPayment` | POST | 否 | `{id, last5, version}` | `{household}` |

`seen`＝樞理畫面上看到的金額；跟伺服器算的不一樣就拒絕（別人剛改過，請重新整理）。

**`household` 物件**（`homeFromValues`）：
`{ id, hid, name, address, people, total, status, paid, lastReceived, version, voided, method, last5, reportedAt, paidAt }`
`?action=household` 時 `people` 是陣列：`[{ name, birth, hour, zodiac, address, lamps:[{name, size:"big"|"small"}], jigai:[字串] }]`；
`settings`＝`{ prices:{big, small, jigai, cardFee}, bank:{name, code, account, holder}, qr }`（不含密碼）。

**匯入的 `households[]` 格式**：
`{ hid, name, address, people:[{ name, birth, hour, zodiac, address, lamps:[{name, size}], jigai:[…] }] }`
金額**由伺服器照「設定」的價錢重算**，不信前端送來的數字。

**錯誤代號**：`password`、`locked`、`no password`、`not found`、`changed`、`voided`、`state`、`not confirmed`、`last5`、`invalid`、`size`、`names changed`、`missing`、`too many`、`bad json`、`unknown`。

---

## 5. 狀態和錢的規則（最重要，不要繞過）

規則寫在 `<shared-rules>` 這段，**`js/household.js` 和 `tools/lamp-sheet.gs` 各一份，一字不差**（測試 10h 會比對）。

- 狀態是**照錢算出來的**，不是隨便設的：
  - 作廢了：還有收過錢 → 待退款；沒有 → 已作廢。
  - 沒作廢：已收 > 應付 → 待退款；已收 = 應付且 > 0 → 已付款；還欠錢 → 照流程（待確認 → 已確認 → 已回報付款）。
- 「已回報付款」＝錢在路上：不能再匯入更新、不能作廢。
- 測試 10j 隨機亂按 2 萬次，確認錢永遠對得上。

**所以：不要直接改試算表的「狀態」「應付金額」「已收款金額」「作廢時間」「最後一筆收款」「資料版本」**。要改就走 API。NAS 那邊**不要寫回**這些欄位。

---

## 6. 安全和個資

- 資料有：姓名、農曆生日、時辰、生肖、地址、付款末五碼。屬於個人資料，NAS 上請**限制存取權限**、不要放公開分享資料夾。（台灣個資法的具體義務：**未確認**，請道場自己判斷。）
- 「家戶」的**編號＝信眾連結的通行證**：拿到編號就能看那一戶、按同意、回報付款。同步到 NAS 後要當成機密。
- 「設定」分頁有**明文管理密碼**和銀行帳號：**不要同步**，或至少排除 B1。
- 不要把樞理的密碼給 NAS 用（打錯會把樞理鎖 10 分鐘，而且密碼一換同步就壞）。

---

## 7. 部署和維運

- 改了 `tools/lamp-sheet.gs` → 貼進試算表的 Apps Script → **部署 → 管理部署作業 → 鉛筆 → 版本選「新版本」→ 部署**（網址不變）。只按儲存、或沒選「新版本」，線上不會變（2026-11-29 實際踩過）。
- 第一次部署：擁有者要在編輯器裡手動跑一次 `doGet` 授權，不然網頁會拿到 403「需要存取權」。
- 想知道線上是不是新版：POST `{"action":"voidHousehold","id":"probe","password":""}`。回 `unknown`＝舊版；回 `password`＝新版（會用掉 1 次密碼嘗試）。

---

## 8. 要做的：同步到 NAS

### 8.1 已知的、還要問的

**已知**：NAS 是 **QNAP**，使用者用手機 App **Qfile Pro** 看 NAS 上的檔案。
所以最後的產出應該是「放在 NAS 共用資料夾裡、用 Qfile Pro 打得開的檔案」（例如 `.xlsx` 或 `.csv`）。Qfile Pro 能不能直接預覽 `.xlsx`：**（未確認）**。

**還要問**：
1. NAS 型號、QTS 版本？有沒有 Container Station（Docker）？
2. 檔案要放哪個共用資料夾、檔名怎麼取、要給誰看？
3. 多久同步一次（每小時？每天？）可以接受多舊的資料？
4. 只要備份（單向），還是 NAS 上改了也要回到試算表？
5. 要不要留歷史版本（每天一份快照）？留多久？

### 8.2 建議做法：NAS 定時從 Google 單向拉（試算表是正本）

1. 在 Google Cloud 建一個**服務帳戶**，只開 Sheets API 唯讀權限（`spreadsheets.readonly`）。
2. 試算表「共用」給服務帳戶的 email，權限「檢視者」。
3. QNAP 跑排程腳本，用 Sheets API `spreadsheets.values.get` 或 `batchGet` 讀：
   - 「家戶」「家戶明細」「燈的名目」：每次**整份快照**（最多約 500 戶，量很小）。家戶以「編號」當鍵；明細以「編號」分組整戶換掉。
   - 「異動紀錄」「登記」：append-only，可以記「上次讀到第幾列」做增量。
   - **不讀「設定」**。
4. 讀取時注意：
   - 用 `valueRenderOption=FORMATTED_VALUE` 才會跟腳本的 `getDisplayValues()` 看到的一樣（生日是文字、末五碼保留前導 0）。
   - 時間欄是試算表的日期，顯示格式和時區跟著試算表設定 **（未確認是哪個時區，請看試算表「檔案 → 設定」）**。
   - 空白的「已收款金額」＝0。「作廢時間」有值＝作廢。
5. 寫成 `.xlsx`（或 `.csv`）放進 NAS 的共用資料夾，用 Qfile Pro 就看得到。建議每次寫成新檔再改名蓋掉舊檔，避免有人正好打開到寫一半的檔。

**在 QNAP 上怎麼定時跑**（QNAP 官方 FAQ：[How to add jobs to crontab to schedule a job](https://www.qnap.com/en/how-to/faq/article/how-to-add-jobs-to-crontab-to-schedule-a-job)）：
- 直接改 `/etc/config/crontab`（不要用一般的 `crontab -e`），再跑 `crontab /etc/config/crontab && /etc/init.d/crond.sh restart`。
- 腳本要設成可執行。
- QNAP 說更新韌體後重開機，crontab 可能被蓋掉，所以更新後要檢查排程還在。
- 腳本要跑在 Docker（Container Station）裡的話，怎麼搭配 cron：這次沒查到 QNAP 官方說法 **（未確認）**。

為什麼這樣做：
- **不用改 `lamp-sheet.gs`、不用重新部署**，網站完全不受影響。
- 不用樞理的密碼，不會把她鎖住。
- 唯讀權限：NAS 的程式壞了也改不到正本。
- 單向：狀態和錢的規則只在 Apps Script 裡，NAS 寫回會繞過規則和鎖（第 5 節）。

### 8.3 業界怎麼做、我們怎麼超越

- **業界**：用 Google Sheets API ＋服務帳戶讀試算表，是 Google 官方文件寫的標準做法（https://developers.google.com/sheets/api/guides/concepts 、https://developers.google.com/workspace/guides/create-credentials#service-account ）。**這兩個連結是憑記憶寫的，這次沒有重新打開確認。**
- **QNAP 自己的 HBS 3（Hybrid Backup Sync）不適合**：QNAP 官方 FAQ 說 Google 試算表在雲端硬碟裡只是「捷徑（連結）」，不是真的檔案，建議的處理是把它們排除掉，而不是轉成 .xlsx（[QNAP FAQ](https://www.qnap.com/en/how-to/faq/article/why-hbs-sync-to-google-drive-error-with-cloud-storage-service-failed-to-create-file-with-google-docs)）。也有使用者回報 HBS 3 的單向同步只能從 NAS 往外，不能從 Google 雲端硬碟拉回 NAS（[QNAP 社群](https://community.qnap.com/t/one-way-file-sync-from-google-drive-to-the-nas/4998)）。所以用 HBS 3 直接同步雲端硬碟，拿不到試算表的內容。
- **我們的**：照業界做，沒有宣稱超越。多做的是用「異動紀錄」當增量來源、以「編號」當鍵整戶替換明細。這是配合這份試算表的結構，不是新發明。
- **不做的**：
  - 在 Apps Script 加一個 `export` API 給 NAS 叫：要用樞理密碼（會鎖人），又要重新部署，還多一個公開的資料出口。
  - 雙向同步：會繞過狀態規則和鎖，錢會對不上。
  - 用 QNAP HBS 3 同步 Google 雲端硬碟：拿不到試算表內容（上面的 QNAP FAQ）。
  - 直接把 NAS 掛成網站後端：網站在 GitHub Pages，NAS 在道場內網，要開對外連線，風險和維護都更大。

### 8.4 驗收（做完要能驗證的句子）

1. 樞理在 `lamp-admin.html` 把某戶按「已收到款項」，下一次同步後，NAS 上那戶的狀態是「已付款」、已收金額正確。
2. 再匯入同一個戶號、減少一盞燈後，NAS 上那戶的明細少一列，沒有殘留舊的明細。
3. NAS 上找不到管理密碼（「設定」B1）。
4. 同步程式用的 Google 帳號沒有寫入權限（拿它去改一格會被拒絕）。
5. 生日在 NAS 上還是民國年的原字（例如 `060/01/01`），不是西元日期；末五碼 `01234` 沒有掉前面的 0。
6. 同步失敗（網路斷、權限被拿掉）時有通知，不會靜靜地停在舊資料。
7. 用手機 Qfile Pro 打開 NAS 上的檔案，看得到最新一次同步的資料。
8. QNAP 更新韌體、重開機後，排程還在。

---

## 9. 目前還沒做、或已知的限制

- 信用卡（綠界）還沒接，只有轉帳。畫面上的 +2.8% 只是顯示。
- 個人連結版的「登記」分頁格式比較簡單，樞理之前說不好整理到她的 Excel，所以後來改做一戶一連結版。
- 2026-11-24 有一筆測試登記「測試（可刪）」、還有 H999「測試甲（可刪）」，同步時可能會看到，可以刪掉。
