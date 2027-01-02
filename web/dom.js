// Small helpers shared by the site and the embed. Text is always inserted as text, never as HTML.
import { stillWaiting } from './model.js';
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...shown(kids)); return e;
}
// The same for drawings. Only plain attributes, so a chart can never run code.
export function svg(tag, props = {}, ...kids) { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...kids); return e; }
// The browser would print a skipped part as the word "false", so those are left out.
const shown = (kids) => kids.flat().filter((k) => k != null && k !== false);
export const put = (e, ...kids) => e.replaceChildren(...shown(kids));
export const pct = (x) => `${Math.round(x * 100)}%`;
export const rm = (x) => `RM ${x.toLocaleString('en-MY', Number.isInteger(x) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const age = (m) => (m < 1 ? 'under a month' : m < 24 ? `${m} month${m === 1 ? '' : 's'}` : `${Math.floor(m / 12)} years`);
// How the chance of still waiting falls over the 100 days the data covers. Days that have already passed stay flat at 100%.
export function curve(p, tall = false) {
  const b = p.prediction.bands, W = 300, H = 100, days = [0, 7, 30, 90, 100], at = (d) => `${(d / 100) * W},${(1 - stillWaiting(b, d)) * H}`, line = days.map(at).join(' ');
  const mark = svg('line', { class: 'hair', x1: 0, x2: 0, y1: 0, y2: H, visibility: 'hidden' }), read = h('p', { class: 'read' }, `${pct(b[4])} are still waiting on day 100.`);
  const draw = svg('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }, svg('polygon', { points: `0,${H} ${line} ${W},${H}` }), svg('polyline', { points: line }), mark);
  const box = h('div', { class: 'plot', role: 'img', 'aria-label': `Chance of still waiting: ${[[7, 'a week'], [30, 'a month'], [100, '100 days']].map(([d, t]) => `${pct(stillWaiting(b, d))} after ${t}`).join(', ')}.` }, draw);
  if (tall) {
    box.addEventListener('pointermove', (e) => { const r = box.getBoundingClientRect(), d = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 100); mark.setAttribute('x1', d * 3); mark.setAttribute('x2', d * 3); mark.setAttribute('visibility', 'visible'); read.textContent = `Day ${d}: ${pct(stillWaiting(b, d))} are still waiting.`; });
    box.addEventListener('pointerleave', () => { mark.setAttribute('visibility', 'hidden'); read.textContent = `${pct(b[4])} are still waiting on day 100.`; });
  }
  return h('div', { class: `wait${tall ? ' tall' : ''}` }, box, h('div', { class: 'axis', 'aria-hidden': 'true' }, h('span', {}, 'Listed'), h('span', { class: 'mid' }, 'Day 30'), h('span', {}, 'Day 100')), tall && read);
}
export const load = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.json(); };
