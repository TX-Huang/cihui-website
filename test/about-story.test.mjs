// 2026-12-06 使用者：「關於道場那頁參考 netlify 的故事去做」。
// 內容照官網 tzuhuii.netlify.app 的 seed.json（道場定位、母娘法脈、樞理）。
// 2026-12-22 使用者：道場宗旨和七站歷史的草稿「照這樣放」，取代「修行精神」和原本四段年表。
// 規格：
// S1. 「道場緣起」不再是待填：放官網的道場定位那段，下面「母娘法脈」，再下面「道場宗旨」：五句各配一句白話。
// S2. 「慈惠道場誌」是一條直的年表，照年份排：2000 肇基、2003 為眾生祈福、2003 仁德新居、2008 北上桃園、2014 扎根桃園、2024 安座台中、2026 加入玄門。
//     全部直接看得到（官網要點年份才換，手機上要點很多下；我們七段很短，直接排開）。
// S3. 年表下面一塊「樞理 玄秋月」，寫聯繫窗口做什麼。
// S4. 頁面順序：道場緣起 → 主祀神尊 → 慈惠道場誌（2026-12-23 使用者：神尊介紹「放回關於道場」）。
// S5. 新的中文字都能在素材後台改（有 data-t）。
// S6. 年表的樣式在 brand.css：年份用暖金色、左邊一條細金線。
// S7. 宗旨五句在電腦上左邊是句子、右邊是白話；手機上白話排到句子下面。
// S8. 主祀神尊：瑤池金母最大、有圖；九天玄女、中壇元帥、福德正神只有字（2026-12-23 使用者：「不需要圖」）。
//     每位都有：主祀或陪祀、名字、一句是誰、典故、在道場的意義。聖誕日期道場還沒確認，不寫。
// S9. 首頁「認識母娘」「認識道場主祀神尊」「主祀神尊」都連到這一段；從首頁點過來，標題不會被上面的選單蓋住。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const html = read("about.html");
const section = (id) => html.match(new RegExp(`<section id="${id}"[\\s\\S]*?</section>`))?.[0] ?? ""; // nosemgrep: javascript.lang.security.audit.detect-non-literal-regexp.detect-non-literal-regexp -- id 只來自這個檔案寫死的字串
const plain = (s) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, "");

