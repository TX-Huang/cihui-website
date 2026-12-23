// 法會活動：一行一場。以後要改日期、加活動，改這裡就好。規格 docs/spec-events.md
// month、day 是農曆；days：辦幾天；sundayBefore：那一天之前最近的週日；approx：前後；solarMonth：只知道國曆幾月。
// when：日期的寫法（不寫就用農曆月日）。seal：橫軸上那個小印裡的一個字。
import { TEXT } from "./texts.js";

export const WHO = {
  open: "歡迎參加",
  register: "可以登記",
  invite: "依邀請參加",
  inner: "道場內部典禮",
  attend: "道場前往護持"
};

export const EVENTS = [
  { name: TEXT["event1.name"], note: TEXT["event1.note"], seal: "玄", who: "inner", month: 2, day: 15, sundayBefore: true, when: "農曆二月十五前的週日" },
  { name: TEXT["event2.name"], note: TEXT["event2.note"], seal: "庫", who: "register", month: 4, day: 6, days: 3, when: "農曆四月初六到初八" },
  { name: TEXT["event3.name"], note: TEXT["event3.note"], seal: "真", who: "attend", month: 5, day: 5, approx: true, when: "端午前後" },
  { name: TEXT["event4.name"], note: TEXT["event4.note"], seal: "寶", who: "attend", month: 6, day: 3 },
  { name: TEXT["event5.name"], note: TEXT["event5.note"], seal: "母", who: "open", month: 7, day: 18, sundayBefore: true, when: "農曆七月十八前的週日" },
  { name: TEXT["event6.name"], note: TEXT["event6.note"], seal: "桃", who: "register", month: 8, day: 8, approx: true, when: "農曆八月初八前後，共五天" },
  { name: TEXT["event7.name"], note: TEXT["event7.note"], seal: "帥", who: "inner", month: 9, day: 9 },
  { name: TEXT["event8.name"], note: TEXT["event8.note"], seal: "華", who: "attend", month: 10, day: 6 },
  { name: TEXT["event9.name"], note: TEXT["event9.note"], seal: "龍", who: "attend", month: 11, day: 1 },
  { name: TEXT["event10.name"], note: TEXT["event10.note"], seal: "慶", who: "invite", month: 12, day: 13, solarMonth: 1, when: "國曆一月中下旬" }
];

export const canJoin = (event) => ["open", "register", "invite"].includes(event.who);

const NUM = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
const MONTH = ["", "正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];
const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
const DAY_MS = 24 * 60 * 60 * 1000;
const APPROX_DAYS_AFTER = 2; // 蟠桃聖會共五天，農曆八月初八在正中間
const DAYS_AHEAD = 420; // 農曆閏年最長 385 天，再加「前的週日」和法會的天數

function dayName(d) {
  if (d <= 10) return "初" + NUM[d];
  if (d < 20) return "十" + NUM[d - 10];
  if (d === 20) return "二十";
  if (d < 30) return "廿" + NUM[d - 20];
  return "三十";
}

// 農曆日期的寫法：lunarDate(7, 18) → 「農曆七月十八」
export function lunarDate(month, day) {
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new RangeError(`農曆月份要是 1～12，這裡是 ${month}`);
  if (!Number.isInteger(day) || day < 1 || day > 30) throw new RangeError(`農曆日子要是 1～30，這裡是 ${day}`);
  return `農曆${MONTH[month]}月${dayName(day)}`;
}

const addDays = (date, n) => new Date(date.getTime() + n * DAY_MS);

// 日期一律用「台灣那一天的 UTC 零點」表示，才不會因為看網頁的人在別的時區差一天
export const taipeiToday = (now = Date.now()) => new Date(Math.floor((now + 8 * 60 * 60 * 1000) / DAY_MS) * DAY_MS);

// 閏月的 month 是 "5bis" 這種寫法，對不上數字，所以不會多算一次
function lunarMatches(month, day, today, calendar) {
  const format = new Intl.DateTimeFormat(`en-u-ca-${calendar}`, { timeZone: "UTC", month: "numeric", day: "numeric" });
  if (format.resolvedOptions().calendar !== "chinese") return [];
  const found = [];
  for (let n = -7; n <= DAYS_AHEAD; n++) {
    const date = addDays(today, n);
    const parts = Object.fromEntries(format.formatToParts(date).map((p) => [p.type, p.value]));
    if (parts.month === String(month) && parts.day === String(day)) found.push(date);
  }
  return found;
}

function nextSolarMonth(month, today) {
  const year = today.getUTCFullYear() + (today.getUTCMonth() + 1 > month ? 1 : 0);
  return { start: new Date(Date.UTC(year, month - 1, 15)), end: new Date(Date.UTC(year, month, 0)) };
}

// 下一次（含正在辦的）是哪一天到哪一天；瀏覽器不會算農曆是 null；unsure：那一天自己就是週日，不知道「前的週日」是哪一天
export function nextTime(event, today, calendar = "chinese") {
  if (event.solarMonth) return nextSolarMonth(event.solarMonth, today);
  for (const date of lunarMatches(event.month, event.day, today, calendar)) {
    const weekday = date.getUTCDay();
    if (event.sundayBefore && weekday === 0 && date >= today) return { start: date, end: date, unsure: true };
    const start = event.sundayBefore ? addDays(date, -weekday) : date;
    const end = addDays(start, event.approx ? APPROX_DAYS_AFTER : (event.days ?? 1) - 1);
    if (end >= today) return { start, end };
  }
  return null;
}

function solarText(event, time) {
  if (!time || time.unsure) return "";
  const { start, end } = time;
  const year = `${start.getUTCFullYear()} 年 `;
  const month = (d) => `${d.getUTCMonth() + 1} 月`;
  if (event.solarMonth) return year + month(start);
  const day = (d) => `${d.getUTCDate()} 日（${WEEK[d.getUTCDay()]}）`;
  const first = `${year}${month(start)} ${day(start)}`;
  if (event.approx) return `${first}前後`;
  if (end.getTime() === start.getTime()) return first;
  return `${first}到 ${month(end) === month(start) ? "" : `${month(end)} `}${day(end)}`;
}

// 給頁面用的一列一列：最近的在最上面
export function eventRows(list, today, calendar) {
  const byLunar = [...list].sort((a, b) => a.month - b.month || a.day - b.day);
  const timed = byLunar.map((event) => ({ event, time: nextTime(event, today, calendar) }));
  if (timed.every(({ time }) => time)) timed.sort((a, b) => a.time.start - b.time.start);
  const soonest = timed.find(({ event, time }) => time && canJoin(event));
  return timed.map((row) => ({
    when: row.event.when ?? lunarDate(row.event.month, row.event.day),
    solar: solarText(row.event, row.time),
    name: row.event.name,
    note: row.event.note ?? "",
    who: WHO[row.event.who],
    canJoin: canJoin(row.event),
    next: row === soonest
  }));
}
