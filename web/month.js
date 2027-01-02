// A 30-day month you can drag a house along. Each filled square is a day a sponsor pays for.
import { h, svg } from './dom.js';
const calm = () => typeof requestAnimationFrame !== 'function' || typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;
export const house = () => svg('svg', { class: 'house', viewBox: '0 0 32 32', 'aria-hidden': 'true' }, svg('path', { d: 'M4 16 16 4l12 12v12H4z' }));

export function month({ id, days, label = '', speak = (d) => `Day ${d}`, onpick }) {
  const cells = Array.from({ length: 30 }, () => h('i'));
  const input = onpick && h('input', { type: 'range', min: 1, max: 30, value: days, id, oninput: () => { run += 1; show(Number(input.value)); onpick(Number(input.value)); } });
  const box = h('div', { class: 'strip' }, h('div', { class: 'cells', 'aria-hidden': 'true' }, cells), house(), input);
  let run = 0;
  // `still` is true when the month ended and the pet is not home yet, so no house is shown.
  function show(d, still = false) {
    cells.forEach((c, i) => { c.className = i < d ? 'on' : ''; });
    box.style.cssText = `--d:${d}`; box.setAttribute('class', `strip${still ? ' still' : ''}`);
    if (input) { input.value = d; input.setAttribute('aria-valuetext', speak(d)); }
  }
  // Fills the days one at a time, then calls done. Stops if the visitor takes over, and is skipped for people who ask for less motion.
  function play(d, { still = false, each = () => {}, done = () => {} } = {}) {
    if (calm()) { show(d, still); each(d); done(); return; }
    const mine = ++run, start = performance.now(), length = 350 + d * 45;
    const step = (t) => {
      if (mine !== run || box.isConnected === false) return;
      const now = Math.max(1, Math.min(d, Math.ceil(((t - start) / length) * d)));
      show(now, still || now < d); each(now);
      if (now < d) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  }
  show(days);
  return { box: input ? h('div', { class: 'drag' }, h('label', { for: id }, label), box) : box, show, play };
}
