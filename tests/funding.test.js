import test from 'node:test'; import assert from 'node:assert/strict';
import { goal, bill, newState, pledge, close, decline, raised, cardTotal, reviewFlags, CARD_CAP } from '../web/funding.js';
import { forecast, fee, CASES } from '../web/forecast.js';
const G = (monthly, care = monthly) => ({ monthly, care, clinic: monthly - care, oneOff: 45 });
const s0 = () => ({ ...newState(), goals: { a: G(100, 80), b: G(20), c: G(5000) } });
const eq = assert.deepEqual;
test('goal covers care plus treatment still needed, and its parts add up', () => { const g = goal({ species: 'cat', vaccinated: 'no', neutered: 'yes' }, { expectedDays: 60 }); eq([g.monthly, g.care, g.clinic, g.oneOff, g.total], [105, 80, 25, 50, 210]); });
test('a pledge above what is left is cut to the remainder', () => { const r = pledge(s0(), 'b', 'x', 50); eq([r.ok, r.amount, r.trimmed], [true, 20, true]); assert.equal(pledge(r.state, 'b', 'y', 15).ok, false); });
test('one card stops at the monthly cap', () => { let s = s0(), r; while ((r = pledge(s, 'c', 'x', 50)).ok) s = r.state; assert.equal(cardTotal(s, 'x'), CARD_CAP); assert.equal(pledge(s, 'c', 'y', 50).ok, true); });
test('bad amounts are refused', () => { for (const a of [0, -5, 14, 17.5, NaN, '15']) assert.equal(pledge(s0(), 'a', 'x', a).ok, false); });
test('a month is charged by days in care, and the clinic share needs a receipt', () => {
  eq(bill(50, G(100, 80)), { care: 40, clinic: 0, charged: 40 }); eq(bill(50, G(100, 80), { days: 12, receipt: true }), { care: 16, clinic: 10, charged: 26 });
  eq(bill(50, G(100, 80), { checkedIn: false, receipt: true }).charged, 0); for (const days of [-1, 31, 2.5, NaN]) assert.throws(() => bill(50, G(100), { days })); });
test('a sponsor never pays more than the amount they chose', () => { for (let d = 0; d <= 30; d++) for (const a of [15, 30, 60]) assert.ok(bill(a, G(195, 120), { days: d, receipt: true }).charged <= a); });
test('adoption ends or moves a sponsorship and never overfills', () => {
  const s = pledge(s0(), 'a', 'x', 50).state; let r = close(s, 'a', { outcome: 'adopted', days: 15 }); eq([r.charged, r.moved, r.ended, r.state.pledges.length], [20, 0, 50, 0]);
  r = close(s, 'a', { outcome: 'adopted', days: 15, nextId: 'b' }); eq([r.moved, r.ended, raised(r.state, 'b')], [20, 30, 20]); assert.equal(pledge(r.state, 'a', 'x', 15).ok, false); assert.equal(close(r.state, 'a', { outcome: 'adopted', nextId: 'c' }).moved, 0); });
test('death or silence never moves money on', () => { const s = pledge(s0(), 'a', 'x', 50).state; for (const outcome of ['died', 'silent']) { const r = close(s, 'a', { outcome, days: 30, nextId: 'b', renew: true }); eq([r.moved, r.ended, raised(r.state, 'b'), r.charged], [0, 50, 0, outcome === 'silent' ? 0 : 40]); } });
test('day 100 ends the sponsorship unless the sponsor renews, and the pet stays open', () => { const s = pledge(s0(), 'a', 'x', 50).state; let r = close(s, 'a', { outcome: 'day100' }); eq([raised(r.state, 'a'), 'a' in r.state.closed], [0, false]); r = close(s, 'a', { outcome: 'day100', renew: true }); eq([raised(r.state, 'a'), r.charged], [50, 40]); });
test('clinic shares stop when the bill is paid', () => { let s = { ...pledge(s0(), 'a', 'x', 100).state }, got = []; for (let i = 0; i < 4; i++) { const r = close(s, 'a', { outcome: 'day100', renew: true, receipt: true }); got.push(r.charged); s = r.state; } eq(got, [100, 100, 85, 80]); });
test('three declined cards block further tries', () => { let s = s0(); for (let i = 0; i < 3; i++) { assert.equal(pledge(s, 'a', 'x', 15).ok, true); s = decline(s); } assert.equal(pledge(s, 'a', 'x', 15).ok, false); });
test('odd listings are held for review', () => { eq(reviewFlags({ photos: 3, words: 40, fee: 0, age: 6 }), []); assert.equal(reviewFlags({ photos: 0, words: 2, fee: 900, age: 250 }, 3).length, 5); });
test('forecast: fee is right, more moving on never lowers the total, zero visitors give zero', () => { assert.ok(Math.abs(fee(15) - 1.555) < 1e-9); const f = (o) => forecast({ ...CASES.middle, ...o }, 0.53).year; assert.ok(f({ move: 0 }) < f({ move: 50 }) && f({ move: 50 }) < f({ move: 100 })); assert.equal(f({ visitors: 0 }), 0); });
test('a pet that is still waiting keeps its sponsor and is charged for the month', () => { const s = pledge(s0(), 'a', 'x', 50).state, r = close(s, 'a', { outcome: 'waiting', days: 30 }); eq([r.charged, r.ended, raised(r.state, 'a'), r.state.history[0].renewed, 'a' in r.state.closed], [40, 0, 50, true, false]); });
