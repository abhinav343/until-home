// Scores a pet profile in the browser. Must match encode() in model/train.py.
export const BANDS = ['the same day', '1 to 7 days', '8 to 30 days', '31 to 90 days', 'more than 100 days'];
// Care days used for money, the middle of each band. The data stops at 100 days, so the money does too.
export const BAND_DAYS = [0, 4, 19, 60, 100];
// A pet already listed this many days cannot fall in the earlier bands any more.
export const WAITED = { 0: 0, 8: 2, 31: 3 };
// What a rescuer can change by typing. These never affect a pet's place in the list.
export const LISTING = ['photos', 'words', 'fee'];
const CHOICES = {
  species: ['cat', 'dog'], gender: ['male', 'female', 'mixed'], size: ['small', 'medium', 'large'], fur: ['short', 'medium', 'long'],
  vaccinated: ['yes', 'no', 'unsure'], dewormed: ['yes', 'no', 'unsure'], neutered: ['yes', 'no', 'unsure'],
  health: ['healthy', 'needs care'], breed: ['mixed', 'domestic', 'named'],
};
const NUMBERS = { age: ['age in months', 0, 300], photos: ['number of photos', 0, 30], fee: ['adoption fee', 0, 3000], words: ['description length', 0, 5000] };

export function validate(p) {
  const errors = [];
  for (const [k, ok] of Object.entries(CHOICES)) if (!ok.includes(p[k])) errors.push({ field: k, message: `Choose an option for ${k}.` });
  for (const [k, [label, lo, hi]] of Object.entries(NUMBERS)) {
    const v = p[k];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < lo || v > hi) errors.push({ field: k, message: `Enter the ${label} as a whole number from ${lo} to ${hi}.` });
  }
  if (!((p.waited ?? 0) in WAITED)) errors.push({ field: 'waited', message: 'Choose how long the pet has been listed.' });
  return errors;
}
const level = (edges, v) => edges.filter((e) => v >= e).length;
export function encode(p, m) {
  const e = { ...p };
  e.age = p.species + level(m.edges.age, p.age);
  for (const k of ['photos', 'fee', 'words']) e[k] = String(level(m.edges[k], p[k]));
  return e;
}
function bandsFor(e, m, from = 0) {
  const z = m.intercept.slice();
  for (const f of m.fields) (m.weights[f][e[f]] || []).forEach((w, i) => { z[i] += w; });
  const top = Math.max(...z), q = z.map((v, i) => (i < from ? 0 : Math.exp(v - top))), s = q.reduce((a, b) => a + b, 0);
  return q.map((v) => v / s);
}
export function predict(p, m) {
  const errors = validate(p);
  if (errors.length) throw new Error(errors[0].message);
  const waited = p.waited ?? 0, from = WAITED[waited], e = encode(p, m), bands = bandsFor(e, m, from), pLong = bands[4];
  // How the 100-day chance moves when one field is swapped for its most common value.
  const reasons = m.fields.filter((f) => f !== 'species').map((f) => {
    const usual = f === 'age' ? m.typical.age[p.species] : m.typical[f];
    return { field: f, change: pLong - bandsFor({ ...e, [f]: usual }, m, from)[4] };
  }).filter((r) => Math.abs(r.change) >= 0.02).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  // The place in the list uses facts about the pet only, so a poor listing cannot jump the queue.
  const rank = bandsFor({ ...e, ...Object.fromEntries(LISTING.map((f) => [f, m.typical[f]])) }, m, from)[4];
  return { bands, pLong, rank, expectedDays: bands.reduce((s, b, i) => s + b * Math.max(0, BAND_DAYS[i] - waited), 0), reasons };
}
