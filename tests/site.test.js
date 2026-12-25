import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { install } from './dom.js';
const web = new URL('../web/', import.meta.url), read = (f) => fs.readFileSync(new URL(f, web), 'utf8');
const files = Object.fromEntries(['model.json', 'results.json', 'checks.json', 'pets.json'].map((f) => [f, read(f)]));
let n = 0;
async function boot(store = {}, hash = '', f = files) { const p = install(read('index.html'), f, store, hash); await import(`../web/app.js?${n++}`); await new Promise((r) => setTimeout(r, 30)); return { ...p, main: p.document.querySelector('#main'), sheet: p.document.querySelector('#sheet'), toast: () => p.document.querySelector('#toast').textContent }; }
const btn = (root, text) => { const b = root.all('button').find((x) => x.textContent.startsWith(text)); assert.ok(b, `no button "${text}"`); return b; };
function a11y(root, where) {
  const els = [...root.walk()], ids = els.map((e) => e.attrs.id).filter(Boolean); assert.equal(new Set(ids).size, ids.length, `${where}: repeated id`);
  for (const e of els) {
    if (e.tag === 'img') assert.ok('alt' in e.attrs, `${where}: image without alt`);
    if (e.tag === 'iframe') assert.ok(e.attrs.title, `${where}: iframe without title`);
    if (e.tag === 'button' || e.tag === 'a') assert.ok(e.textContent.trim() || e.attrs['aria-label'], `${where}: unnamed ${e.tag}`);
    if (e.tag === 'input' || e.tag === 'select') { let p = e.parent; while (p && p.tag !== 'label') p = p.parent; assert.ok(p || els.some((l) => l.tag === 'label' && l.attrs.for === e.attrs.id), `${where}: unlabelled ${e.attrs.id}`); }
    if (e.attrs['aria-describedby']) assert.ok(ids.includes(e.attrs['aria-describedby']));
  }
  assert.ok(!/undefined|NaN|\[object|null|Infinity|\bfalse|\btrue\b|false\b/.test(root.textContent), `${where}: broken text`);
}
const sponsor = (p, i, amount = 0) => { p.main.all('.line button')[i].click(); const f = p.sheet.querySelector('form'); f.all('input')[amount].checked = true; if (amount) f.all('input')[0].checked = false; f.fire('submit'); return f; };

test('every view draws with one h1, labels, alt text and no broken text', async () => {
  const p = await boot();
  for (const v of ['#pets', '#mine', '#rescuers', '#how', '#nonsense']) { p.go(v); a11y(p.main, v); assert.equal(p.main.all('h1').length, 1, v); let last = 1; for (const e of p.main.walk()) if (/^h[1-6]$/.test(e.tag)) { assert.ok(+e.tag[1] <= last + 1, `${v}: heading jump`); last = +e.tag[1]; } }
  p.go('#pets'); for (const b of p.main.all('.line button')) { b.click(); a11y(p.sheet, 'sheet'); }
});
test('sponsoring, adoption and moving on work from the page', async () => {
  const p = await boot(); sponsor(p, 0); assert.match(p.toast(), /up to RM 15 a month/); p.go('#mine');
  assert.match(p.main.textContent, /You would pay RM 6/); btn(p.main, 'Move to').click(); assert.match(p.toast(), /RM 15 a month moved to/); assert.match(p.main.textContent, /is home\./); assert.match(p.main.textContent, /for 12 days this month/);
});
test('each ending of a sponsorship draws without broken text', async () => {
  const p = await boot(); sponsor(p, 0); p.go('#mine'); const what = p.main.querySelector('select');
  for (const o of what.all('option')) { what.set(o.attrs.value); a11y(p.main, `ending ${o.attrs.value}`); }
});
test('going to another page closes the open pet window', async () => { const p = await boot(); btn(p.main, 'Sponsor').click(); assert.ok(p.sheet.isOpen); p.go('#how'); assert.ok(!p.sheet.isOpen); });
test('silent rescuer costs nothing, day 100 can be renewed, bad days are refused', async () => {
  const p = await boot(); sponsor(p, 0, 1); p.go('#mine'); const [what] = p.main.all('select'), [day] = p.main.all('input');
  day.set('40'); assert.match(p.main.textContent, /from 0 to 30/); day.set('30'); what.set('silent'); assert.match(p.main.textContent, /You would pay RM 0\. No check-in/);
  what.set('day100'); btn(p.main, 'Stay with').click(); assert.match(p.main.textContent, /You chose to stay/); assert.equal(p.main.all('.month').length, 1);
  p.main.all('select')[0].set('died'); assert.ok(!p.main.all('button').some((b) => b.textContent.startsWith('Move to'))); btn(p.main, 'End it here').click(); assert.match(p.main.textContent, /has died\./); a11y(p.main, 'mine after');
});
test('declined cards are blocked after three tries', async () => {
  const p = await boot(); p.main.all('.line button')[0].click(); const f = p.sheet.querySelector('form'); f.elements.card.set('declined'); for (let i = 0; i < 4; i++) f.fire('submit'); f.elements.card.set('1111'); f.fire('submit'); assert.match(f.textContent, /Too many declined cards/);
});
const PET = { name: 'Awan', age: 12, photos: 1, words: 12, fee: 0, species: 'dog', breed: 'mixed', gender: 'female', size: 'medium', fur: 'short', health: 'healthy', vaccinated: 'no', dewormed: 'no', neutered: 'no', waited: 0 };
const fill = (p, o) => { const f = p.main.querySelector('form'); for (const [k, v] of Object.entries(o)) f.elements[k].set(v); f.fire('submit'); return p.main.querySelector('.result'); };
test('a rescuer gets an estimate, errors are named, odd listings are held, reload keeps it', async () => {
  const p = await boot(); p.go('#rescuers'); let out = fill(p, { name: 'Awan' }); assert.match(out.textContent, /need fixing/); assert.ok(p.main.all('[aria-invalid]').length > 10);
  out = fill(p, PET); assert.match(out.textContent, /Goal: RM \d+ a month/); assert.match(out.textContent, /Improve the listing/); btn(out, 'Add Awan').click(); a11y(p.main, 'rescuers after');
  out = fill(p, { ...PET, photos: 0 }); assert.match(out.textContent, /Held for a person/); assert.ok(!out.all('button').length);
  const q = await boot(p.store); assert.match(q.main.textContent, /Awan/); assert.equal(q.main.all('.line li').length, 13);
});
test('a script in a name stays text', async () => { const p = await boot(); p.go('#rescuers'); const out = fill(p, { ...PET, name: '<img src=x>' }); assert.equal(out.all('img').length, 0); assert.match(out.textContent, /<img src=x>/); });
test('broken saved data and a failed download do not leave a blank page', async () => {
  const p = await boot({ 'until-home-2': '{"bad":1' }); assert.equal(p.main.all('.line li').length, 12);
  const q = await boot({}, '', { 'model.json': '{}' }); assert.match(q.main.textContent, /could not be loaded/);
});
test('the calculator refuses bad input and answers good input', async () => { const p = await boot(); p.go('#how'); const [v] = p.main.all('.form input'); v.set('-5'); assert.match(p.main.textContent, /Enter numbers of 0 or more/); v.set('2000'); assert.match(p.main.textContent, /reaches rescuers in month 12/); btn(p.main, 'Careful').click(); assert.equal(v.value, '1000'); });
test('the embed draws the pet it was asked for', async () => { install(read('embed.html'), files); globalThis.location.search = '?pet=oyen'; await import('../web/embed.js'); assert.match(globalThis.document.textContent, /Keep Oyen fed until home/); a11y(globalThis.document, 'embed'); });
test('pages have language, title, viewport; every photo exists with a credit; a visit stays small', () => {
  for (const f of ['index.html', 'embed.html']) assert.match(read(f), /<html lang="en">[\s\S]*viewport[\s\S]*<title>[^<]+/);
  const pets = JSON.parse(files['pets.json']); for (const p of pets) { assert.ok(fs.existsSync(new URL(p.photo, web))); assert.ok(p.credit.by && p.credit.licence && p.credit.page.startsWith('https://commons.wikimedia.org/')); }
  const size = (d) => fs.readdirSync(d, { withFileTypes: true }).reduce((a, e) => a + (e.isDirectory() ? size(new URL(`${e.name}/`, d)) : fs.statSync(new URL(e.name, d)).size), 0); assert.ok(size(web) < 1e6, `site is ${size(web)} bytes`);
});
test('text contrast is at least 4.5 to 1', () => {
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0), ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const c = Object.fromEntries([...read('style.css').matchAll(/--(\w+):(#\w{6})/g)].map((m) => [m[1], m[2]]));
  for (const [a, b] of [[c.ink, c.sun], [c.ink, c.red], ['#ffffff', c.ink], ['#ffffff', c.blue], ['#a30f28', c.sun], ['#a30f28', '#ffffff'], ['#ffffff', '#6b6257']]) assert.ok(ratio(a, b) >= 4.5, `${a} on ${b}: ${ratio(a, b).toFixed(2)}`);
});
