// 素材後台在瀏覽器裡處理圖的計算（規格 docs/asset-admin.md B、E2）。畫在 canvas 上的部分在 js/asset-admin-view.js。
export const MAX_BYTES = 3 * 1024 * 1024;
const GALLERY_LONG_EDGE = 1800;
const GALLERY_THUMB_HEIGHT = 480;

const MIME = { webp: "image/webp", jpg: "image/jpeg", png: "image/png" };
export const mimeFor = (path) => MIME[String(path).split(".").pop()] ?? "";

// 置中裁切、填滿：回傳原圖要取的那一塊（sx, sy, sw, sh）
export function coverCrop(srcW, srcH, dstW, dstH) {
  const want = dstW / dstH;
  if (srcW / srcH > want) {
    const sw = srcH * want;
    return { sx: (srcW - sw) / 2, sy: 0, sw, sh: srcH };
  }
  const sh = srcW / want;
  return { sx: 0, sy: (srcH - sh) / 2, sw: srcW, sh };
}

export function hasTransparency(rgba) {
  for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) return true;
  return false;
}

export const needsAlphaWarning = (slot, uploadHasAlpha) => slot.alpha && !uploadHasAlpha;

// 存出來的檔能不能送：null＝可以
export function encodedProblem({ path, type, size }) {
  const want = mimeFor(path);
  if (type !== want) return want === "image/webp" ? "no webp" : "wrong type";
  if (size > MAX_BYTES) return "too big";
  return null;
}

export function galleryFull(w, h) {
  const scale = Math.min(1, GALLERY_LONG_EDGE / Math.max(w, h));
  return { w: Math.round(w * scale), h: Math.round(h * scale) };
}

export const galleryThumb = (w, h) => ({ w: Math.round((w * GALLERY_THUMB_HEIGHT) / h), h: GALLERY_THUMB_HEIGHT });

// 字變多一倍以上、而且多超過 10 個字：版面可能會擠（規格 G7）
export const textGrowthWarning = (before, after) => after.length > before.length * 2 && after.length - before.length > 10;
