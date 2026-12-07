// 堂慶邀請（規格 docs/spec-tangqing.md T1–T20）。規則在 js/celebration.js 的 <celebration-rules>，
// tools/celebration-sheet.gs 有一模一樣的一份（C10 比對）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const has = existsSync(new URL("../js/celebration.js", import.meta.url));
const C = has ? await import("../js/celebration.js") : {};
const read = (p) => (existsSync(new URL(`../${p}`, import.meta.url)) ? readFileSync(new URL(`../${p}`, import.meta.url), "utf8") : "");

const event = { id: "E1", name: "堂慶", when: "2027 年 3 月 14 日（日）上午 10 點", place: "桃園市桃園區民生路878號", deadline: "2027-03-01", message: "" };
const fresh = (x = {}) => ({ id: "i1", hid: "H001", name: "王家", people: 3, reply: "未回覆", count: 0, gift: 0, last5: "", received: 0, voided: false, ...x });

test("C1. 截止日那天結束前都能回覆、改回覆；過了就不行（T5、T6）", () => {
  const { celAfterReply, CEL_REPLY } = C;
  assert.equal(celAfterReply(fresh(), event, "2027-03-01", CEL_REPLY.come, 2).reply, "出席");
  assert.equal(celAfterReply(fresh(), event, "2027-03-02", CEL_REPLY.come, 2), null);
  const away = celAfterReply(fresh(), event, "2027-02-01", CEL_REPLY.away, 0);
  assert.deepEqual([away.reply, away.count], ["不克前來", 0]);
  const back = celAfterReply(away, event, "2027-02-02", CEL_REPLY.come, 4);
  assert.deepEqual([back.reply, back.count], ["出席", 4], "不克前來改成出席");
  assert.equal(C.celClosed(event, "2027-03-02"), true);
  assert.equal(C.celClosed({ ...event, deadline: "" }, "2099-01-01"), false, "沒填截止日：一直可以回");
});

test("C2. 出席人數 1–20 的整數；亂填、作廢的不收（T3、T7）", () => {
  const { celAfterReply, CEL_REPLY } = C;
  for (const n of [0, 21, 1.5, NaN, "3"]) assert.equal(celAfterReply(fresh(), event, "2027-01-01", CEL_REPLY.come, n), null, String(n));
  assert.equal(celAfterReply(fresh({ voided: true }), event, "2027-01-01", CEL_REPLY.away, 0), null);
  assert.equal(celAfterReply(fresh(), event, "2027-01-01", "未回覆", 0), null);
});

test("C3. 隨喜只在不克前來之後；金額 1–1,000,000 整數、末五碼 5 位數字（T4、T17）", () => {
  const { celAfterReply, celAfterGift, CEL_REPLY } = C;
  assert.equal(celAfterGift(fresh(), event, 1200, "12345"), null, "還沒回覆");
  const come = celAfterReply(fresh(), event, "2027-01-01", CEL_REPLY.come, 2);
  assert.equal(celAfterGift(come, event, 1200, "12345"), null, "出席的不問隨喜");
  const away = celAfterReply(fresh(), event, "2027-01-01", CEL_REPLY.away, 0);
  for (const [amt, l5] of [[0, "12345"], [1000001, "12345"], [12.5, "12345"], [600, "1234"], [600, "abcde"]]) assert.equal(celAfterGift(away, event, amt, l5), null, `${amt} ${l5}`);
  const g = celAfterGift(away, event, 600, "01234");
  assert.deepEqual([g.gift, g.last5, g.received], [600, "01234", 0]);
  assert.equal(C.celGiftStatus(g), "已回報");
});

test("C4. 回報過隨喜再改成出席：隨喜那筆不會不見（T5）", () => {
  const { celAfterReply, celAfterGift, CEL_REPLY } = C;
  const g = celAfterGift(celAfterReply(fresh(), event, "2027-01-01", CEL_REPLY.away, 0), event, 3600, "55555");
  const come = celAfterReply(g, event, "2027-01-02", CEL_REPLY.come, 1);
  assert.deepEqual([come.reply, come.gift, come.last5], ["出席", 3600, "55555"]);
});

test("C5. 樞理收隨喜：金額要對；改回未收；收到的不能再改金額（T13）", () => {
  const { celAfterReply, celAfterGift, celAfterReceive, celAfterUnreceive, CEL_REPLY } = C;
  const g = celAfterGift(celAfterReply(fresh(), event, "2027-01-01", CEL_REPLY.away, 0), event, 1000, "11111");
  assert.equal(celAfterReceive(g, 999), null, "畫面上的金額跟現在的不一樣");
  const r = celAfterReceive(g, 1000);
  assert.equal(r.received, 1000);
  assert.equal(C.celGiftStatus(r), "已收到");
  assert.equal(celAfterReceive(r, 1000), null, "不能收兩次");
  assert.equal(celAfterGift(r, event, 2000, "22222"), null, "收到了不能改金額");
  assert.equal(celAfterUnreceive(r).received, 0);
  assert.equal(celAfterUnreceive(g), null);
  assert.equal(celAfterReceive(fresh(), 0), null, "沒有隨喜不能收");
});

