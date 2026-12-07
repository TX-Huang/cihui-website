// 相簿圓環的計算（純函式，畫面在 js/gallery-view.js）。規格 docs/spec-gallery-showcase.md
export const DEG_PER_SEC = 4; // S2：一圈 90 秒
export const MAX_DT_MS = 50; // S3
export const MIN_CARDS = 10; // S4
const MIST_MAX = 0.55;

// https://3dtransforms.desandro.com/carousel
export const ringRadius = (cardWidth, count, gap = 1.18) => (cardWidth * gap) / 2 / Math.tan(Math.PI / count);

export function ringSlots(albumCount) {
  if (albumCount <= 0) return [];
  const copies = Math.max(1, Math.ceil(MIN_CARDS / albumCount));
  return Array.from({ length: copies * albumCount }, (_, k) => ({ album: k % albumCount, clone: k >= albumCount }));
}

const frameSeconds = (dtMs) => Math.min(MAX_DT_MS, Math.max(0, dtMs)) / 1000;

export const nextAngle = (angle, degPerSec, dtMs) => angle + degPerSec * frameSeconds(dtMs);

export const approach = (value, target, dtMs, tauMs) => target + (value - target) * Math.exp((-frameSeconds(dtMs) * 1000) / tauMs);

const wrap180 = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;

export const frontAngle = (index, count, current) => current + wrap180((-index * 360) / count - current);

export const mist = (deg) => ((1 - Math.cos((deg * Math.PI) / 180)) / 2) * MIST_MAX;
