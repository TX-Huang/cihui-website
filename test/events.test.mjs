// 法會活動頁，規格 docs/spec-events.md（E1–E9）
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { untag } from "./untag.mjs";
import { EVENTS, WHO, eventRows, lunarDate, nextTime } from "../js/events.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const page = () => untag(read("events.html"));
const plain = (s) => s.replace(/<[^>]+>/g, "").replace(/\s+/g, "");
const day = (s) => new Date(`${s}T00:00:00Z`);
const iso = (d) => d?.toISOString().slice(0, 10);
const find = (name) => EVENTS.find((e) => e.name === name);

test("E1、E2. 十場照接下來的日子排，每一場都標誰可以參加", () => {
  assert.deepEqual(
    eventRows(EVENTS, day("2026-12-23")).map((r) => [r.when, r.name, r.who]),
    [
      ["國曆一月中下旬", "道場堂慶", "依邀請參加"],
      ["農曆二月十五前的週日", "九天玄女娘娘祝壽", "道場內部典禮"],
      ["農曆四月初六到初八", "四月血盆暨壽生庫錢", "可以登記"],
      ["端午前後", "玄門真君成道紀念法會", "道場前往護持"],
      ["農曆六月初三", "寶華山龍華聖會", "道場前往護持"],
      ["農曆七月十八前的週日", "瑤池金母聖誕祝壽", "歡迎參加"],
      ["農曆八月初八前後，共五天", "玄門八八蟠桃聖會", "可以登記"],
      ["農曆九月初九", "中壇元帥祝壽", "道場內部典禮"],
      ["農曆十月初六", "寶華山堂慶", "道場前往護持"],
      ["農曆十一月初一", "玄門龍華聖會", "道場前往護持"]
    ]
  );
  assert.deepEqual(Object.keys(WHO), ["open", "register", "invite", "inner", "attend"]);
});

test("E3. 農曆換算跟文件上 2026 年的國曆一天不差", () => {
  for (const [month, d, solar] of [[4, 6, "2026-05-22"], [5, 3, "2026-06-17"], [8, 6, "2026-09-16"], [11, 1, "2026-12-09"], [11, 15, "2026-12-23"]]) {
    assert.equal(iso(nextTime({ month, day: d }, day("2026-02-17"))?.start), solar, lunarDate(month, d));
  }
});

test("E3. 國曆的寫法：一天、好幾天、前後、只有月份", () => {
  const rows = Object.fromEntries(eventRows(EVENTS, day("2026-12-23")).map((r) => [r.name, r.solar]));
  assert.equal(rows["九天玄女娘娘祝壽"], "2027 年 3 月 21 日（日）");
  assert.equal(rows["四月血盆暨壽生庫錢"], "2027 年 5 月 11 日（二）到 13 日（四）");
  assert.equal(rows["玄門真君成道紀念法會"], "2027 年 6 月 9 日（三）前後");
  assert.equal(rows["瑤池金母聖誕祝壽"], "2027 年 8 月 15 日（日）");
  assert.equal(rows["玄門八八蟠桃聖會"], "2027 年 9 月 8 日（三）前後");
  assert.equal(rows["道場堂慶"], "2027 年 1 月");
  const crossMonth = eventRows([find("四月血盆暨壽生庫錢")], day("2028-01-01"))[0].solar;
  assert.equal(crossMonth, "2028 年 4 月 30 日（日）到 5 月 2 日（二）");
});

test("E3. 前的週日：過了就換明年；那天自己是週日的年份不寫國曆", () => {
  const muniang = find("瑤池金母聖誕祝壽");
  assert.equal(iso(nextTime(muniang, day("2027-08-15")).start), "2027-08-15", "當天還算");
  assert.equal(iso(nextTime(muniang, day("2027-08-16")).start), "2028-09-03", "隔天就是明年");
  assert.equal(nextTime(muniang, day("2026-08-01")).unsure, true, "2026 年農曆七月十八就是週日");
  assert.equal(eventRows([muniang], day("2026-08-01"))[0].solar, "");
});

test("E3. 好幾天的法會，進行中還是算這一場；閏月不會多算一次", () => {
  const april = find("四月血盆暨壽生庫錢");
  assert.equal(iso(nextTime(april, day("2027-05-13")).start), "2027-05-11");
  assert.equal(iso(nextTime(april, day("2027-05-14")).start), "2028-04-30");
  assert.equal(iso(nextTime({ month: 5, day: 5 }, day("2028-05-29")).start), "2029-06-16", "2028 年閏五月");
});

test("E1. 辦過的排到後面；「前後」的法會，日子過了兩天才算辦完", () => {
  const first = (d) => eventRows(EVENTS, day(d))[0].name;
  assert.equal(first("2027-02-01"), "九天玄女娘娘祝壽");
  assert.equal(first("2027-03-22"), "四月血盆暨壽生庫錢");
  assert.equal(first("2027-09-10"), "玄門八八蟠桃聖會");
  assert.equal(first("2027-09-11"), "中壇元帥祝壽");
  assert.equal(first("2026-08-01"), "瑤池金母聖誕祝壽", "不確定哪一天的，也排在差不多的位置");
});

test("E3. 瀏覽器不會算農曆：不寫國曆，其他照樣有", () => {
  const rows = eventRows(EVENTS, day("2026-12-23"), "gregory");
  assert.equal(rows.length, 10);
  assert.deepEqual(rows.filter((r) => r.solar).map((r) => r.name), ["道場堂慶"]);
});

test("E4. 「接下來」只標一場，而且是信眾可以參加的", () => {
  const next = (d) => eventRows(EVENTS, day(d)).filter((r) => r.next).map((r) => r.name);
  assert.deepEqual(next("2026-12-23"), ["道場堂慶"]);
  assert.deepEqual(next("2027-02-01"), ["四月血盆暨壽生庫錢"]);
  assert.deepEqual(next("2027-05-14"), ["瑤池金母聖誕祝壽"]);
  assert.deepEqual(next("2027-08-16"), ["玄門八八蟠桃聖會"]);
  assert.deepEqual(next("2027-10-01"), ["道場堂慶"]);
});

test("E6、E7. 說明以通知為準，分清楚誰主辦", () => {
  const html = page();
  assert.deepEqual([...html.matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]), ["一年的活動", "母娘聖誕，感恩的時節", "可以登記的法會", "道場的典禮與護持", "怎麼登記"]);
  assert.match(plain(html), /正式日期以道場每年的通知為準/);
  assert.match(plain(html), /友宮主辦/);
  assert.match(plain(html), /中華玄門主辦/);
  assert.match(plain(html), /不能代替醫療/);
});

test("E8. 不公開的不寫：費用、收入、邀請誰的標準", () => {
  const text = plain(page()) + EVENTS.map((e) => e.name + e.note).join("");
  assert.doesNotMatch(text, /\d元|元／|科儀費|天庫|收入|辦理費|重要信眾|契子女費|令旗/);
});

test("E9. 只剩聯絡方式待填", () => {
  const boxes = page().match(/<div class="todo"[^>]*>[\s\S]*?<\/div>/g) ?? [];
  assert.equal(boxes.length, 1);
  assert.match(boxes[0], /電話、LINE/);
});
