// 素材管理後台呼叫 Apps Script（tools/asset-sheet.gs）的地方。規格 docs/asset-admin.md。
// 網址後面加 ?demo=1：試用模式（F4）——不碰 GitHub、不碰試算表，密碼 1234，資料只放在這個分頁的記憶體。
import { SHEET_URL } from "./lamp.js";
import { TEXT } from "./texts.js";
import { TEXT_PAGES } from "./text-slots.js";

export const DEMO_PASSWORD = "1234";

function sheetAssets(url, fetchFn) {
  const post = async (data) => (await fetchFn(url, { method: "POST", body: JSON.stringify(data) })).json();
  return {
    demo: false,
    login: (password) => post({ action: "assetLogin", password }),
    history: (password) => post({ action: "assetHistory", password }),
    replace: (password, path, data, note) => post({ action: "assetReplace", password, path, data, note }),
    revert: (password, row) => post({ action: "assetRevert", password, row }),
    albums: (password) => post({ action: "albumList", password }),
    albumAdd: (password, { albumId, title, date, photos }) => post({ action: "albumAdd", password, albumId, title, date, photos }),
    albumEdit: (password, albumId, title, date) => post({ action: "albumEdit", password, albumId, title, date }),
    albumRemovePhoto: (password, albumId, src) => post({ action: "albumRemovePhoto", password, albumId, src }),
    albumMove: (password, albumId, dir) => post({ action: "albumMove", password, albumId, dir }),
    textList: (password) => post({ action: "textList", password }),
    textSave: (password, key, text) => post({ action: "textSave", password, key, text })
  };
}

// 試用模式的字：讀這個網站自己的網頁（跟 Apps Script 的 textList 一樣的格式）
const BR_MARK = "";
async function demoTextItems() {
  const items = [];
  for (const { file } of TEXT_PAGES) {
    const doc = new DOMParser().parseFromString(await (await fetch(file)).text(), "text/html");
    let heading = "";
    for (const el of doc.body.querySelectorAll("h1, h2, h3, [data-t]")) {
      if (/^H[1-3]$/.test(el.tagName)) heading = el.textContent.trim();
      if (!el.dataset.t) continue;
      const copy = el.cloneNode(true);
      copy.querySelector(".todo-tag")?.remove();
      copy.querySelectorAll("br").forEach((br) => br.replaceWith(BR_MARK)); // 原始碼裡的換行只是空白，<br> 才是換行
      const text = copy.textContent
        .replace(/\s+/g, " ")
        .split(BR_MARK)
        .map((line) => line.trim())
        .join("\n")
        .trim();
      items.push({ key: `${file}#${el.dataset.t}`, page: file, tag: el.tagName.toLowerCase(), text, heading, todo: el.classList.contains("todo") });
    }
  }
  for (const [k, text] of Object.entries(TEXT)) items.push({ key: `js#${k}`, page: "js/texts.js", tag: "js", text, heading: "", todo: false });
  return items;
}

function demoAssets() {
  const albums = [];
  const rows = [];
  let n = 0;
  const log = (action, path, note = "") => rows.push({ row: rows.length + 2, time: new Date().toLocaleString("zh-TW"), action, path, note, commit: "demo", canRevert: true });
  const guard = (password, work) => {
    if (password !== DEMO_PASSWORD) return { ok: false, error: "password" };
    return { ok: true, demo: true, ...work() };
  };
  const findAlbum = (id) => albums.find((a) => a.id === id);
  const edited = new Map();
  return {
    demo: true,
    replaced: new Map(),
    async textList(password) {
      if (password !== DEMO_PASSWORD) return { ok: false, error: "password" };
      const items = await demoTextItems();
      return { ok: true, demo: true, items: items.map((i) => (edited.has(i.key) ? { ...i, text: edited.get(i.key), todo: false } : i)) };
    },
    textSave: async (password, key, text) =>
      guard(password, () => {
        edited.set(key, text);
        log("改字", key, text.slice(0, 20));
        return {};
      }), // 路徑 → data: 網址（管理頁拿來顯示「現在的」）
    login: async (password) => guard(password, () => ({})),
    history: async (password) => guard(password, () => ({ rows: [...rows].reverse() })),
    async replace(password, path, data, note) {
      return guard(password, () => {
        this.replaced.set(path, `data:image/${path.endsWith(".jpg") ? "jpeg" : path.split(".").pop()};base64,${data}`);
        log("換圖", path, note);
        return {};
      });
    },
    async revert(password, row) {
      return guard(password, () => {
        const r = rows.find((x) => x.row === row);
        if (r?.action === "換圖") this.replaced.delete(r.path);
        log("換回", r?.path ?? "", `換回第 ${row} 列`);
        return {};
      });
    },
    albums: async (password) => guard(password, () => ({ albums: structuredClone(albums) })),
    albumAdd: async (password, { albumId, title, date, photos }) =>
      guard(password, () => {
        let album = albumId ? findAlbum(albumId) : null;
        if (!album) albums.push((album = { id: albumId || `demo${++n}`, title: albumId === "dojo" ? "道場照片" : title, date: date || "", photos: [] }));
        for (const p of photos) {
          const url = `data:image/webp;base64,${p.thumb}`;
          album.photos.push({ src: `data:image/webp;base64,${p.full}`, thumb: url, w: p.w, h: p.h, alt: "" });
        }
        log("相簿加照片", `assets/gallery/${album.id}/`, `${album.title} ${photos.length} 張`);
        return {};
      }),
    albumEdit: async (password, albumId, title, date) =>
      guard(password, () => {
        Object.assign(findAlbum(albumId), { title, date });
        log("相簿改名稱", "assets/gallery/albums.json", title);
        return {};
      }),
    albumRemovePhoto: async (password, albumId, src) =>
      guard(password, () => {
        const a = findAlbum(albumId);
        a.photos = a.photos.filter((p) => p.src !== src);
        log("相簿刪照片", "", a.title);
        return {};
      }),
    albumMove: async (password, albumId, dir) =>
      guard(password, () => {
        const i = albums.findIndex((a) => a.id === albumId);
        const j = i + (dir < 0 ? -1 : 1);
        if (j >= 0 && j < albums.length) [albums[i], albums[j]] = [albums[j], albums[i]];
        log("相簿調順序", "assets/gallery/albums.json");
        return {};
      })
  };
}

const forcedDemo = () => {
  try {
    return new URLSearchParams(globalThis.location?.search ?? "").get("demo") === "1";
  } catch {
    return false;
  }
};

export function createAssetStore({ url = forcedDemo() ? "" : SHEET_URL, fetchFn = globalThis.fetch?.bind(globalThis) } = {}) {
  return url ? sheetAssets(url, fetchFn) : demoAssets();
}
