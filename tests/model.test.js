import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { predict, validate } from '../web/model.js';
const load = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url))), m = load('../web/model.json'), parity = load('../model/parity.json');
test('browser matches Python on 60 invented pets, odds and place in the list', () => { assert.ok(new Set(parity.map((r) => r.profile.waited)).size === 3); for (const r of parity) { const p = predict(r.profile, m); [...p.bands, p.rank].forEach((b, i) => assert.ok(Math.abs(b - [...r.bands, r.rank][i]) < 1e-6)); } });
test('chances add up to 1 and care days stay inside the first 100', () => { for (const r of parity) { const p = predict(r.profile, m); assert.ok(Math.abs(p.bands.reduce((a, b) => a + b) - 1) < 1e-9); assert.ok(p.expectedDays > 0 && p.expectedDays <= 100 - r.profile.waited); } });
test('a worse listing cannot move a pet up', () => { for (const r of parity) assert.equal(predict(r.profile, m).rank, predict({ ...r.profile, photos: 0, words: 0, fee: 3000 }, m).rank); });
test('the longer a pet has waited, the higher its odds of passing 100 days', () => { for (const r of parity) { const [a, b, c] = [0, 8, 31].map((waited) => predict({ ...r.profile, waited }, m).pLong); assert.ok(a < b && b < c); } });
test('empty, text, negative or fractional age and odd waiting times are refused', () => { for (const age of ['', 'two', -1, 1.5, NaN, undefined]) { const p = { ...parity[0].profile, age }; assert.equal(validate(p)[0].field, 'age'); assert.throws(() => predict(p, m)); } assert.equal(validate({ ...parity[0].profile, waited: 5 })[0].field, 'waited'); });
test('the chance of still waiting starts at the top, never rises, and ends at the 100-day odds', async () => {
  const { stillWaiting, playMonth } = await import('../web/model.js'), b = [0.05, 0.2, 0.25, 0.2, 0.3];
  for (const [d, v] of [[0, 0.95], [7, 0.75], [30, 0.5], [60, 0.4], [90, 0.3], [100, 0.3]]) assert.ok(Math.abs(stillWaiting(b, d) - v) < 1e-9, `day ${d}`);
  for (let d = 1; d <= 100; d++) assert.ok(stillWaiting(b, d) <= stillWaiting(b, d - 1) + 1e-12);
  assert.equal(playMonth(b, 100, 0.5), null); assert.equal(playMonth(b, 0, 1).outcome, 'waiting'); assert.deepEqual([playMonth(b, 91, 1).outcome, playMonth(b, 91, 1).days], ['day100', 9]);
  const n = 20000; let home = 0; for (let i = 0; i < n; i++) home += playMonth(b, 31, (i + 0.5) / n).outcome === 'adopted'; assert.ok(Math.abs(home / n - playMonth(b, 31, 1).odds) < 0.001);
});
