// 光明燈登記：跟 Google 試算表（tools/lamp-sheet.gs）讀寫。規格在 test/lamp.test.mjs 第 11 點。
// 試算表還沒開通（SHEET_URL 是空的）：試用模式——名目只存在這台裝置、密碼 1234、登記不會真的送出。
import { SHEET_URL, DEMO_PASSWORD, DEMO_CATALOG, cleanCatalog } from "./lamp.js";
import {
  DEFAULT_PRICES,
  CARD_FEE_RATE,
  STATUS,
  householdTotal,
  canUpdate,
  canVoidInBatch,
  afterUpdate,
  afterVoid,
  afterUnvoid,
  afterReceive,
  afterUnreceive,
  afterRefund,
  afterConfirm,
  afterReport
} from "./household.js";

const DEMO_KEY = "cihui-lamp-demo-catalog";

function safeStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // 瀏覽器不給存：試用模式每次都從頭開始
  }
}

function demoStore(storage) {
  const read = () => {
    try {
      const saved = storage?.getItem(DEMO_KEY);
      return saved ? cleanCatalog(JSON.parse(saved)) : cleanCatalog(DEMO_CATALOG);
    } catch {
      return cleanCatalog(DEMO_CATALOG);
    }
  };
  const login = (password) => (password === DEMO_PASSWORD ? { ok: true } : { ok: false, error: "password" });
  return {
    demo: true,
    loadCatalog: async () => read(),
    checkPassword: async (password) => login(password),
    async saveCatalog(password, catalog) {
      const ok = login(password);
      if (!ok.ok) return ok;
      try {
        if (!storage) throw new Error("no storage");
        storage.setItem(DEMO_KEY, JSON.stringify(cleanCatalog(catalog)));
        return { ok: true };
      } catch {
        return { ok: false, error: "storage" }; // 存不了（私密瀏覽）：不假裝存好
      }
    },
    register: async () => ({ ok: true, demo: true }),
    sourceRows: async (password) => (login(password).ok ? { ok: true, sheets: [{ name: "工作表1", rows: DEMO_SOURCE }] } : login(password)),
    ...demoHouseholds(storage, login)
  };
}

// ── 一戶一個連結（2026-11-26）：試用模式存在這台裝置 ──
const DEMO_HOMES_KEY = "cihui-lamp-demo-households";
// 試用模式的「光明燈道親資料」（跟真的試算表同一種格式，人名地址是假的）
const DEMO_SOURCE = [
  ["uid", "", "生 日", "時辰", "光明燈項目", "生肖", "祭改項目", "", "地 址", "金額"],
  ["H90101", "試用甲", "61.09.18", "巳", "家運昌隆", "鼠", "", "", "範例市一路1號", "3600"],
  ["H90101", "試用甲", "61.09.18", "巳", "身體健康", "鼠", "", "", "範例市一路1號", "1800"],
  ["H90102", "試用乙", "65.07.25", "吉", "元神光采", "龍", "偏沖太歲", "", "範例市一路1號", "1800"],
  ["H90201", "試用丙", "53.11.01", "酉", "財運亨通", "龍", "", "", "範例市二路2號", "3600"]
];
const DEMO_SETTINGS = {
  prices: { ...DEFAULT_PRICES, cardFee: CARD_FEE_RATE },
  bank: { name: "範例銀行（試用）", code: "000", account: "0000-1234-5678", holder: "慈惠道場（試用）" },
  qr: ""
};

