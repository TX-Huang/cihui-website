// 素材後台「文字」分頁。規格：docs/asset-admin.md 的 G（測試名稱開頭的編號就是規格的編號）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { TEXT } from "../js/texts.js";
import { TEXT_LABELS, TEXT_PAGES } from "../js/text-slots.js";
import { textGrowthWarning } from "../js/asset-image.js";
import { DEITIES } from "../js/deities.js";
import { EVENTS } from "../js/events.js";
import { JIEGAI_BASE, JIEGAI_ADDONS, STOPS } from "../js/blueprint.js";
import { loadScript } from "./fake-sheet.mjs";
import { FakeGitHub } from "./fake-github.mjs";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");
const CJK = /[一-鿿]/;
const VOID = new Set(["br", "img", "input", "meta", "link", "hr", "source", "area", "base", "col", "embed", "track", "wbr"]);
const SKIP = new Set(["script", "style", "head", "noscript", "template", "svg"]);

// 每一段有中文的字，是不是在 data-t 裡（或在待填框、data-no-t 裡）
function untagged(html) {
  const stack = [];
  const out = [];
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<(\/?)([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g)) {
    if (m[0].startsWith("<!--")) continue;
    if (m[4] !== undefined) {
      if (!CJK.test(m[4])) continue;
      const covered = stack.some((s) => s.skip || /\bdata-t="/.test(s.attrs) || /class="[^"]*\btodo\b/.test(s.attrs));
      if (!covered) out.push(m[4].trim().slice(0, 30));
      continue;
    }
    const tag = m[2].toLowerCase();
    if (VOID.has(tag)) continue;
    if (m[1]) {
      while (stack.length && stack.pop().tag !== tag);
    } else if (!m[3].trim().endsWith("/")) {
      stack.push({ tag, attrs: m[3], skip: SKIP.has(tag) || /\bdata-no-t="/.test(m[3]) });
    }
  }
  return out;
}

test("G1/G2. 給信眾看的頁，每一段中文字都標了 data-t（或在待填框、寫了理由的 data-no-t 裡）", () => {
  assert.deepEqual(TEXT_PAGES.map((p) => p.file), ["index.html", "new-home.html", "about.html", "events.html", "gallery.html", "services.html", "services-story.html", "household.html", "lamp.html"]);
  const gsFiles = JSON.parse(/const TEXT_FILES = (\[[^\]]*\]);/.exec(read("tools/asset-sheet.gs"))[1]);
  assert.deepEqual(gsFiles, TEXT_PAGES.map((p) => p.file), "Apps Script 的 TEXT_FILES 跟 js/text-slots.js 一樣");
  const pyPages = JSON.parse(/^PAGES = (\[[^\]]*\])$/m.exec(read("tools/tag_texts.py"))[1]);
  assert.deepEqual(pyPages, gsFiles, "tools/tag_texts.py 的 PAGES 也一樣");
  for (const { file, name } of TEXT_PAGES) {
    assert.match(name, CJK, file);
    assert.deepEqual(untagged(read(file)), [], `${file} 有字沒標到：跑 python -I tools/tag_texts.py`);
  }
});

test("G1. 每頁的 data-t 不重複；data-no-t 都寫了理由", () => {
  for (const { file } of TEXT_PAGES) {
    const html = read(file);
    const ids = [...html.matchAll(/data-t="(t\d+)"/g)].map((m) => m[1]);
    assert.ok(ids.length > 0 || file === "new-home.html", `${file} 沒有可以改的字`);
    assert.equal(new Set(ids).size, ids.length, `${file} 有重複的 data-t`);
    for (const m of html.matchAll(/data-no-t="([^"]*)"/g)) assert.match(m[1], /[一-鿿]{4,}/, `${file} data-no-t 要寫理由`);
  }
  assert.match(read("gallery.html"), /id="scrollEmpty"[^>]*data-no-t=|data-no-t="[^"]*"[^>]*id="scrollEmpty"/, "相簿的空白提示是放照片的位置");
  assert.match(read("about.html"), /id="dojoPhotos"[^>]*data-no-t=|data-no-t="[^"]*"[^>]*id="dojoPhotos"/, "道場照片的位置");
});

test("G4. data-t 那一段裡面只有字和換行；待填框裡只有「待填」小標和字", () => {
  for (const { file } of TEXT_PAGES) {
    const html = read(file);
    for (const m of html.matchAll(/<([a-z0-9]+)\b([^>]*\bdata-t="t\d+"[^>]*)>([\s\S]*?)<\/\1>/g)) {
      const inner = /class="[^"]*\btodo\b/.test(m[2]) ? m[3].replace(/^<span class="todo-tag">待填<\/span>/, "") : m[3];
      assert.match(inner, /^(?:[^<]|<br\s*\/?>)*$/, `${file}: ${m[0].slice(0, 60)}`);
    }
  }
});

test("G6. js/texts.js：第一行註解、export const TEXT = 接一個 JSON 物件、最後是 ;", () => {
  const src = read("js/texts.js");
  const m = /^\/\/[^\n]*\n(?:\/\/[^\n]*\n)*export const TEXT = (\{[\s\S]*\});\n$/.exec(src);
  assert.ok(m, "格式要對，Apps Script 才讀得懂");
  assert.deepEqual(JSON.parse(m[1]), TEXT);
  for (const [k, v] of Object.entries(TEXT)) {
    assert.match(k, /^[a-z0-9.]+$/, k);
    assert.equal(typeof v, "string", k);
  }
});

test("G1. js/texts.js 的每個字都有名稱（哪一頁、哪裡），網頁真的用它", () => {
  assert.deepEqual(Object.keys(TEXT_LABELS).sort(), Object.keys(TEXT).sort());
  for (const [k, [page, label]] of Object.entries(TEXT_LABELS)) {
    assert.match(page, CJK, k);
    assert.match(label, CJK, k);
  }
  for (const id of ["jinmu", "xuannu", "nezha", "tudi"]) {
    for (const field of ["eyebrow", "title", "subtitle", "aside"]) assert.equal(DEITIES[id][field], TEXT[`${id}.${field}`], `${id}.${field}`);
  }
  for (const [i, e] of EVENTS.entries()) {
    assert.equal(e.name, TEXT[`event${i + 1}.name`]);
    assert.equal(e.note ?? "", TEXT[`event${i + 1}.note`]);
  }
  assert.equal(JIEGAI_BASE.desc, TEXT["jiegai.base.desc"]);
  for (const a of JIEGAI_ADDONS) assert.equal(a.who, TEXT[`jiegai.${a.id}.who`]);
  for (const s of STOPS) {
    assert.equal(s.when, TEXT[`stop.${s.id}.when`]);
    assert.equal(s.what, TEXT[`stop.${s.id}.what`]);
  }
});

test("G3. 經文、價錢不在可以改的字裡", () => {
  const all = Object.values(TEXT).join("\n");
  for (const d of Object.values(DEITIES)) assert.ok(!all.includes(d.cloth.trim().slice(0, 12)), "經文不能改");
  assert.ok(!Object.keys(TEXT).some((k) => /price|cloth|sutra|keys/.test(k)));
});

test("G7. 字變多一倍以上（而且多超過 10 個字）要提醒", () => {
  assert.equal(textGrowthWarning("慈悲為懷", "慈悲為懷，護佑眾生"), false, "多 5 個字");
  assert.equal(textGrowthWarning("慈悲為懷，護佑眾生", "慈悲為懷，護佑眾生，願來到這裡的每一個人，心有所安"), true);
  assert.equal(textGrowthWarning("一二三四五六七八九十", "一二三四五六七八九十一二三四五六七八九十"), false, "剛好一倍不算");
});

// ── Apps Script 在假的 GitHub 上真的跑 ──
const PAGE = `<!doctype html>
<html><head><title>關於</title></head><body>
<h1 data-t="t1">關於道場</h1>
<section><h2 data-t="t2">道場緣起</h2>
<div class="todo" data-t="t3"><span class="todo-tag">待填</span>道場怎麼開始的。</div>
<p><span data-t="t4">照片也會放進</span><a href="gallery.html" data-t="t5">相簿</a>。</p>
<div class="beat panel todo" data-t="t6"><span class="todo-tag">待填</span>匯款的帳號。</div>
<p data-t="t7">第一行<br />第二行</p>
</section></body></html>
`;
const TEXTS_JS = '// 說明\nexport const TEXT = {\n  "jinmu.subtitle": "慈悲為懷，護佑眾生"\n};\n';

function setup() {
  const gh = new FakeGitHub({ "about.html": PAGE, "js/texts.js": TEXTS_JS, "js/main.js": "code", "assets/gallery/albums.json": "[]" });
  const gs = loadScript({ github: gh });
  return { gh, gs, post: (data) => gs.post({ password: "apw", ...data }), log: () => gs.sheets.get("素材紀錄")?.rows ?? [] };
}

test("G5. textList：每一段的字（換行還原、待填小標拿掉）、在哪個標題底下；js/texts.js 的字也有", () => {
  const { post } = setup();
  const out = post({ action: "textList" });
  assert.equal(out.ok, true);
  const by = Object.fromEntries(out.items.map((i) => [i.key, i]));
  assert.equal(by["about.html#t1"].text, "關於道場");
  assert.equal(by["about.html#t3"].text, "道場怎麼開始的。");
  assert.equal(by["about.html#t3"].todo, true);
  assert.equal(by["about.html#t3"].heading, "道場緣起");
  assert.equal(by["about.html#t7"].text, "第一行\n第二行");
  assert.equal(by["js#jinmu.subtitle"].text, "慈悲為懷，護佑眾生");
  assert.equal(by["about.html#t4"].tag, "span");
});

test("G5. textSave：只換那一段的字；< > & 變成文字、換行變 <br />；一個 commit、一列紀錄、可以換回", () => {
  const { post, gh, log } = setup();
  assert.equal(post({ action: "textSave", key: "about.html#t7", text: "新的<b>字</b> & 1\n第二行" }).ok, true);
  const html = gh.text("about.html");
  assert.match(html, /<p data-t="t7">新的&lt;b&gt;字&lt;\/b&gt; &amp; 1<br \/>第二行<\/p>/);
  assert.equal(html.replace(/<p data-t="t7">[\s\S]*?<\/p>/, ""), PAGE.replace(/<p data-t="t7">[\s\S]*?<\/p>/, ""), "其他地方一個字都沒動");
  assert.equal(gh.commitCount(), 1);
  const row = log().at(-1);
  assert.equal(row[1], "改字");
  assert.equal(row[2], "about.html#t7");
  const hist = post({ action: "assetHistory" }).rows[0];
  assert.equal(post({ action: "assetRevert", row: hist.row }).ok, true);
  assert.equal(gh.text("about.html"), PAGE);
});

test("G4/G5. 填待填框：「待填」小標和 todo 拿掉，其他 class 留著", () => {
  const { post, gh } = setup();
  assert.equal(post({ action: "textSave", key: "about.html#t3", text: "民國六十年創立。" }).ok, true);
  assert.equal(post({ action: "textSave", key: "about.html#t6", text: "郵局 700 帳號 123" }).ok, true);
  const html = gh.text("about.html");
  assert.match(html, /<div class="" data-t="t3">民國六十年創立。<\/div>|<div data-t="t3">民國六十年創立。<\/div>/);
  assert.match(html, /<div class="beat panel" data-t="t6">郵局 700 帳號 123<\/div>/);
  assert.doesNotMatch(html, /todo/);
});

test("G5/G6. 改 js/texts.js：用 JSON 讀寫，格式不變", () => {
  const { post, gh } = setup();
  assert.equal(post({ action: "textSave", key: "js#jinmu.subtitle", text: '新的"副標"\n' }).ok, true);
  const src = gh.text("js/texts.js");
  const m = /^\/\/ 說明\nexport const TEXT = (\{[\s\S]*\});\n$/.exec(src);
  assert.ok(m, src);
  assert.deepEqual(JSON.parse(m[1]), { "jinmu.subtitle": '新的"副標"' });
  assert.equal(post({ action: "textSave", key: "js#nope", text: "x" }).error, "not found");
});

test("G5/G7. 擋：沒有這段、別的檔、空白、太長", () => {
  const { post, gh } = setup();
  assert.equal(post({ action: "textSave", key: "about.html#t99", text: "x" }).error, "not found");
  assert.equal(post({ action: "textSave", key: "js/main.js#t1", text: "x" }).error, "bad path");
  assert.equal(post({ action: "textSave", key: "lamp-admin.html#t1", text: "x" }).error, "bad path");
  assert.equal(post({ action: "textSave", key: "../about.html#t1", text: "x" }).error, "bad path");
  assert.equal(post({ action: "textSave", key: "about.html#t1", text: "   " }).error, "missing");
  assert.equal(post({ action: "textSave", key: "about.html#t1", text: "字".repeat(2001) }).error, "too long");
  assert.equal(gh.commitCount(), 0);
});

test("G8. 管理頁有「文字」分頁、搜尋框", () => {
  const html = read("asset-admin.html");
  assert.match(html, />文字</);
  assert.match(html, /id="textSearch"/);
  assert.match(read("js/asset-admin-view.js"), /textSave|saveText/);
});
