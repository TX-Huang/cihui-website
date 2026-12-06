// 堂慶邀請：跟 Google 試算表（tools/celebration-sheet.gs）讀寫；沒開通或網址加 ?demo=1 是試用模式（存在這台裝置，密碼 1234）。
// 試用模式和真的試算表每一步結果要一樣（test/celebration-run.test.mjs）。
import { SHEET_URL, DEMO_PASSWORD } from "./lamp.js";
import { CEL_REPLY, celClosed, celAfterReply, celAfterGift, celAfterReceive, celAfterUnreceive, celAfterVoid, celAfterUnvoid, celCleanEvent, taipeiToday } from "./celebration.js";

const EVENTS_KEY = "cihui-celebration-demo-events";
const INVITES_KEY = "cihui-celebration-demo-invites";
const LAMP_HOMES_KEY = "cihui-lamp-demo-households"; // 光明燈試用模式的家戶（js/lamp-store.js）
// 光明燈試用模式還沒匯入任何戶：用這三戶練習
const SAMPLE_HOMES = [
  { id: "demohome01", hid: "H901", name: "試用甲家", people: [1, 2, 3] },
  { id: "demohome02", hid: "H902", name: "試用乙家", people: [1, 2] },
  { id: "demohome03", hid: "H903", name: "試用丙家", people: [1] }
];
const DEMO_SETTINGS = { bank: { name: "範例銀行（試用）", code: "000", account: "0000-1234-5678", holder: "慈惠道場（試用）" }, qr: "" };

const newId = (n) => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, "").slice(0, n);

function demoStore(storage, today) {
  const read = (key, fallback) => {
    try {
      return JSON.parse(storage?.getItem(key) ?? "null") ?? fallback;
    } catch {
      return fallback;
    }
  };
  const write = (key, value) => {
    try {
      if (!storage) throw new Error("no storage");
      storage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false; // 私密瀏覽存不了：不假裝存好
    }
  };
  const login = (password) => (password === DEMO_PASSWORD ? null : { ok: false, error: "password" });
  const guarded = (password, work) => login(password) ?? work();
  const events = () => read(EVENTS_KEY, []);
  const invites = () => read(INVITES_KEY, []);
  const homes = () => {
    const lamp = read(LAMP_HOMES_KEY, []);
    return (lamp.length ? lamp : SAMPLE_HOMES).filter((h) => h.id && !h.voided).map((h) => ({ hid: h.hid ?? "", name: h.name, people: Array.isArray(h.people) ? h.people.length : Number(h.people) || 0 }));
  };
  const event = (id) => events().find((e) => e.id === id) ?? null;
  const change = (id, rule, { closedError = false } = {}) => {
    const list = invites();
    const at = list.findIndex((x) => x.id === id);
    if (at < 0) return { ok: false, error: "not found" };
    const ev = event(list[at].eventId) ?? {};
    const next = rule(list[at], ev);
    if (!next) return { ok: false, error: list[at].voided ? "voided" : closedError && celClosed(ev, today()) ? "closed" : "state" };
    list[at] = next;
    return write(INVITES_KEY, list) ? { ok: true, invite: next } : { ok: false, error: "storage" };
  };
  return {
    demo: true,
    async loadInvite(id) {
      const inv = invites().find((x) => x.id === id);
      const ev = inv && event(inv.eventId);
      return inv && ev ? { ok: true, invite: inv, event: ev, today: today(), settings: DEMO_SETTINGS } : { ok: false, error: "not found" };
    },
    reply: async (id, reply, count) => change(id, (inv, ev) => celAfterReply(inv, ev, today(), reply, count), { closedError: true }),
    reportGift: async (id, amount, last5) => change(id, (inv, ev) => celAfterGift(inv, ev, amount, last5)),
    checkPassword: async (password) => login(password) ?? { ok: true },
    listEvents: async (password) => guarded(password, () => ({ ok: true, events: events() })),
    saveEvent: async (password, e) =>
      guarded(password, () => {
        const clean = celCleanEvent(e ?? {});
        if (!clean) return { ok: false, error: "invalid" };
        const list = events();
        if (e.id) {
          const at = list.findIndex((x) => x.id === e.id);
          if (at < 0) return { ok: false, error: "not found" };
          list[at] = { id: e.id, ...clean };
        } else list.push({ id: `E${newId(11)}`, ...clean });
        const saved = e.id ? list.find((x) => x.id === e.id) : list.at(-1);
        return write(EVENTS_KEY, list) ? { ok: true, event: saved } : { ok: false, error: "storage" };
      }),
    inviteAll: async (password, eventId) =>
      guarded(password, () => {
        if (!event(eventId)) return { ok: false, error: "not found" };
        const list = invites();
        const have = new Set(list.filter((x) => x.eventId === eventId).map((x) => x.hid || x.name));
        let made = 0;
        for (const h of homes()) {
          const key = h.hid || h.name;
          if (have.has(key)) continue;
          have.add(key);
          list.push({ id: newId(20), eventId, hid: h.hid, name: h.name, people: h.people, reply: CEL_REPLY.none, count: 0, gift: 0, last5: "", received: 0, voided: false });
          made++;
        }
        return write(INVITES_KEY, list) ? { ok: true, made } : { ok: false, error: "storage" };
      }),
    listInvites: async (password, eventId) =>
      guarded(password, () => {
        const ev = event(eventId);
        return ev ? { ok: true, event: ev, invites: invites().filter((x) => x.eventId === eventId), today: today() } : { ok: false, error: "not found" };
      }),
    markReceived: async (password, id, received, seen) => guarded(password, () => change(id, received ? (inv) => celAfterReceive(inv, seen) : celAfterUnreceive)),
    voidInvite: async (password, id, voided) => guarded(password, () => change(id, voided ? celAfterVoid : celAfterUnvoid))
  };
}

function sheetStore(url, fetchFn) {
  const post = async (data) => (await fetchFn(url, { method: "POST", body: JSON.stringify(data) })).json();
  return {
    demo: false,
    loadInvite: async (id) => (await fetchFn(`${url}?action=celebration&id=${encodeURIComponent(id)}`)).json(),
    reply: (id, reply, count) => post({ action: "celebrationReply", id, reply, count }),
    reportGift: (id, amount, last5) => post({ action: "celebrationGift", id, amount, last5 }),
    checkPassword: (password) => post({ action: "login", password }),
    listEvents: (password) => post({ action: "celebrationEvents", password }),
    saveEvent: (password, event) => post({ action: "celebrationSaveEvent", password, event }),
    inviteAll: (password, eventId) => post({ action: "celebrationInviteAll", password, eventId }),
    listInvites: (password, eventId) => post({ action: "celebrationList", password, eventId }),
    markReceived: (password, id, received, seen) => post({ action: "celebrationReceive", password, id, received, seen }),
    voidInvite: (password, id, voided) => post({ action: "celebrationVoid", password, id, voided })
  };
}

const forcedDemo = () => {
  try {
    return new URLSearchParams(globalThis.location?.search ?? "").get("demo") === "1";
  } catch {
    return false;
  }
};

const safeStorage = () => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export function createCelebrationStore({ url = forcedDemo() ? "" : SHEET_URL, fetchFn = globalThis.fetch?.bind(globalThis), storage = safeStorage(), today = () => taipeiToday() } = {}) {
  return url ? sheetStore(url, fetchFn) : demoStore(storage, today);
}
