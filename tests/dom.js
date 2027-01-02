// A very small stand-in for the browser, enough to run the real app.js and read what it draws.
class Node_ { constructor() { this.childNodes = []; this.parent = null; }
  append(...k) { for (const c of k.flat()) { const n = typeof c === 'object' ? c : new Text_(c); n.parent = this; this.childNodes.push(n); } }
  replaceChildren(...k) { this.childNodes = []; this.append(...k); }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(''); } set textContent(t) { this.replaceChildren(String(t)); } }
class Text_ { constructor(t) { this.data = String(t); this.childNodes = []; } get textContent() { return this.data; } }
export class El extends Node_ {
  constructor(tag) { super(); this.tag = tag; this.attrs = {}; this.on = {}; this.style = {}; this.isOpen = false;
    this.classList = { add: () => {}, remove: () => {} }; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'checked') this._checked = true; } getAttribute(k) { return this.attrs[k] ?? null; } removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(k, f) { this.on[k] = f; } focus() { globalThis.focused = this; } showModal() { this.isOpen = true; } close() { this.isOpen = false; }
  get hash() { const h = this.attrs.href || ''; return h.startsWith('#') ? h : ''; }
  get disabled() { return 'disabled' in this.attrs; } set disabled(v) { if (v) this.attrs.disabled = ''; else delete this.attrs.disabled; }
  get checked() { return !!this._checked; } set checked(v) { this._checked = v; }
  get value() { if (this._value !== undefined) return this._value; if (this.tag === 'select') return this.all('option')[0]?.attrs.value ?? ''; return this.attrs.value ?? ''; } set value(v) { this._value = String(v); }
  *walk() { for (const c of this.childNodes) if (c instanceof El) { yield c; yield* c.walk(); } }
  match(sel) { const m = sel.match(/^([\w-]*)(?:#([\w-]+))?(?:\.([\w-]+))?(?:\[([\w-]+)\])?$/); if (!m) throw new Error(sel); const [, t, id, c, a] = m; return (!t || t === this.tag) && (!id || id === this.attrs.id) && (!c || (this.attrs.class || '').split(' ').includes(c)) && (!a || a in this.attrs); }
  all(sel) { const [last, ...up] = sel.split(' ').reverse(); return [...this.walk()].filter((e) => { if (!e.match(last)) return false; let p = e.parent; for (const u of up) { while (p && !(p instanceof El && p.match(u))) p = p.parent; if (!p) return false; p = p.parent; } return true; }); }
  querySelectorAll(s) { return this.all(s); } querySelector(s) { return this.all(s)[0] ?? null; }
  get elements() { return Object.fromEntries([...this.all('input'), ...this.all('select'), ...this.all('textarea')].filter((e) => e.attrs.name).map((e) => [e.attrs.name, e])); }
  fire(k) { if (this.disabled) return undefined; return this.on[k]?.({ preventDefault() {}, target: this }); }
  click() { return this.fire('click'); }
  set(v) { this.value = v; this.fire('input'); this.fire('change'); }
}
// Reads our own simple, well-formed HTML.
export function parse(html) {
  const root = new El('root'), voids = new Set(['meta', 'link', 'img', 'input', 'br']); let at = root;
  for (const m of html.replace(/<!doctype[^>]*>|<!--.*?-->/gis, '').matchAll(/<\/(\w+)>|<(\w+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*>|([^<]+)/g)) {
    if (m[1]) at = at.parent; else if (m[2]) { const e = new El(m[2]); for (const a of m[3].matchAll(/([\w-]+)(?:="([^"]*)")?/g)) e.setAttribute(a[1], a[2] ?? ''); at.append(e); if (!voids.has(m[2])) at = e; } else if (m[4].trim()) at.append(m[4]);
  }
  return root;
}
export function install(html, files, store = {}, hash = '') {
  const document = parse(html); document.createElement = (t) => new El(t); document.createElementNS = (_, t) => new El(t);
  const events = {};
  Object.assign(globalThis, { document, location: { hash, search: '' }, scrollTo() {}, addEventListener: (k, f) => { events[k] = f; },
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } },
    fetch: async (u) => ({ ok: u in files, json: async () => JSON.parse(files[u]) }),
    FormData: class { constructor(f) { this.f = f; } get(k) { const g = [...this.f.all('input'), ...this.f.all('select'), ...this.f.all('textarea')].filter((e) => e.attrs.name === k); return g[0]?.attrs.type === 'radio' ? (g.find((e) => e.checked)?.value ?? null) : g[0]?.value ?? null; } } });
  return { document, store, go: (h) => { globalThis.location.hash = h; events.hashchange(); } };
}
