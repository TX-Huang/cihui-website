// 法會活動的「農曆一年」橫軸，每一場是一個朱紅小印（純計算，方便測試；畫面在 js/page.js）

import { canJoin } from "./events.js";

// 農曆月份的傳統說法：十一月叫冬月、十二月叫臘月
export const MONTHS = ["正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "臘"];

// 一年橫軸：width 寬的一條線，十二個月平均分；每一場照月、日放一個印。
// 靠太近的印上下錯開成第二排，不疊在一起
export function yearTimeline(events, width) {
  const size = width >= 480 ? 30 : 24;
  const months = MONTHS.map((label, i) => ({ label, x: ((i + 0.5) / 12) * width }));
  const placed = [];
  const seals = [...events]
    .map((e) => ({
      name: e.name,
      char: e.seal || [...e.name][0],
      quiet: !canJoin(e),
      x: Math.min(width - size / 2, Math.max(size / 2, ((e.month - 1 + (e.day - 1) / 30) / 12) * width))
    }))
    .sort((a, b) => a.x - b.x);
  for (const s of seals) {
    let row = 0;
    while (placed.some((p) => p.row === row && Math.abs(p.x - s.x) < size)) row++;
    s.row = row;
    placed.push(s);
  }
  return { months, seals, size };
}
