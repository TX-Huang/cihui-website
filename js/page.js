// 法會活動頁：「農曆一年」橫軸和清單。
// 計算在 js/page-parts.js、js/events.js；這裡只負責把它們放進網頁。
// 任何一段出錯都只會少那一段（內容本來就是直接顯示的，不會整頁空白）。
import { EVENTS, eventRows, taipeiToday } from "./events.js";
import { yearTimeline } from "./page-parts.js";

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

function renderEvents(list) {
  for (const r of eventRows(EVENTS, taipeiToday())) {
    const li = el("li", r.next ? "event event-next" : "event");
    const when = el("div", "event-when");
    when.append(el("span", "event-date", r.when));
    if (r.solar) when.append(el("span", "event-solar", r.solar));
    const what = el("div", "event-what");
    what.append(el("span", "event-name", r.name), el("span", r.canJoin ? "event-who can-join" : "event-who", r.who));
    if (r.next) what.append(el("span", "event-soon", "接下來"));
    if (r.note) what.append(el("p", "event-note", r.note));
    li.append(when, what);
    list.append(li);
  }
}

function renderYear(fig) {
  const draw = () => {
    const width = fig.clientWidth;
    if (!width) return;
    const tl = yearTimeline(EVENTS, width);
    fig.replaceChildren(el("div", "year-line"));
    for (const m of tl.months) {
      const t = el("span", "year-month", m.label);
      t.style.left = `${m.x}px`;
      fig.append(t);
    }
    const lineY = 100;
    for (const s of tl.seals) {
      const bottom = lineY - 12 - s.row * (tl.size + 8); // 印的下緣
      const stem = el("span", "seal-stem");
      stem.style.left = `${s.x}px`;
      stem.style.top = `${bottom}px`;
      stem.style.height = `${lineY - bottom}px`;
      const seal = el("span", s.quiet ? "seal quiet" : "seal", s.char);
      seal.title = s.name;
      seal.style.left = `${s.x}px`;
      seal.style.top = `${bottom - tl.size}px`;
      seal.style.width = seal.style.height = `${tl.size}px`;
      seal.style.fontSize = `${Math.round(tl.size * 0.58)}px`;
      fig.append(stem, seal);
    }
  };
  draw();
  let last = fig.clientWidth;
  addEventListener("resize", () => {
    if (fig.clientWidth !== last) {
      last = fig.clientWidth;
      draw();
    }
  });
}

for (const [id, render] of [
  ["eventList", renderEvents],
  ["yearline", renderYear]
]) {
  const box = document.getElementById(id);
  if (!box) continue;
  try {
    render(box);
  } catch (err) {
    console.error("%s 沒有排出來：", id, err);
  }
}
