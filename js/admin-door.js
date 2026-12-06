// 藏起來的後台入口：選單的「慈惠道場」按住 3 秒打開 admin.html（規格 test/admin-door.test.mjs D1–D5）
export function holdDoor(target, go, wait = 3000, clock = { set: setTimeout, clear: clearTimeout }) {
  const { set, clear } = clock; // 瀏覽器的 setTimeout 用 clock.set(...) 呼叫會 Illegal invocation，要單獨呼叫
  let timer = null;
  let opened = false;
  const stop = () => {
    if (timer) clear(timer);
    timer = null;
  };
  target.addEventListener("pointerdown", () => {
    stop();
    opened = false;
    timer = set(() => {
      timer = null;
      opened = true;
      go("admin.html");
    }, wait);
  });
  for (const type of ["pointerup", "pointerleave", "pointercancel"]) target.addEventListener(type, stop);
  target.addEventListener("click", (e) => {
    if (!opened) return;
    opened = false;
    e.preventDefault();
  });
  target.addEventListener("contextmenu", (e) => e.preventDefault());
}

const brand = globalThis.document?.querySelector(".pill .brand");
if (brand) holdDoor(brand, (url) => location.assign(url));