test("C6. 作廢：隨喜在路上（回報了還沒收）不能作廢；取消作廢（T7）", () => {
  const { celAfterReply, celAfterGift, celAfterReceive, celAfterVoid, celAfterUnvoid, CEL_REPLY } = C;
  const g = celAfterGift(celAfterReply(fresh(), event, "2027-01-01", CEL_REPLY.away, 0), event, 1000, "11111");
  assert.equal(celAfterVoid(g), null);
  const paidThenVoided = celAfterVoid(celAfterReceive(g, 1000));
  assert.equal(paidThenVoided.voided, true);
  assert.equal(C.celAfterUnreceive(paidThenVoided), null, "作廢的不能改回未收（C9 亂按抓到的）");
  const v = celAfterVoid(fresh());
  assert.equal(v.voided, true);
  assert.equal(celAfterVoid(v), null);
  assert.equal(celAfterUnvoid(v).voided, false);
  assert.equal(celAfterUnvoid(fresh()), null);
});

test("C7. 總計：出席幾戶幾位、不克前來、還沒回、隨喜回報和收到多少；作廢的不算回覆（T12）", () => {
  const list = [
    fresh({ reply: "出席", count: 3 }),
    fresh({ reply: "出席", count: 2 }),
    fresh({ reply: "不克前來", gift: 1200, last5: "11111", received: 1200 }),
    fresh({ reply: "不克前來", gift: 600, last5: "22222" }),
    fresh({ reply: "不克前來" }),
    fresh(),
    fresh({ voided: true, reply: "出席", count: 9 })
  ];
  assert.deepEqual(C.celTotals(list), { homes: 6, come: 2, people: 5, away: 3, none: 1, voided: 1, giftReported: 1800, giftReceived: 1200 });
});

test("C8. 場次資料：名稱、時間、地點必填；截止日 YYYY-MM-DD 或空白；字數有上限（T9）", () => {
  const ok = C.celCleanEvent({ name: " 堂慶 ", when: "三月十四日", place: "桃園", deadline: "2027-03-01", message: "敬邀" });
  assert.deepEqual(ok, { name: "堂慶", when: "三月十四日", place: "桃園", deadline: "2027-03-01", message: "敬邀", map: "" });
  assert.equal(C.celCleanEvent({ name: "", when: "x", place: "x" }), null);
  assert.equal(C.celCleanEvent({ name: "x", when: "x", place: "x", deadline: "3/1" }), null);
  assert.equal(C.celCleanEvent({ name: "x".repeat(41), when: "x", place: "x" }), null);
  assert.equal(C.celCleanEvent({ name: "=x", when: "x", place: "x" }), null, "像公式的不收");
  assert.equal(C.celCleanEvent({ name: "x", when: "x", place: "x", message: "x".repeat(501) }), null);
  assert.equal(C.celCleanEvent({ name: "x", when: "x", place: "x" }).deadline, "");
});

test("C9. 亂按 3000 次：總計永遠跟逐戶加起來一樣，已收不會超過隨喜，作廢的沒有錢在路上", () => {
  const { CEL_REPLY } = C;
  let seed = 7;
  const rnd = (n) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % n);
  const list = Array.from({ length: 6 }, (_, i) => fresh({ id: `i${i}` }));
  const days = ["2027-01-01", "2027-03-01", "2027-03-02"];
  for (let k = 0; k < 3000; k++) {
    const i = rnd(list.length);
    const inv = list[i];
    const ops = [
      () => C.celAfterReply(inv, event, days[rnd(3)], CEL_REPLY.come, 1 + rnd(25)),
      () => C.celAfterReply(inv, event, days[rnd(3)], CEL_REPLY.away, 0),
      () => C.celAfterGift(inv, event, [0, 600, 1200, 3600][rnd(4)], ["12345", "1"][rnd(2)]),
      () => C.celAfterReceive(inv, [inv.gift, 1][rnd(2)]),
      () => C.celAfterUnreceive(inv),
      () => C.celAfterVoid(inv),
      () => C.celAfterUnvoid(inv)
    ];
    list[i] = ops[rnd(ops.length)]() ?? inv;
    for (const x of list) {
      assert.ok(x.received === 0 || x.received === x.gift, "已收是 0 或等於隨喜");
      assert.ok(!(x.voided && x.gift > 0 && x.received === 0), "作廢的沒有錢在路上");
      assert.ok(x.reply !== "出席" || (x.count >= 1 && x.count <= 20));
    }
    const t = C.celTotals(list);
    const live = list.filter((x) => !x.voided);
    assert.equal(t.come + t.away + t.none, live.length);
    assert.equal(t.giftReceived, list.reduce((s, x) => s + x.received, 0));
  }
});

test("C10. js/celebration.js 和 tools/celebration-sheet.gs 的規則一字不差", () => {
  const block = (s) => s.match(/\/\/ <celebration-rules>[\s\S]*?\/\/ <\/celebration-rules>/)?.[0] ?? "";
  const js = block(read("js/celebration.js"));
  assert.ok(js.length > 500, "js 有規則");
  assert.equal(block(read("tools/celebration-sheet.gs")), js);
});

