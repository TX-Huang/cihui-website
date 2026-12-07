// 相簿的照片清單在 assets/gallery/albums.json，由素材管理後台（asset-admin.html → tools/asset-sheet.gs）寫。
// 每本相簿：{ id, title, date, photos: [{ src, thumb, w, h, alt }] }（規格 docs/asset-admin.md E1）
export const ALBUMS_URL = "assets/gallery/albums.json";
export const DOJO_ALBUM_ID = "dojo";

// 沒照片的相簿不排；欄位不對的照片跳過（壞一張不會整本不見）
export function visibleAlbums(list) {
  if (!Array.isArray(list)) return [];
  const okPhoto = (p) => p && typeof p.src === "string" && typeof p.thumb === "string" && p.w > 0 && p.h > 0;
  return list
    .map((a) => ({ id: String(a?.id ?? ""), title: String(a?.title ?? ""), date: String(a?.date ?? ""), photos: (Array.isArray(a?.photos) ? a.photos : []).filter(okPhoto) }))
    .filter((a) => a.photos.length);
}

export const albumHref = (id) => `gallery.html?album=${encodeURIComponent(id)}`;

export function pickAlbum(albums, search) {
  const id = new URLSearchParams(search).get("album");
  return (id && albums.find((a) => a.id === id)) || null;
}

export const stepIndex = (i, n, dir) => (((i + dir) % n) + n) % n;

// 後台換了以後要馬上看得到：不用瀏覽器存著的舊清單
export async function loadAlbums(fetchFn = globalThis.fetch?.bind(globalThis)) {
  try {
    const res = await fetchFn(ALBUMS_URL, { cache: "no-cache" });
    return res.ok ? visibleAlbums(await res.json()) : [];
  } catch {
    return [];
  }
}
