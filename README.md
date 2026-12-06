# 慈惠道場網站

主祀瑤池金母，陪祀九天玄女、中壇元帥、福德正神。

## 首頁

照官網 tzuhuii.netlify.app 的版面（2026-12-06 重做，規格 `test/home.test.mjs`）：

- 首屏道場照片，「慈惠道場」一字一字浮現（GSAP）
- 往下滑每段慢慢淡入（Motion）
- 選單、主按鈕是霧面玻璃

## 本機預覽

ES modules 需要用伺服器開，不能直接雙擊 index.html：

```bash
python -m http.server 5173
```

然後打開 http://localhost:5173

## 測試

```bash
npm test
```

## 檔案

| 檔案 | 用途 |
|---|---|
| `index.html`、`home.css`、`js/home.js` | 首頁 |
| `vendor/` | GSAP、Motion（版本、授權見 `vendor/README.md`） |
| `js/deities.js` | 四位神明的文字、顏色 |
| `docs/asset-prompts.md` | 生成圖片用的提示詞 |
| `docs/deities-lore.md` | 神明典故研究（附來源） |

## 授權標示

- 經文：《瑤池金母普度收圓定慧解脫真經》節錄，依道場誦本確認用字。
