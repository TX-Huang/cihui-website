// 祭改：跟 Google 試算表（tools/jigai-sheet.gs）讀寫；沒開通或網址加 ?demo=1 是試用模式（存在這台裝置，密碼 1234）。
// 試用模式和真的試算表每一步結果要一樣（test/jigai-run.test.mjs）。
import { SHEET_URL, DEMO_PASSWORD } from "./lamp.js";
import {
  JG_STATUS,
  jgItem,
  jgCleanItems,
  jgPersonTotal,
  jgPlanTotal,
  jgClosed,
  jgAfterPlan,
  jgAfterConfirm,
  jgAfterReport,
  jgAfterReceive,
  jgAfterUnreceive,
  jgAfterReturn,
  jgAfterVoid,
  jgAfterUnvoid,
  jgCleanRound,
  taipeiToday
} from "./jigai.js";

const ROUNDS_KEY = "cihui-jigai-demo-rounds";
const SLIPS_KEY = "cihui-jigai-demo-slips";
const LAMP_HOMES_KEY = "cihui-lamp-demo-households"; // 光明燈試用模式的家戶（js/lamp-store.js）
// 光明燈試用模式還沒匯入任何戶：用這三戶練習
const SAMPLE_HOMES = [
  { id: "demohome01", hid: "H901", name: "試用甲家", people: [{ uid: "H90101", name: "王大明", birth: "56.01.05", hour: "巳" }, { uid: "H90102", name: "王美華", birth: "58.07.21", hour: "子" }, { uid: "H90103", name: "王小安", birth: "88.03.02", hour: "午" }] },
  { id: "demohome02", hid: "H902", name: "試用乙家", people: [{ uid: "H90201", name: "李志強", birth: "62.11.30", hour: "酉" }, { uid: "H90202", name: "李淑芬", birth: "64.02.14", hour: "卯" }] },
  { id: "demohome03", hid: "H903", name: "試用丙家", people: [{ uid: "H90301", name: "陳玉蘭", birth: "45.09.09", hour: "辰" }] }
];
const DEMO_SETTINGS = { bank: { name: "範例銀行（試用）", code: "000", account: "0000-1234-5678", holder: "慈惠道場（試用）" }, qr: "" };

