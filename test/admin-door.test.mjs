// 2026-12-06 使用者：「後台連結可以做在一個特別的地方…平常隱藏起來…我不想背網址」，選「選單的慈惠道場按住 3 秒」。
// 做法參考 Android「版本號碼連點 7 下」打開開發者選項：一般人不會這樣按，管理的人記一個動作就好。
// 規格：
// D1. 在選單的「慈惠道場」按住 3 秒 → 打開 admin.html；放開之後那一下不會再跳回首頁。
// D2. 不到 3 秒就放開（或手指滑走、被系統取消）→ 跟平常一樣，點了回首頁，不進後台。
// D3. 按住時不跳出手機的長按選單（複製連結、預覽），不然手機上按不滿 3 秒。
// D4. 給信眾看的五頁（首頁、關於道場、法會活動、服務、相簿）都有這個入口；頁面上還是看不到後台連結（K3）。
// D5. 入口本身還是要密碼：admin.html 只是入口頁，各後台自己要密碼（不靠藏起來保護）。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const door = existsSync(new URL("../js/admin-door.js", import.meta.url)) ? await import("../js/admin-door.js") : {};

// 假的時鐘：手動往前撥
function fakeClock() {
  let now = 0;
  let timers = [];
  return {
    set: (fn, ms) => {
      const t = { at: now + ms, fn };
      timers.push(t);
      return t;
    },
    clear: (t) => {
      timers = timers.filter((x) => x !== t);
    },
    tick(ms) {
      now += ms;
      for (const t of timers.filter((x) => x.at <= now)) {
        timers = timers.filter((x) => x !== t);
        t.fn();
      }
    }
  };
}

function setup() {
  const brand = new EventTarget();
  const clock = fakeClock();
  const went = [];
  door.holdDoor(brand, (url) => went.push(url), 3000, clock);
  const fire = (type) => {
    const e = new Event(type, { cancelable: true });
    brand.dispatchEvent(e);
    return e.defaultPrevented;
  };
  return { clock, went, fire };
}

test("D1. 按住 3 秒打開 admin.html，放開後不跳回首頁", () => {
  const { clock, went, fire } = setup();
  fire("pointerdown");
  clock.tick(2999);
  assert.deepEqual(went, []);
  clock.tick(1);
  assert.deepEqual(went, ["admin.html"]);
  fire("pointerup");
  assert.equal(fire("click"), true, "那一下的 click 被擋掉");
});

test("D2. 不到 3 秒放開、滑走、被取消：照常回首頁，不進後台", () => {
  for (const stop of ["pointerup", "pointerleave", "pointercancel"]) {
    const { clock, went, fire } = setup();
    fire("pointerdown");
    clock.tick(2000);
    fire(stop);
    clock.tick(5000);
    assert.deepEqual(went, [], stop);
    assert.equal(fire("click"), false, `${stop}: click 照常`);
  }
});

test("D2. 進過一次後台，下一次普通點一下還是回首頁", () => {
  const { clock, fire } = setup();
  fire("pointerdown");
  clock.tick(3000);
  fire("pointerup");
  fire("click");
  fire("pointerdown");
  fire("pointerup");
  assert.equal(fire("click"), false);
});

test("D3. 按住時不跳出長按選單", () => {
  const { fire } = setup();
  assert.equal(fire("contextmenu"), true);
  const css = read("pages.css") + read("home.css");
  assert.match(css, /\.brand\s*\{[^}]*-webkit-touch-callout:\s*none/, "iPhone 長按不跳預覽");
});

test("D4. 五頁都有入口，頁面上看不到後台連結", () => {
  for (const f of ["index.html", "about.html", "events.html", "services.html", "gallery.html"]) {
    const html = read(f);
    assert.match(html, /<script type="module" src="js\/admin-door\.js"><\/script>/, f);
    assert.match(html, /<a class="brand" href="index\.html"/, `${f}: 選單有慈惠道場`);
    assert.doesNotMatch(html, /href="admin\.html"/, f);
  }
});