function demoHouseholds(storage, login) {
  const norm = (h) => ({ paid: 0, lastReceived: 0, voided: false, version: 1, method: "", last5: "", ...h });
  const all = () => {
    try {
      return JSON.parse(storage?.getItem(DEMO_HOMES_KEY) ?? "[]").map(norm);
    } catch {
      return [];
    }
  };
  const save = (list) => {
    if (!storage) throw new Error("no storage");
    storage.setItem(DEMO_HOMES_KEY, JSON.stringify(list));
  };
  const saved = (list, answer) => {
    try {
      save(list);
    } catch {
      return { ok: false, error: "storage" };
    }
    return answer;
  };
  const summary = ({ people, ...h }) => ({ ...h, people: people.length });
  // rule：shared-rules 的 afterXxx；回傳 null = 這一戶現在不能這樣做。
  // version：信眾看到的資料版本，樞理剛更新過就擋下來（"changed"，信眾頁會重新讀）
  const change = (id, rule, error = "state", version) => {
    const list = all();
    const at = list.findIndex((x) => x.id === id);
    if (at < 0) return { ok: false, error: "not found" };
    if (version !== undefined && version !== list[at].version) return { ok: false, error: "changed" };
    const next = rule(list[at]);
    if (!next) return { ok: false, error: list[at].voided ? "voided" : error };
    list[at] = next;
    return saved(list, { ok: true, household: summary(next) });
  };
  const guarded = (password, id, rule, error) => {
    const ok = login(password);
    return ok.ok ? change(id, rule, error) : ok;
  };
  return {
    // 規格第 9、10 點：戶號建過的整戶換新（連結不變，照錢重算狀態）；錢在路上的跳過
    async importHouseholds(password, households) {
      const ok = login(password);
      if (!ok.ok) return ok;
      const list = all();
      const made = [];
      const updated = [];
      const skipped = [];
      for (const h of households) {
        const at = h.hid ? list.findIndex((o) => o.hid === h.hid) : -1;
        const fresh = { name: h.name, address: h.address, people: h.people };
        const total = householdTotal(h).total;
        if (at >= 0 && !canUpdate(list[at])) {
          skipped.push(list[at].hid);
        } else if (at >= 0) {
          list[at] = { ...afterUpdate(list[at], total), ...fresh };
          updated.push({ id: list[at].id, hid: list[at].hid, name: list[at].name });
        } else {
          const id = (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, "").slice(0, 20);
          list.push(norm({ id, hid: h.hid ?? "", ...fresh, total, status: STATUS.pending }));
          made.push({ id, hid: h.hid ?? "", name: h.name });
        }
      }
      return saved(list, { ok: true, made, updated, skipped });
    },
    async listHouseholds(password) {
      const ok = login(password);
      return ok.ok ? { ok: true, households: all().map(summary), prices: DEMO_SETTINGS.prices, catalog: cleanCatalog(DEMO_CATALOG) } : ok;
    },
    // seen：樞理畫面上寫的金額（跟現在的不一樣就不記）
    markPaid: async (password, id, paid, seen) => guarded(password, id, paid ? (h) => afterReceive(h, seen) : afterUnreceive),
    voidHousehold: async (password, id) => guarded(password, id, afterVoid),
    unvoidHousehold: async (password, id) => guarded(password, id, afterUnvoid),
    refundHousehold: async (password, id, seen) => guarded(password, id, (h) => afterRefund(h, seen)),
    async voidAll(password) {
      const ok = login(password);
      if (!ok.ok) return ok;
      const list = all();
      const voided = [];
      const kept = [];
      list.forEach((h, i) => {
        if (canVoidInBatch(h)) {
          list[i] = afterVoid(h);
          voided.push(h.hid || h.id);
        } else if (!h.voided) kept.push(h.hid || h.id);
      });
      return saved(list, { ok: true, voided, kept });
    },
    async loadHousehold(id) {
      const h = all().find((x) => x.id === id);
      return h ? { ok: true, household: h, settings: DEMO_SETTINGS } : { ok: false, error: "not found" };
    },
    confirmHousehold: async (id, version) => change(id, afterConfirm, "state", version),
    reportPayment: async (id, last5, version) => change(id, (h) => afterReport(h, last5), "not confirmed", version)
  };
}

// 送到試算表：內容是純文字（瀏覽器不用先問一次）；回答是 { ok, … }
function sheetStore(url, fetchFn) {
  const post = async (data) => (await fetchFn(url, { method: "POST", body: JSON.stringify(data) })).json();
  return {
    demo: false,
    async loadCatalog() {
      const out = await (await fetchFn(`${url}?action=lamps`)).json();
      if (!out?.ok) throw new Error("names not read");
      return cleanCatalog(out);
    },
    checkPassword: (password) => post({ action: "login", password }),
    saveCatalog: (password, catalog) => post({ action: "setLamps", password, big: catalog.big, small: catalog.small }),
    register: (entry) => post(entry),
    importHouseholds: (password, households) => post({ action: "importHouseholds", password, households }),
    listHouseholds: (password) => post({ action: "listHouseholds", password }),
    markPaid: (password, id, paid, seen) => post({ action: "markPaid", password, id, paid, seen }),
    loadHousehold: async (id) => (await fetchFn(`${url}?action=household&id=${encodeURIComponent(id)}`)).json(),
    confirmHousehold: (id, version) => post({ action: "confirmHousehold", id, version }),
    reportPayment: (id, last5, version) => post({ action: "reportPayment", id, last5, version }),
    voidHousehold: (password, id) => post({ action: "voidHousehold", password, id }),
    unvoidHousehold: (password, id) => post({ action: "unvoidHousehold", password, id }),
    voidAll: (password) => post({ action: "voidAll", password }),
    refundHousehold: (password, id, seen) => post({ action: "refundHousehold", password, id, seen }),
    sourceRows: (password) => post({ action: "sourceRows", password })
  };
}

// 網址後面加 ?demo=1：強制試用模式（試算表開通後，還是可以在自己的手機上練習、不會寫進試算表）
const forcedDemo = () => {
  try {
    return new URLSearchParams(globalThis.location?.search ?? "").get("demo") === "1";
  } catch {
    return false;
  }
};

export function createStore({ url = forcedDemo() ? "" : SHEET_URL, fetchFn = globalThis.fetch?.bind(globalThis), storage = safeStorage() } = {}) {
  return url ? sheetStore(url, fetchFn) : demoStore(storage);
}
