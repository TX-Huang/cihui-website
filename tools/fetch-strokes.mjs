// 首頁會照筆順寫的字（大標題 h1[data-brush]、道場宗旨 .phrase），筆順檔抓到 assets/strokes/。改了字就再跑一次：
//   node tools/fetch-strokes.mjs
// 資料來源：hanzi-writer-data（Make Me a Hanzi，Arphic Public License，授權檔一起放在 assets/strokes/ARPHICPL.TXT）
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { strokeFile } from "../js/brush-write.js";

const DATA = "https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1";
const DATA_JP = "https://cdn.jsdelivr.net/npm/hanzi-writer-data-jp@0.0.1";
const MODERN_FORM = new Set("為"); // hanzi-writer-data 的「為」畫成古字形「爲」（規格 C6）
const root = new URL("../", import.meta.url);

mkdirSync(new URL("assets/strokes/", root), { recursive: true });
const page = readFileSync(new URL("index.html", root), "utf8");
const title = page.match(/<h1[^>]*\bdata-brush\b[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "";
const creed = [...page.matchAll(/<span class="phrase"[^>]*>([^<]*)<\/span>/g)].map((m) => m[1]).join("");
const chars = new Set(`${title.replace(/<[^>]*>/g, "")}${creed}`.match(/\p{Script=Han}/gu));
for (const ch of chars) {
  const out = new URL(strokeFile(ch), root);
  if (existsSync(out)) continue;
  const res = await fetch(`${MODERN_FORM.has(ch) ? DATA_JP : DATA}/${encodeURIComponent(ch)}.json`);
  if (!res.ok) {
    console.log(`${ch}: 沒有筆順資料（那一段會照舊顯示原本的字）`);
    continue;
  }
  JSON.parse(await res.clone().text());
  writeFileSync(out, await res.text());
  console.log(`${ch} → ${strokeFile(ch)}`);
}
const licences = { "ARPHICPL.TXT": `${DATA}/ARPHICPL.TXT`, "LGPL.txt": `${DATA_JP}/licenses/LGPL.txt`, "COPYING.txt": `${DATA_JP}/licenses/COPYING.txt` };
for (const [name, from] of Object.entries(licences)) {
  const file = new URL(`assets/strokes/${name}`, root);
  if (!existsSync(file)) writeFileSync(file, await (await fetch(from)).text());
}
