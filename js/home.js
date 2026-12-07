// 首頁的動畫（規格 test/home.test.mjs）：首屏開場用 GSAP 排時間軸，往下滑的淡入用 Motion。
// 一般 <script defer>，不是 module：vendor/ 的 GSAP、Motion 是掛在 window 上的版本（window.gsap、window.Motion）。
(() => {
  const nav = document.getElementById("nav");
  const hero = document.querySelector(".hero");
  if (nav && hero && "IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => nav.classList.toggle("on-light", !e.isIntersecting), { rootMargin: "-60px 0px 0px 0px" }).observe(hero);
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
  // 大標題（js/home-title.js）寫完，下面的字才出來（docs/spec-home-title-write.md H8）
  const afterTitle = gsap.timeline({ paused: true, defaults: { ease: "power2.out" } });
  afterTitle
    .fromTo(".verse", { opacity: 0 }, { opacity: 1, duration: 1.4 }, 0)
    .fromTo(".gold-rule", { opacity: 0, scaleX: 0 }, { opacity: 1, scaleX: 1, duration: 1.4, ease: "power3.inOut" }, 0.4)
    .fromTo(".sub, .hero .actions", { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 1.2, stagger: 0.3 }, 0.8)
    .fromTo(".scroll-hint", { opacity: 0 }, { opacity: 0.7, duration: 1.2 }, 1.6);
  const title = document.querySelector(".hero h1");
  if (!title || title.classList.contains("done")) afterTitle.play();
  else title.addEventListener("title-done", () => afterTitle.play(), { once: true });
  // 背景分頁、很慢的手機：requestAnimationFrame 會被放慢，字可能一直出不來（H9）
  setTimeout(() => {
    opening.progress(1);
    afterTitle.progress(1);
  }, 10000);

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