const newId = (n) => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, "").slice(0, n);
const publicPeople = (people) => people.map(({ uid, name, birth, hour, items }) => ({ uid, name, birth, hour, items }));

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
  const rounds = () => read(ROUNDS_KEY, []);
  const slips = () => read(SLIPS_KEY, []);
  // 跟後端一樣：只算有點光明燈的人（試用的範例戶沒有燈的資料，全部算）
  const homes = () => {
    const lamp = read(LAMP_HOMES_KEY, []);
    return (lamp.length ? lamp : SAMPLE_HOMES)
      .filter((h) => h.id && !h.voided)
      .map((h) => ({
        hid: h.hid ?? "",
        name: h.name,
        people: (Array.isArray(h.people) ? h.people : [])
          .map((p, i) => ({ ...p, order: i + 1 }))
          .filter((p) => !Array.isArray(p.lamps) || p.lamps.length > 0)
          .map((p) => ({ uid: p.uid || String(p.order), name: p.name, birth: p.birth ?? "", hour: p.hour ?? "" }))
      }));
  };
  const round = (id) => rounds().find((r) => r.id === id) ?? null;
  const withPeople = (s) => ({ ...s, people: publicPeople(s.people) });
  // 同 tools/jigai-sheet.gs 的 jgChange
  const change = (id, rule, opts = {}) => {
    const list = slips();
    const at = list.findIndex((x) => x.id === id);
    if (at < 0) return { ok: false, error: "not found" };
    const before = list[at];
    const r = round(before.roundId) ?? {};
    if (opts.repeat?.(before)) return { ok: true, repeat: true, slip: withPeople(before) };
    if (before.voided && !opts.admin) return { ok: false, error: "voided" };
    if (opts.checkVersion && opts.version !== before.version) return { ok: false, error: "changed" };
    const next = rule(before, r);
    if (next === "invalid") return { ok: false, error: "invalid" };
    if (!next) return { ok: false, error: before.voided ? "voided" : opts.closedError && jgClosed(r, today()) ? "closed" : "state" };
    list[at] = next;
    return write(SLIPS_KEY, list) ? { ok: true, slip: withPeople(next) } : { ok: false, error: "storage" };
  };
  return {
    demo: true,
    async loadSlip(id) {
      const s = slips().find((x) => x.id === id);
      const r = s && round(s.roundId);
      return s && r ? { ok: true, slip: withPeople(s), round: r, today: today(), settings: DEMO_SETTINGS } : { ok: false, error: "not found" };
    },
    confirm: async (id, version) =>
      change(id, (s, r) => jgAfterConfirm(s, r, today(), version), {
        checkVersion: true,
        version,
        closedError: true,
        repeat: (s) => !s.voided && s.status === JG_STATUS.confirmed && version === s.version
      }),
    report: async (id, last5, version) =>
      change(id, (s) => jgAfterReport(s, last5, version), {
        checkVersion: true,
        version,
        repeat: (s) => !s.voided && s.status === JG_STATUS.reported && s.last5 === String(last5) && version === s.version
      }),
    checkPassword: async (password) => login(password) ?? { ok: true },
    listRounds: async (password) => guarded(password, () => ({ ok: true, rounds: rounds() })),
    saveRound: async (password, r) =>
      guarded(password, () => {
        const clean = jgCleanRound(r ?? {});
        if (!clean) return { ok: false, error: "invalid" };
        const list = rounds();
        let saved;
        if (r.id) {
          const at = list.findIndex((x) => x.id === r.id);
          if (at < 0) return { ok: false, error: "not found" };
          saved = list[at] = { id: r.id, ...clean };
        } else list.push((saved = { id: `J${newId(11)}`, ...clean }));
        return write(ROUNDS_KEY, list) ? { ok: true, round: saved } : { ok: false, error: "storage" };
      }),
    makeAll: async (password, roundId) =>
      guarded(password, () => {
        if (!round(roundId)) return { ok: false, error: "not found" };
        const list = slips();
        const have = new Set(list.filter((x) => x.roundId === roundId).map((x) => x.hid || x.name));
        const base = [jgItem("base").id];
        let made = 0;
        for (const h of homes()) {
          const key = h.hid || h.name;
          if (have.has(key) || !h.people.length) continue;
          have.add(key);
          const people = h.people.map((p) => ({ ...p, items: base }));
          list.push({ id: newId(20), roundId, hid: h.hid, name: h.name, status: JG_STATUS.pending, total: jgPersonTotal(base) * people.length, last5: "", received: 0, voided: false, version: 1, people });
          made++;
        }
        return write(SLIPS_KEY, list) ? { ok: true, made } : { ok: false, error: "storage" };
      }),
    listSlips: async (password, roundId) =>
      guarded(password, () => {
        const r = round(roundId);
        return r ? { ok: true, round: r, slips: slips().filter((x) => x.roundId === roundId).map(withPeople), today: today() } : { ok: false, error: "not found" };
      }),
    plan: async (password, id, plan) =>
      guarded(password, () =>
        change(
          id,
          (s) => {
            if (!Array.isArray(plan)) return null;
            const people = s.people.map((p) => ({ ...p }));
            for (const step of plan) {
              const who = people.find((p) => p.uid === String(step?.uid));
              const items = jgCleanItems(step?.items);
              if (!who || !items) return "invalid";
              who.items = items;
            }
            const next = jgAfterPlan(s, jgPlanTotal(people));
            return next && { ...next, people };
          },
          { admin: true }
        )
      ),
    markReceived: async (password, id, received, seen) => guarded(password, () => change(id, received ? (s) => jgAfterReceive(s, seen) : jgAfterUnreceive, { admin: true })),
    returnSlip: async (password, id) => guarded(password, () => change(id, jgAfterReturn, { admin: true })),
    voidSlip: async (password, id, voided) => guarded(password, () => change(id, voided ? jgAfterVoid : jgAfterUnvoid, { admin: true }))
  };
}

function sheetStore(url, fetchFn) {
  const post = async (data) => (await fetchFn(url, { method: "POST", body: JSON.stringify(data) })).json();
  return {
    demo: false,
    loadSlip: async (id) => (await fetchFn(`${url}?action=jigai&id=${encodeURIComponent(id)}`)).json(),
    confirm: (id, version) => post({ action: "jigaiConfirm", id, version }),
    report: (id, last5, version) => post({ action: "jigaiReport", id, last5, version }),
    checkPassword: (password) => post({ action: "login", password }),
    listRounds: (password) => post({ action: "jigaiRounds", password }),
    saveRound: (password, round) => post({ action: "jigaiSaveRound", password, round }),
    makeAll: (password, roundId) => post({ action: "jigaiMakeAll", password, roundId }),
    listSlips: (password, roundId) => post({ action: "jigaiList", password, roundId }),
    plan: (password, id, plan) => post({ action: "jigaiPlan", password, id, plan }),
    markReceived: (password, id, received, seen) => post({ action: "jigaiReceive", password, id, received, seen }),
    returnSlip: (password, id) => post({ action: "jigaiReturn", password, id }),
    voidSlip: (password, id, voided) => post({ action: "jigaiVoid", password, id, voided })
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

export function createJigaiStore({ url = forcedDemo() ? "" : SHEET_URL, fetchFn = globalThis.fetch?.bind(globalThis), storage = safeStorage(), today = () => taipeiToday() } = {}) {
  return url ? sheetStore(url, fetchFn) : demoStore(storage, today);
}
