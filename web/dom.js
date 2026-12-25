// Small helpers shared by the site and the embed. Text is always inserted as text, never as HTML.
import { BANDS } from './model.js';
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...shown(kids)); return e;
}
// The browser would print a skipped part as the word "false", so those are left out.
const shown = (kids) => kids.flat().filter((k) => k != null && k !== false);
export const put = (e, ...kids) => e.replaceChildren(...shown(kids));
export const pct = (x) => `${Math.round(x * 100)}%`;
export const rm = (x) => `RM ${x.toLocaleString('en-MY', Number.isInteger(x) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const age = (m) => (m < 1 ? 'under a month' : m < 24 ? `${m} month${m === 1 ? '' : 's'}` : `${Math.floor(m / 12)} years`);
export const bar = (p) => h('div', { class: 'bar', role: 'img', 'aria-label': p.prediction.bands.map((b, i) => b > 0 && `${pct(b)} ${BANDS[i]}`).filter(Boolean).join(', ') }, p.prediction.bands.map((b, i) => h('i', { style: `width:${b * 100}%`, title: `${BANDS[i]}: ${pct(b)}` })));
export const load = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.json(); };
