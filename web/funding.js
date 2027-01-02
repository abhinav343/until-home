// Money rules. All payments are simulated. Sponsors are charged at the end of a month, for days that really happened.
// Care: monthly sponsorship prices from SPCA Kota Kinabalu (Dec 2025). Clinic: SPCA Selangor's low-cost prices (page dated Nov 2022).
export const COSTS = { dog: { care: 120, vaccine: 50, neuter: 180 }, cat: { care: 80, vaccine: 50, neuter: 120 } };
export const CARD_CAP = 300, MIN = 15, DECLINES = 3, NEW_PETS = 3, CHAPTER = 100;
export function goal(profile, prediction, costs = COSTS) {
  const c = costs[profile.species];
  const oneOff = (profile.vaccinated === 'yes' ? 0 : c.vaccine) + (profile.neutered === 'yes' ? 0 : c.neuter);
  const monthly = Math.ceil((c.care + oneOff / Math.max(1, prediction.expectedDays / 30)) / 5) * 5;
  return { monthly, care: c.care, clinic: monthly - c.care, oneOff, total: Math.round((c.care * prediction.expectedDays / 30 + oneOff) / 10) * 10 };
}
export const newState = () => ({ pledges: [], closed: {}, goals: {}, clinicPaid: {}, history: [], declines: 0 });
export const raised = (s, petId) => s.pledges.filter((p) => p.petId === petId).reduce((a, p) => a + p.amount, 0);
export const cardTotal = (s, cardId) => s.pledges.filter((p) => p.cardId === cardId).reduce((a, p) => a + p.amount, 0);
export const room = (s, petId) => (s.closed[petId] || !s.goals[petId] ? 0 : Math.max(0, s.goals[petId].monthly - raised(s, petId)));
export const clinicDue = (s, petId) => s.goals[petId].oneOff - (s.clinicPaid[petId] || 0);
export const decline = (s) => ({ ...s, declines: s.declines + 1 });
export function pledge(s, petId, cardId, amount) {
  if (s.declines >= DECLINES) return { ok: false, message: 'Too many declined cards. A real site would block this visitor for a day.' };
  if (!Number.isInteger(amount) || amount < MIN) return { ok: false, message: `Choose a whole amount of RM ${MIN} or more.` };
  if (!(petId in s.goals)) return { ok: false, message: 'This pet is not open for sponsorship.' };
  if (s.closed[petId]) return { ok: false, message: 'This pet is no longer open for sponsorship. Choose another one.' };
  const left = room(s, petId);
  if (!left) return { ok: false, message: 'This pet is fully covered. Choose another one.' };
  const take = Math.min(amount, left);
  if (cardTotal(s, cardId) + take > CARD_CAP) return { ok: false, message: `One card can give up to RM ${CARD_CAP} a month. This limits stolen cards.` };
  return { ok: true, amount: take, trimmed: take < amount, state: { ...s, pledges: [...s.pledges, { petId, cardId, amount: take }] } };
}
// What a sponsor owes for one 30-day month. No check-in, no charge. No clinic receipt, no clinic share, and never more than the bill.
export function bill(amount, g, { days = 30, checkedIn = true, receipt = false, clinicLeft = g.oneOff ?? Infinity } = {}) {
  if (!Number.isInteger(days) || days < 0 || days > 30) throw new Error('Days must be a whole number from 0 to 30.');
  const sen = (x) => Math.round(x * 100) / 100, on = checkedIn ? 1 : 0;
  const care = sen(on * amount * (g.care / g.monthly) * (days / 30)), clinic = on && receipt ? Math.min(sen(amount * (g.clinic / g.monthly)), clinicLeft) : 0;
  return { care, clinic, charged: sen(care + clinic) };
}
export const OUTCOMES = ['adopted', 'waiting', 'died', 'silent', 'day100'];
// Ends a pet's month. A pet that is still waiting keeps its sponsor. Only an adoption can move a sponsorship on, and only day 100 can renew one, each on the sponsor's say-so.
export function close(s, petId, { outcome, days = 30, receipt = false, nextId = null, renew = false }) {
  if (!OUTCOMES.includes(outcome)) throw new Error('Unknown outcome.');
  if (s.closed[petId] || !s.goals[petId]) return { state: s, charged: 0, moved: 0, ended: 0 };
  const mine = s.pledges.filter((p) => p.petId === petId), stay = outcome === 'waiting' || (outcome === 'day100' && renew);
  let charged = 0, moved = 0, ended = 0, clinicLeft = clinicDue(s, petId);
  for (const p of mine) { const b = bill(p.amount, s.goals[petId], { days, receipt, clinicLeft, checkedIn: outcome !== 'silent' }); charged += b.charged; clinicLeft -= b.clinic; }
  charged = Math.round(charged * 100) / 100;
  let next = { ...s, clinicPaid: { ...s.clinicPaid, [petId]: s.goals[petId].oneOff - clinicLeft }, history: [...s.history, { petId, outcome, days, charged, renewed: stay }] };
  if (stay) return { state: next, charged, moved, ended };
  // A pet that reaches day 100 leaves only this sponsor's list. It stays open for others after a person has looked at the listing.
  next = { ...next, closed: outcome === 'day100' ? s.closed : { ...s.closed, [petId]: outcome }, pledges: s.pledges.filter((p) => p.petId !== petId) };
  for (const p of mine) {
    const take = outcome === 'adopted' && nextId && nextId !== petId ? Math.min(p.amount, room(next, nextId)) : 0;
    if (take) next = { ...next, pledges: [...next.pledges, { ...p, petId: nextId, amount: take }] };
    moved += take; ended += p.amount - take;
  }
  return { state: next, charged, moved, ended };
}
// Listings with unusual values wait for a person to look at them.
export function reviewFlags(p, alreadyAdded = 0) {
  const f = [];
  if (p.photos === 0) f.push('No photo');
  if (p.words < 10) f.push('Very short description');
  if (p.fee > 500) f.push('Unusually high adoption fee');
  if (p.age > 240) f.push('Age over 20 years');
  if (alreadyAdded >= NEW_PETS) f.push(`More than ${NEW_PETS} pets from a new rescuer`);
  return f;
}
