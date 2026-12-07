// 把四個內頁大標題（h1[data-write]）和首頁大標題（h1[data-brush]）用到的字，筆順檔抓到 assets/strokes/。改了標題、多了新字就再跑一次：
//   node tools/fetch-strokes.mjs
// 資料來源：hanzi-writer-data（Make Me a Hanzi，Arphic Public License，授權檔一起放在 assets/strokes/ARPHICPL.TXT）
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { strokeFile } from "../js/title-write.js";

const DATA = "https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0.1";
const PAGES = ["about.html", "events.html", "services.html", "gallery.html"];
const root = new URL("../", import.meta.url);

mkdirSync(new URL("assets/strokes/", root), { recursive: true });
const chars = new Set();
for (const page of PAGES) {
  const title = readFileSync(new URL(page, root), "utf8").match(/<h1[^>]*\bdata-write\b[^>]*>([^<]*)<\/h1>/)?.[1].trim() ?? "";
  for (const ch of title) chars.add(ch);
}
// 首頁的大標題（h1[data-brush]，一個字一個 <span class="ch">）
const home = readFileSync(new URL("index.html", root), "utf8").match(/<h1[^>]*\bdata-brush\b[^>]*>([\s\S]*?)<\/h1>/)?.[1] ?? "";
for (const ch of home.replace(/<[^>]*>/g, "").trim()) chars.add(ch);
for (const ch of chars) {
  const out = new URL(strokeFile(ch), root);
  if (existsSync(out)) continue;
  const res = await fetch(`${DATA}/${encodeURIComponent(ch)}.json`);
  if (!res.ok) {
    console.log(`${ch}: 沒有筆順資料（那一頁會照舊顯示明體）`);
    continue;
  }
  JSON.parse(await res.clone().text());
  writeFileSync(out, await res.text());
  console.log(`${ch} → ${strokeFile(ch)}`);
}
const licence = new URL("assets/strokes/ARPHICPL.TXT", root);
if (!existsSync(licence)) writeFileSync(licence, await (await fetch(`${DATA}/ARPHICPL.TXT`)).text());
