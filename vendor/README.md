# 外面的程式庫（首頁動畫用）

放在自己網站裡，不從 CDN 載：不依賴別人的伺服器，也不讓訪客的瀏覽紀錄送到第三方。

| 檔案 | 版本 | 授權 | 來源 |
|---|---|---|---|
| `gsap.min.js` | GSAP 3.15.1 | Standard "No Charge" License（免費、可商用；不能拿來做跟 Webflow 競爭的動畫編輯工具）https://gsap.com/standard-license | npm `gsap/dist/gsap.min.js` |
| `motion.min.js` | Motion 15.0.1 | MIT（`motion-LICENSE.md`） | npm `motion/dist/motion.js` |

升級：在別的資料夾 `npm install gsap motion`，把上面兩個檔案複製過來，改這張表的版本。
