// 首頁的動畫（規格 test/home.test.mjs）：首屏開場用 GSAP 排時間軸，往下滑的淡入用 Motion。
// 一般 <script defer>，不是 module：vendor/ 的 GSAP、Motion 是掛在 window 上的版本（window.gsap、window.Motion）。
(() => {
  const nav = document.getElementById("nav");
  const heroScreen = document.getElementById("heroScreen");
  if (nav && heroScreen && "IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => nav.classList.toggle("on-light", !e.isIntersecting), { rootMargin: "-60px 0px 0px 0px" }).observe(heroScreen);
  }

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  const showAll = () => root.classList.remove("js-motion");
  if (reduce) return;
  if (!window.gsap || !window.Motion) return showAll();

  const ease = [0.22, 0.61, 0.36, 1];
  const opening = gsap.timeline({ defaults: { ease: "power2.out" } });
  opening
    .fromTo("#heroBg", { scale: 1.08 }, { scale: 1, duration: 6, ease: "power1.out" }, 0)
    .fromTo(".hero-logo", { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 1.4 }, 0.3);
  // 大標題（js/home-title.js）寫完，下面的字才出來（H8），而且跟寫字同一個節拍（H10）：
  // 一拍＝寫一個字的時間（home-title.js 的 HOME_MS_PER_CHAR），一拍出來一樣、淡入也是一拍。規格 docs/spec-home-title-write.md
  const BEAT = 1.4;
  const afterTitle = gsap.timeline({ paused: true, defaults: { ease: "power2.out" } });
  afterTitle
    .fromTo(".verse", { opacity: 0 }, { opacity: 1, duration: BEAT }, 0 * BEAT)
    .fromTo(".gold-rule", { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: BEAT, ease: "power3.inOut" }, 1 * BEAT)
    .fromTo(".sub", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: BEAT }, 2 * BEAT)
    .fromTo(".hero .actions", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: BEAT }, 3 * BEAT)
    .fromTo(".scroll-hint", { opacity: 0 }, { opacity: 0.7, duration: BEAT }, 4 * BEAT);
  const title = document.querySelector(".hero h1");
  if (!title || title.classList.contains("done")) afterTitle.play();
  else title.addEventListener("title-done", () => afterTitle.play(), { once: true });
  // 背景分頁、很慢的手機：requestAnimationFrame 會被放慢，字可能一直出不來（H9）
  setTimeout(() => {
    opening.progress(1);
    afterTitle.progress(1);
  }, 15000);

  const heroBg = document.getElementById("heroBg");
  addEventListener("scroll", () => {
    const shift = (Math.min(scrollY, innerHeight) / innerHeight) * 6;
    gsap.to(heroBg, { yPercent: shift, duration: 0.8, overwrite: "auto" });
  }, { passive: true });

  const groups = new Map();
  for (const el of document.querySelectorAll("[data-reveal]")) {
    const box = el.closest(".cards, .tiles, .places, h2, .wrap");
    if (!groups.has(box)) groups.set(box, []);
    groups.get(box).push(el);
  }
  for (const [box, els] of groups) {
    Motion.inView(box, () => {
      Motion.animate(els, { opacity: [0, 1], y: [16, 0] }, { duration: 1.1, delay: Motion.stagger(0.14), ease });
    }, { amount: 0.2 });
  }
})();
