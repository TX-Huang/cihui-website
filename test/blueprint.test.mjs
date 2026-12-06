// 服務頁＝「從容修行的年度藍圖」（素材：assets/raw/LINE_NOTE_261115_1～10.jpg，道場的簡報）。
// 使用者 2026-11-15 選了「一年的旅程」：從上往下捲，就是從元旦走到年底。
//
// 規格：
// 1. 順序：理念 → 三層護持 → 元旦・光明燈 → 新春・祭改 → 核心交集（兩團光合在一起） → 農曆八月・蟠桃盛會 → 不定期・母娘聖誕與週年慶 → 全年平安藍圖 →
//    預約與聯絡（還沒給，維持「待填」）
// 2. 價錢只寫在 js/blueprint.js 一個地方，跟簡報一樣：
//    小燈 $1,200、大燈 $3,600；祭改 $700，加選 祈還福 $800、補運 $300、補家運 $300、補考運 $300、補財庫 $1,100。
//    網頁上直接寫出來（沒有 JavaScript 也看得到），而且要跟 js/blueprint.js 一致
// 3. 祭改小問答：勾自己的情況，對應的加選項目亮起來；基本的祭改一定有；下面寫合計。
//    什麼都不勾＝$700；勾「學子」和「從商」＝ 祭改＋補考運＋補財庫＝$2,100
// 4. 旁邊有一條「一年」細線，標著元旦、新春、八月、不定期；捲到哪一站亮到哪一站。
//    背景顏色跟著季節慢慢換（兩站之間平滑地混，不會一下切過去）
// 5. 三層護持：中間是核心項目、中圈是自由參加、外圈是隨喜功德（說明一直都看得到）。
//    2026-11-16 使用者：不要提示字（「從核心防護到隨喜感恩。點一圈…」整行拿掉）；
//    滑鼠移到哪一圈，那一圈亮，右邊那一列的字也一起亮；滑鼠移到右邊那一列也一樣。
//    移開後留在最後亮的那一層（滑過中間的空隙不會閃回去）。
//    手機沒有滑鼠：點一下也會亮；鍵盤移到名字上也會亮
// 6. 光明燈：一張運勢線的圖，舊年運勢線往下、新年運勢線往上，在元旦交會（新年那條是金色）。
//    2026-11-16 使用者：「點燈看看」的小動畫差別太小，拿掉（按鈕、那團燈光、「示意」的說明都拿掉）
// 7. 核心交集：光明燈（金）和祭改（粉）兩團光。2026-11-16 使用者：要做成動畫，「完整的防護」不能跟後面的字疊在一起（很亂）。
//    捲到這一段時自動播（約 3.5 秒）：兩團光從分開慢慢合成一團 →
//    「光明燈」「新春祭改」兩個字在兩團光碰到之前就淡掉 → 合起來以後「完整的能量防護」才慢慢出現。
//    兩組字任何時候都不會同時看得到。沒有 JavaScript、或要求減少動畫：直接是合起來的樣子。
//    2026-11-16 使用者：可以重複播放 → 每次捲回這一段就從頭播（先完全離開畫面、再大半進到畫面）。
//    回到開頭只在完全看不到的時候發生（不會在眼前跳回去）。
//    2026-11-16 使用者：要循環播放 → 在畫面裡就一直循環：合起來 → 停一下 → 慢慢倒著分開
//    （先淡掉「完整的能量防護」，兩團光分開後名字才出現）→ 停一下 → 再合起來。整圈都很順，沒有跳回去的地方
// 11. 全年平安藍圖（2026-11-16 使用者選 A「一年的線」）：一條從元旦到歲末的線，四站放在真的時間上
//     （元旦在最左、新春離它不遠、農曆八月約在七成的地方）。「不定期」不是一個點，是沿著整年的一條淡粉帶子（隨時都能回娘家）。
//     顏色照三層護持：核心（元旦、新春）實心金點、自由（八月）空心金圈、隨喜（不定期）淡粉帶子。
//     捲到這裡（大半看得到、停 0.3 秒）時，光從元旦慢慢走到歲末（約 3 秒）；光走到哪一站，那一站才亮。
//     每次捲回來都從頭走一次（完全看不到時才回到開頭，跟核心交集一樣）。沒有 JavaScript、或要求減少動畫：整條直接是亮的。
//     點任何一站，慢慢捲回上面那一段。「祭改與祈福模組」改成「祭改與祈福」（「模組」像電腦用語）。
//     加一句：核心只要小燈 $1,200 ＋ 祭改 $700，一年 $1,900 起（數字跟 js/blueprint.js 一樣）。
//     手機上字不會疊在一起（線上面放元旦、八月，線下面放新春、不定期；右半邊的字往左長），最窄的 320 寬也一樣，字也不會斷行。
//     2026-11-16 審查：線上的點也能點（點是連結的一部分）；點了以後鍵盤的位置跟著過去；
//     光還沒走到的站只是點變灰、字變淡一點，字還是看得清楚（不整個變透明）；列印時整條是亮的。
// 9. 沒有 JavaScript 時，只有互動才有用的東西（祭改的合計）不顯示，其他內容照樣看得到
// 10. 用語照簡報原文（2026-11-15 審查：「核心交集」不叫「兩盞光合一」，「一家之主代表祈求」不加字）
// 8. 動畫都很慢、很順（優雅不躁動）；要求減少動畫時不動。
//    這一頁是內頁「捲動時不動」的例外（使用者要互動、動畫）；動畫寫在 js/blueprint-view.js，不放進共用的 js/page.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { LAMPS, JIEGAI_BASE, JIEGAI_ADDONS, STOPS, jiegaiPlan, money, seasonMix, railStop, tierAt, handover, handoverPaths, mergeAt, mergeFrame, MERGE_MS, viewCue, mergeLoop, LOOP_MS, coreFrom, yearFrame, YEAR_MS, stopAt } from "../js/blueprint.js";

