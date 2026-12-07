// 相簿頁（gallery.html）：照片圓環慢轉，點一本相簿進去看照片。規格 docs/spec-gallery-showcase.md
import { loadAlbums, albumHref, pickAlbum, stepIndex } from "./gallery.js";
import { ringRadius, ringSlots, nextAngle, approach, frontAngle, mist, DEG_PER_SEC, MIN_CARDS } from "./showcase.js";

const $ = (id) => document.getElementById(id);
const showcase = $("showcase");
const ring = $("albumRing");
const bar = $("showcaseBar");
const pauseBtn = $("ringPause");
const hint = $("showcaseHint");
const viewer = $("viewer");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const STILL_BLANKS = 4;

function blankCard() {
  const li = document.createElement("li");
  li.setAttribute("aria-hidden", "true");
  const div = document.createElement("div");
  div.className = "album-card is-blank";
  li.append(div);
  return li;
}

const SPEED_TAU_MS = 900;
const FOCUS_TAU_MS = 500;

function albumCard(album, clone) {
  const li = document.createElement("li");
  const a = document.createElement("a");
  a.className = "album-card";
  a.href = albumHref(album.id);
  a.setAttribute("aria-label", album.date ? `${album.title}，${album.date}` : album.title);
  const img = document.createElement("img");
  img.src = album.photos[0].thumb;
  img.alt = "";
  img.decoding = "async";
  const title = document.createElement("strong");
  title.textContent = album.title;
  a.append(img, title);
  if (album.date) {
    const date = document.createElement("span");
    date.textContent = album.date;
    a.append(date);
  }
  if (clone) {
    li.setAttribute("aria-hidden", "true");
    a.tabIndex = -1;
  }
  li.append(a);
  return li;
}

// ── 圓環 ──
const state = { albums: [], cards: [], angle: 0, speed: 0, radius: 0, hovering: false, paused: false, focusIndex: null, focusAngle: 0, visible: true, frame: 0, last: null };
const isRing = () => showcase.classList.contains("is-ring");

function placeCards() {
  const n = state.cards.length;
  if (!n) return;
  state.radius = ringRadius(state.cards[0].offsetWidth, n);
  showcase.style.setProperty("--r", `${state.radius.toFixed(1)}px`);
  state.cards.forEach((li, i) => li.style.setProperty("--rot", `${(i * 360) / n}deg`));
}

function paint() {
  const n = state.cards.length;
  ring.style.setProperty("--a", `${state.angle.toFixed(3)}deg`);
  state.cards.forEach((li, i) => li.style.setProperty("--mist", mist((i * 360) / n + state.angle).toFixed(3)));
}

function tick(now) {
  state.frame = 0;
  const dt = state.last === null ? 0 : now - state.last;
  state.last = now;
  const still = state.paused || state.hovering || state.focusIndex !== null;
  state.speed = approach(state.speed, still ? 0 : DEG_PER_SEC, dt, SPEED_TAU_MS);
  state.angle = state.focusIndex === null ? nextAngle(state.angle, state.speed, dt) : approach(state.angle, state.focusAngle, dt, FOCUS_TAU_MS);
  paint();
  run();
}

function run() {
  if (state.frame || !isRing() || !state.visible) return;
  state.frame = requestAnimationFrame(tick);
}

function halt() {
  cancelAnimationFrame(state.frame);
  state.frame = 0;
  state.last = null;
}

function buildRing() {
  halt();
  const albums = state.albums;
  const ringOn = !reducedMotion.matches;
  if (albums.length) {
    const slots = ringOn ? ringSlots(albums.length) : albums.map((_, k) => ({ album: k, clone: false }));
    state.cards = slots.map((s) => albumCard(albums[s.album], s.clone));
  } else {
    state.cards = Array.from({ length: ringOn ? MIN_CARDS : STILL_BLANKS }, () => blankCard());
  }
  ring.replaceChildren(...state.cards);
  showcase.classList.toggle("is-ring", ringOn);
  hint.hidden = !albums.length;
  bar.hidden = !ringOn;
  if (!ringOn) return;
  try {
    placeCards();
    paint();
    requestAnimationFrame(() => showcase.classList.add("is-ready"));
    run();
  } catch {
    showcase.classList.remove("is-ring");
  }
}