test("S1. 道場緣起放官網的道場定位、母娘法脈，和道場宗旨五句", () => {
  const s = section("origin");
  assert.match(s, /<h2[^>]*>道場緣起<\/h2>/);
  assert.doesNotMatch(s, /todo/, "不再是待填");
  assert.ok(plain(s).includes("慈惠道場以無極瑤池金母為主神，重視修持、教化與責任。"));
  const points = [...s.matchAll(/<h3[^>]*>([^<]+)<\/h3>\s*<p[^>]*>([^<]+)<\/p>/g)].map((m) => [m[1], m[2].slice(0, 8)]);
  assert.deepEqual(points, [
    ["母娘法脈", "承母恩而立，循法"]
  ]);
  assert.match(s, /<h3[^>]*>道場宗旨<\/h3>\s*<dl class="tenets">/);
  const tenets = [...s.matchAll(/<div>\s*<dt[^>]*>([^<]+)<\/dt>\s*<dd[^>]*>([^<]+)<\/dd>\s*<\/div>/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(tenets, [
    ["以道為根", "道是方向。做事先問合不合道，不憑自己的喜好。"],
    ["以矩為律", "矩是規矩。守得住規矩，本身就是修行。"],
    ["以丹為本", "丹是初心。不比誰做得多，只看心有沒有偏。"],
    ["修心立德", "常回頭看自己，說話的口氣、做事的分寸。"],
    ["人靈並進", "先把人做好，靈性才跟得上。"]
  ]);
  const creed = plain(read("index.html").match(/<h2 class="creed">[\s\S]*?<\/h2>/)[0]).split(/[，；。]/).filter(Boolean);
  assert.deepEqual(tenets.map((t) => t[0]), creed, "跟首頁那句一樣");
});

test("S2. 慈惠道場誌照年份排，全部直接看得到", () => {
  const s = section("chronicle");
  assert.match(s, /<h2[^>]*>慈惠道場誌<\/h2>/);
  const items = [...s.matchAll(/<li>\s*<span class="chron-year"[^>]*>(\d{4})<\/span>\s*<h3[^>]*>([^<]+)<\/h3>\s*<p[^>]*>([^<]+)<\/p>\s*<\/li>/g)].map((m) => [m[1], m[2], m[3]]);
  assert.deepEqual(items, [
    ["2000", "肇基", "庚辰年臘月十三，心經安座。從台南仁德、苗栗頭份兩處開始。"],
    ["2003", "為眾生祈福", "SARS 期間，舉辦三天消瘟疫祈福法會。"],
    ["2003", "仁德新居", "農曆十一月十六，母娘新居安座，道場有了自己的家。"],
    ["2008", "北上桃園", "頭份據點遷到桃園龜山。"],
    ["2014", "扎根桃園", "購入民生路現址。"],
    ["2024", "安座台中", "台南據點遷到台中沙鹿。從此桃園、台中，兩處同一個道場。"],
    ["2026", "加入玄門", "加入中華玄門總會，成為聖事聯盟成員。"]
  ]);
  assert.match(s, /<ol class="chronicle">/);
  assert.doesNotMatch(s, /hidden|<button/, "不用點就看得到");
});

test("S3. 年表下面有樞理 玄秋月", () => {
  const s = section("chronicle");
  const m = s.match(/<div class="steward">\s*<h3[^>]*>樞理 玄秋月<\/h3>\s*<p[^>]*>([^<]+)<\/p>/);
  assert.ok(m, "steward block");
  assert.ok(m[1].includes("聯繫窗口"));
});

test("S4. 頁面順序：緣起、主祀神尊、道場誌", () => {
  const order = [...html.matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)].map((m) => m[1]);
  assert.deepEqual(order, ["道場緣起", "主祀神尊", "慈惠道場誌"]);
  assert.doesNotMatch(html, /deityCards|dojoPhotos|js\/page\.js/, "神明卡片、道場照片和排它們的程式都不載");
});

test("S5. 新的字都有 data-t（素材後台能改）", () => {
  for (const id of ["origin", "deities", "chronicle"]) {
    assert.ok(section(id).length > 0, `${id} 存在`);
    for (const m of section(id).matchAll(/<(h2|h3|p|dt|dd)(\s[^>]*|)>/g)) { // 年份只有數字，tag_texts 只標中文字
      assert.match(m[2], /data-t="t\d+"/, `${id}: <${m[1]}${m[2]}>`);
    }
  }
});

test("S6. 年表樣式：年份暖金、左邊細金線", () => {
  const css = read("brand.css");
  assert.match(css, /\.chronicle\s*\{[^}]*border-left:\s*1px solid var\(--brand-gold\)/);
  assert.match(css, /\.chron-year\s*\{[^}]*color:\s*var\(--gold-ink\)/);
});

test("S7. 宗旨五句：電腦左右排，手機上下排", () => {
  const css = read("brand.css");
  assert.match(css, /\.tenets > div\s*\{[^}]*grid-template-columns:\s*6em 1fr/);
  assert.match(css, /@media \(max-width: 520px\) \{\s*\.tenets > div\s*\{\s*grid-template-columns:\s*1fr/);
});

test("S8. 主祀神尊四位：母娘有圖，其他三位只有字", () => {
  const s = section("deities");
  const deities = [...s.matchAll(/<article class="deity[^"]*">[\s\S]*?<\/article>/g)].map((m) => m[0]);
  const field = (a, re) => a.match(re)?.[1] ?? "";
  assert.deepEqual(
    deities.map((a) => [field(a, /<p class="deity-role"[^>]*>([^<]+)</), field(a, /<h3[^>]*>([^<]+)</), (a.match(/<img /g) ?? []).length]),
    [["主祀", "瑤池金母", 1], ["陪祀", "九天玄女", 0], ["陪祀", "中壇元帥", 0], ["陪祀", "福德正神", 0]]
  );
  for (const a of deities) {
    assert.ok(field(a, /<p class="deity-who"[^>]*>([^<]+)</).length > 5);
    assert.match(a, /<dt[^>]*>典故<\/dt>\s*<dd[^>]*>[^<]{20,}<\/dd>/);
    assert.match(a, /<dt[^>]*>在道場<\/dt>\s*<dd[^>]*>[^<]{15,}<\/dd>/);
  }
  assert.match(deities[0], /<img src="assets\/muniang\.webp" alt="瑤池金母神像" width="420" height="630" loading="lazy" \/>/);
  assert.doesNotMatch(plain(s), /聖誕|農曆|\d月/, "日期還沒確認");
});

test("S9. 首頁三個入口都到主祀神尊", () => {
  const home = read("index.html");
  for (const label of ["認識母娘", "認識道場主祀神尊", "主祀神尊"]) {
    const link = [...home.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].find((m) => plain(m[2]).replace(/[↗\d]/g, "") === label);
    assert.equal(link?.[1], "about.html#deities", label);
  }
  assert.match(read("brand.css"), /#deities\s*\{[^}]*scroll-margin-top:/);
});