// 2026-12-06：舊的服務頁刪了（現在 services.html 是故事版，見 test/services-story.test.mjs）。這裡只留 js/blueprint.js 的價錢和計算。

test("prices match the temple's slides, in one place", () => {
  assert.deepEqual(
    LAMPS.map((l) => [l.name, l.price]),
    [
      ["小燈", 1200],
      ["大燈", 3600]
    ]
  );
  assert.deepEqual([JIEGAI_BASE.name, JIEGAI_BASE.price], ["祭改", 700]);
  assert.deepEqual(
    JIEGAI_ADDONS.map((a) => [a.name, a.price]),
    [
      ["祈還福", 800],
      ["補運", 300],
      ["補家運", 300],
      ["補考運", 300],
      ["補財庫", 1100]
    ]
  );
});

test("money is written like the slides", () => {
  assert.equal(money(700), "$700");
  assert.equal(money(1200), "$1,200");
  assert.equal(money(12000), "$12,000");
});

test("祭改 quiz: the base is always in; picked situations add their item; the total adds up", () => {
  const none = jiegaiPlan([]);
  assert.deepEqual(none.items.map((i) => i.name), ["祭改"]);
  assert.equal(none.total, 700);
  const two = jiegaiPlan(["bucaiku", "bukaoyun"]);
  assert.deepEqual(two.items.map((i) => i.name), ["祭改", "補考運", "補財庫"], "always in the slide's order");
  assert.equal(two.total, 2100);
  const all = jiegaiPlan(JIEGAI_ADDONS.map((a) => a.id));
  assert.equal(all.total, 700 + 800 + 300 + 300 + 300 + 1100);
  assert.equal(jiegaiPlan(["buyun", "buyun", "nope"]).total, 1000, "duplicates and unknown ids are ignored");
});