showcase.addEventListener("pointerenter", (e) => {
  if (e.pointerType === "mouse") state.hovering = true;
});
showcase.addEventListener("pointerleave", () => (state.hovering = false));
// 只有鍵盤（:focus-visible）才轉到正前方：滑鼠按下去時卡片不能跑掉
ring.addEventListener("focusin", (e) => {
  const li = e.target.closest("li");
  if (!isRing() || !li || !e.target.matches(":focus-visible")) return;
  state.focusIndex = state.cards.indexOf(li);
  state.focusAngle = frontAngle(state.focusIndex, state.cards.length, state.angle);
});
ring.addEventListener("focusout", (e) => {
  if (!ring.contains(e.relatedTarget)) state.focusIndex = null;
});
pauseBtn.addEventListener("click", () => {
  state.paused = !state.paused;
  pauseBtn.setAttribute("aria-pressed", String(state.paused));
});
reducedMotion.addEventListener("change", buildRing);
new IntersectionObserver(([entry]) => {
  state.visible = entry.isIntersecting;
  if (state.visible) run();
  else halt();
}).observe(showcase);
new ResizeObserver(() => {
  if (isRing()) placeCards();
}).observe(showcase);

// ── 一本相簿 ──
let photos = [];
let albumTitle = "";
function showAlbum(album) {
  photos = album.photos;
  albumTitle = album.title;
  document.title = `${album.title} — 相簿 — 慈惠道場`;
  $("albumTitle").textContent = album.title;
  $("albumDate").textContent = album.date;
  $("albumPhotos").replaceChildren(
    ...album.photos.map((p, i) => {
      const li = document.createElement("li");
      li.style.setProperty("--i", String(Math.min(i, 12)));
      const b = document.createElement("button");
      b.type = "button";
      b.className = "shot";
      b.setAttribute("aria-label", `${album.title}：第 ${i + 1} 張，放大看`);
      const img = document.createElement("img");
      img.src = p.thumb;
      img.alt = p.alt || "";
      img.loading = "lazy";
      img.width = p.w;
      img.height = p.h;
      b.append(img);
      b.addEventListener("click", () => open(i));
      li.append(b);
      return li;
    })
  );
  showcase.hidden = true;
  bar.hidden = true;
  $("albumView").hidden = false;
}

// ── 看大圖 ──
let current = 0;
function show(i) {
  current = i;
  const p = photos[i];
  if (!p) return;
  $("viewerImg").src = p.src;
  $("viewerImg").alt = p.alt || "";
  $("viewerCap").textContent = `${albumTitle}　${i + 1} / ${photos.length}`;
  for (const k of [stepIndex(i, photos.length, 1), stepIndex(i, photos.length, -1)]) new Image().src = photos[k].src;
}
function open(i) {
  show(i);
  if (!viewer.open) viewer.showModal();
}
$("viewerNext").addEventListener("click", () => show(stepIndex(current, photos.length, 1)));
$("viewerPrev").addEventListener("click", () => show(stepIndex(current, photos.length, -1)));
$("viewerClose").addEventListener("click", () => viewer.close());
viewer.addEventListener("click", (e) => {
  if (e.target === viewer) viewer.close();
});
viewer.addEventListener("keydown", (e) => {
  if (e.key === "ArrowRight") show(stepIndex(current, photos.length, 1));
  if (e.key === "ArrowLeft") show(stepIndex(current, photos.length, -1));
});
let touchX = null;
viewer.addEventListener("touchstart", (e) => (touchX = e.touches[0].clientX), { passive: true });
viewer.addEventListener("touchend", (e) => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX;
  touchX = null;
  if (Math.abs(dx) > 40) show(stepIndex(current, photos.length, dx < 0 ? 1 : -1));
});

function render(albums) {
  state.albums = albums;
  const album = pickAlbum(albums, location.search);
  if (album) showAlbum(album);
  else buildRing();
}

loadAlbums().then(render);
window.__debug = {
  ...(window.__debug || {}),
  gallery: { render, state: () => ({ ...state, cards: state.cards.length }) } // 除錯用：換一組相簿看排起來的樣子
};