test("C11. 連結、LINE 分享、地圖（T1、T11）", () => {
  const link = C.inviteLink("https://x.github.io/site/celebration-admin.html#list", "abc123DEF456ghi789JK");
  assert.equal(link, "https://x.github.io/site/celebration.html#c=abc123DEF456ghi789JK");
  assert.equal(C.inviteLink("https://x.github.io/site/celebration-admin.html?demo=1", "abcdefgh", true), "https://x.github.io/site/celebration.html?demo=1#c=abcdefgh");
  assert.equal(C.readInviteHash("#c=abc123DEF456ghi789JK"), "abc123DEF456ghi789JK");
  assert.equal(C.readInviteHash("#c=../x"), null);
  assert.equal(C.readInviteHash(""), null);
  const line = C.inviteLineShare("https://x/celebration.html#c=abcdefgh", "116 年堂慶");
  assert.ok(line.startsWith("https://social-plugins.line.me/lineit/share?url="));
  assert.ok(decodeURIComponent(line).includes("116 年堂慶"));
  assert.equal(C.mapLink("桃園市桃園區民生路878號"), "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("桃園市桃園區民生路878號"));
});

const TAICHUNG = "https://maps.app.goo.gl/YkCHXLN9Vgut2tvp9";
const TAOYUAN = "https://maps.app.goo.gl/CJrRPfLH4Y8XZoVt9";

test("C16. 地圖連結：只收 https 的 Google 地圖網址、500 字內；空白可以（T22）", () => {
  const withMap = (map) => C.celCleanEvent({ name: "x", when: "x", place: "x", map });
  for (const ok of [TAICHUNG, "https://goo.gl/maps/abc", "https://www.google.com/maps/place/x", "https://google.com.tw/maps?q=1", "https://maps.google.com/?q=1", "https://www.google.com.tw/maps/@24,121,15z"]) {
    assert.equal(withMap(` ${ok} `)?.map, ok, ok);
  }
  assert.equal(withMap("").map, "");
  assert.equal(withMap(undefined).map, "");
  for (const bad of ["javascript:alert(1)", "http://maps.app.goo.gl/x", "https://evil.com/maps", "https://maps.app.goo.gl.evil.com/x", "https://www.google.com/search?q=x", "https://evil.com/?u=https://maps.app.goo.gl/x", `https://maps.app.goo.gl/${"x".repeat(500)}`]) {
    assert.equal(withMap(bad), null, bad);
  }
});

test("C17. 地圖三個選擇：台中、桃園、自己貼；存的連結認得回是哪個；信眾頁用哪個連結（T21、T23、T24）", () => {
  assert.deepEqual(
    C.CEL_MAPS.map((m) => [m.key, m.label, m.url]),
    [
      ["taichung", "台中道場", TAICHUNG],
      ["taoyuan", "桃園道場", TAOYUAN],
      ["custom", "自己貼 Google 地圖連結", ""]
    ]
  );
  assert.equal(C.mapChoice(TAICHUNG), "taichung");
  assert.equal(C.mapChoice(TAOYUAN), "taoyuan");
  assert.equal(C.mapChoice("https://goo.gl/maps/abc"), "custom");
  assert.equal(C.mapChoice(""), "custom");
  assert.equal(C.mapChoice(undefined), "custom");
  assert.equal(C.mapUrlFor("taoyuan", "ignored"), TAOYUAN);
  assert.equal(C.mapUrlFor("custom", " https://goo.gl/maps/abc "), "https://goo.gl/maps/abc");
  assert.equal(C.eventMapLink({ ...event, map: TAICHUNG }), TAICHUNG);
  assert.equal(C.eventMapLink({ ...event, map: "" }), C.mapLink(event.place), "沒存地圖：照舊用地址搜尋");
  assert.equal(C.eventMapLink(event), C.mapLink(event.place), "舊的場次沒有 map 欄");
});

test("C12. 信眾填的金額、人數：全形數字、逗號都認得；亂填回 null", () => {
  assert.equal(C.cleanAmount("１,２００"), 1200);
  assert.equal(C.cleanAmount(" 600 元"), null);
  assert.equal(C.cleanAmount("600"), 600);
  assert.equal(C.cleanAmount("0"), null);
  assert.equal(C.cleanAmount("12.5"), null);
  assert.equal(C.cleanCount("３"), 3);
  assert.equal(C.cleanCount("21"), null);
  assert.equal(C.cleanCount(""), null);
});

test("C13. 回覆和隨喜在信眾頁上的感謝話（規格第 4 節）", () => {
  assert.match(C.thanksText(fresh({ reply: "出席", count: 2 }), event), /感謝您的回覆，期待 .*與您相聚/);
  assert.match(C.thanksText(fresh({ reply: "不克前來" }), event), /願母娘護佑您闔家平安/);
  assert.match(C.thanksText(fresh({ reply: "不克前來", gift: 600, last5: "12345" }), event), /已收到您的轉帳通知/);
  assert.match(C.thanksText(fresh({ reply: "不克前來", gift: 600, last5: "12345", received: 600 }), event), /感恩您的護持/);
});