test("the rail lights the stop you are at (none before the first)", () => {
  const marks = [1000, 2000, 3000, 4000];
  const vh = 800;
  assert.equal(railStop(100, marks, vh), -1, "still in the intro");
  assert.equal(railStop(1000, marks, vh), 0);
  assert.equal(railStop(1400, marks, vh), 0, "closer to the first stop");
  assert.equal(railStop(1600, marks, vh), 1, "closer to the second stop");
  assert.equal(railStop(9000, marks, vh), 3, "past the last stop");
});

test("season colours blend smoothly from stop to stop (no jumps)", () => {
  const marks = [100, 600, 1100, 1600];
  assert.deepEqual(seasonMix(0, marks), { a: 0, b: 0, w: 0 }, "before the first stop");
  assert.deepEqual(seasonMix(5000, marks), { a: 3, b: 3, w: 0 }, "after the last stop");
  const mid = seasonMix(350, marks);
  assert.equal(mid.a, 0);
  assert.equal(mid.b, 1);
  assert.ok(Math.abs(mid.w - 0.5) < 1e-9, "halfway is an even mix");
  // 一路捲下去，「現在混到哪」一直往前、沒有跳
  let prev = 0;
  for (let y = 0; y <= 1800; y += 5) {
    const m = seasonMix(y, marks);
    const pos = m.a + m.w * (m.b - m.a);
    assert.ok(pos >= prev - 1e-9, `moves forward at ${y}`);
    assert.ok(pos - prev < 0.05, `no jump at ${y}`);
    prev = pos;
  }
});

test("three tiers: centre is core, middle ring is free to join, outer ring is 隨喜", () => {
  const R = 200;
  assert.equal(tierAt(0, 0, R), "core");
  assert.equal(tierAt(40, 30, R), "core");
  assert.equal(tierAt(0, 110, R), "free");
  assert.equal(tierAt(-120, -90, R), "joy");
  assert.equal(tierAt(0, 230, R), null, "outside the rings");
});

test("handover curves: last year's energy falls, the new year's rises, they cross at 元旦 (the middle)", () => {
  const { old, fresh } = handover(40);
  assert.equal(old.length, 41);
  for (let i = 1; i <= 40; i++) {
    assert.ok(old[i] <= old[i - 1], "old falls");
    assert.ok(fresh[i] >= fresh[i - 1], "new rises");
  }
  assert.ok(old[0] > 0.8 && fresh[0] < 0.2);
  assert.ok(old[40] < 0.2 && fresh[40] > 0.8);
  assert.ok(Math.abs(old[20] - fresh[20]) < 1e-9, "cross in the middle");
});

test("全年平安藍圖: the light walks slowly from 元旦 to 歲末; a stop lights only when the light reaches it", () => {
  assert.ok(YEAR_MS >= 2500 && YEAR_MS <= 4000, `${YEAR_MS} ms`);
  const ats = [0, 0.1, 0.7, 1]; // 不定期 = 整年，光走完才亮
  const start = yearFrame(0, ats);
  assert.equal(start.lit, 0);
  assert.equal(start.head, 0, "the walking light fades in");
  assert.deepEqual(start.on, [true, false, false, false], "元旦 lights as the light sets off");
  const end = yearFrame(YEAR_MS, ats);
  assert.deepEqual(end, { lit: 1, head: 0, on: [true, true, true, true] }, "all lit at 歲末, the walking light gone");
  assert.deepEqual(yearFrame(YEAR_MS * 3, ats), end, "stays lit");
  assert.equal(yearFrame(YEAR_MS / 2, ats).head, 1, "the walking light is bright on the way");
  let prev = start;
  for (let t = 16; t <= YEAR_MS + 16; t += 16) {
    const f = yearFrame(t, ats);
    assert.ok(f.lit >= prev.lit && f.lit - prev.lit < 0.03, `walks smoothly, never back (${t} ms)`);
    assert.ok(Math.abs(f.head - prev.head) < 0.06, `the walking light fades smoothly (${t} ms)`);
    f.on.forEach((on, i) => assert.equal(on, f.lit >= ats[i], `stop ${i} lights exactly when reached (${t} ms)`));
    prev = f;
  }
});

