import { predict, validate, playMonth, BANDS } from './model.js';
import * as F from './funding.js';
import { forecast, fee, CASES, FEE } from './forecast.js';
import { h, pct, rm, age, curve, load, put } from './dom.js';
import { month } from './month.js';
const $ = (s, r = document) => r.querySelector(s), main = $('#main'), sheet = $('#sheet'), KEY = 'until-home-2';
let model, results, checks, pets, state, kind = 'all', toastTimer, heroPlayed = false;
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('on'), 5000); }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ state, added: pets.filter((p) => p.added).map(({ id, name, story, profile }) => ({ id, name, story, profile })) })); } catch { /* private mode: keep going without saving */ } };
const prep = (p) => { const prediction = predict(p.profile, model); return { ...p, prediction, goal: F.goal(p.profile, prediction) }; };
const REASON = {
  age: (p) => `${age(p.age)} old`, photos: (p) => `${p.photos === 0 ? 'no photos' : p.photos === 1 ? 'only one photo' : `${p.photos} photos`}`, words: (p) => `a ${p.words}-word description`,
  fee: (p) => (p.fee ? `an adoption fee of ${rm(p.fee)}` : 'no adoption fee'), gender: (p) => p.gender, size: (p) => `${p.size} size`, fur: (p) => `${p.fur} fur`,
  vaccinated: (p) => ({ yes: 'vaccinated', no: 'not vaccinated', unsure: 'vaccination unknown' })[p.vaccinated], dewormed: (p) => ({ yes: 'dewormed', no: 'not dewormed', unsure: 'deworming unknown' })[p.dewormed],
  neutered: (p) => ({ yes: 'already neutered', no: 'not neutered', unsure: 'neutering unknown' })[p.neutered], health: (p) => (p.health === 'healthy' ? 'healthy' : 'needs medical care'), breed: (p) => ({ mixed: 'mixed breed', domestic: 'domestic cat', named: 'a named breed' })[p.breed],
};
const reasonList = (p) => p.prediction.reasons.slice(0, 4).map((r) => h('li', {}, `${REASON[r.field](p.profile)}: ${r.change > 0 ? 'up' : 'down'} ${Math.round(Math.abs(r.change) * 100)} points`));
const picture = (p) => (p.photo ? h('img', { src: p.photo, alt: `${p.name}, ${p.profile.species}`, width: p.w, height: p.h, loading: 'lazy' }) : h('div', { class: 'noimg', 'aria-hidden': 'true' }, p.name.slice(0, 1).toUpperCase()));
const fund = (p) => { const r = F.raised(state, p.id); if (!r) return h('p', { class: 'needs' }, `Needs ${rm(p.goal.monthly)} a month`); return h('div', {}, h('div', { class: 'fund', role: 'img', 'aria-label': `${rm(r)} of ${rm(p.goal.monthly)} a month covered` }, h('i', { style: `width:${Math.min(100, (r / p.goal.monthly) * 100)}%` })), h('small', {}, `${rm(r)} of ${rm(p.goal.monthly)} a month`)); };
const waiting = () => pets.filter((p) => !state.closed[p.id]).sort((a, b) => b.prediction.rank - a.prediction.rank);

const AMOUNTS = [15, 30, 60];
const amounts = (name, legend, chosen, onpick) => h('fieldset', { class: 'amounts' }, h('legend', {}, legend), AMOUNTS.map((a) => h('label', {}, h('input', { type: 'radio', name, value: a, checked: a === chosen, onchange: onpick && (() => onpick(a)) }), h('span', {}, rm(a)))));
// The idea in one picture: a month of squares, a house to drag, and what it costs.
function hero(p) {
  let gift = 30, day = 12;
  const due = (d) => F.bill(gift, p.goal, { days: d }).charged, pays = h('p', { class: 'pays', 'aria-hidden': 'true' });
  const say = (d) => (d < 30 ? `${p.name} goes home on day ${d}. You pay ${rm(due(d))}.` : `${p.name} is still waiting after a month. You pay ${rm(due(d))}.`);
  const tell = (d) => put(pays, h('strong', {}, rm(due(d))), h('span', {}, d < 30 ? `${p.name} goes home on day ${d}, so you stop paying.` : `${p.name} waited all month. Next month starts now.`));
  const strip = month({ id: 'hero-day', days: day, label: `Drag the house to the day ${p.name} goes home`, speak: say, onpick: (d) => { day = d; tell(d); } });
  tell(day);
  if (!heroPlayed) { heroPlayed = true; setTimeout(() => strip.play(day, { each: tell }), 350); }
  return h('section', { class: 'hero' }, h('div', { class: 'pitch' }, h('h1', {}, `Feed ${p.name} until home.`), h('p', { class: 'lead' }, `Cover part of one rescue pet's care. You pay only for the days ${p.name} was still waiting.`),
    amounts('hero-amount', 'Each month I give up to', gift, (a) => { gift = a; tell(day); strip.show(day); }), strip.box, pays, h('button', { onclick: () => open(p.id, gift) }, `Sponsor ${p.name}`)),
  h('img', { src: p.photo, alt: `${p.name}, ${p.profile.species}`, width: p.w, height: p.h }));
}
const row = (p) => h('li', {}, picture(p), h('div', { class: 'what' }, h('h3', { class: 'name' }, p.name), h('p', { class: 'meta' }, `${p.profile.species === 'dog' ? 'Dog' : 'Cat'}, ${age(p.profile.age)}${p.profile.waited ? `, listed over ${p.profile.waited === 8 ? 'a week' : 'a month'} ago` : ''}`), h('p', {}, p.story)), curve(p),
  h('div', { class: 'act' }, h('div', {}, h('div', { class: 'big' }, pct(p.prediction.pLong)), h('small', {}, 'chance of waiting over 100 days')), fund(p), h('button', { onclick: () => open(p.id) }, `Meet ${p.name}`)));
function viewPets() {
  const open0 = waiting().filter((p) => p.photo && F.room(state, p.id) > 0), first = open0.find((p) => !p.goal.clinic) ?? open0[0], L = checks.lists, holder = h('div'), filter = h('div', { class: 'filter', role: 'group', 'aria-label': 'Show' });
  const draw = () => { const list = waiting().filter((p) => kind === 'all' || p.profile.species === kind); put(holder, list.length ? h('ol', { class: 'line' }, list.map(row)) : h('p', { class: 'pad' }, 'No pet in this list is waiting now.')); };
  const kinds = [['all', 'All'], ['dog', 'Dogs'], ['cat', 'Cats']].map(([k, t]) => h('button', { class: 'quiet', 'aria-pressed': String(kind === k), onclick: () => { kind = k; kinds.forEach((b, i) => b.setAttribute('aria-pressed', String(['all', 'dog', 'cat'][i] === k))); draw(); } }, t));
  put(filter, kinds); draw();
  return [first ? hero(first) : h('h1', { class: 'pad' }, 'Every pet here is covered.'),
    h('section', { class: 'intro' }, h('h2', {}, 'Longest wait first'), h('div', {}, h('p', {}, `In ${results.pets.toLocaleString('en-MY')} past listings, ${pct(results.baselineRates.longInTopFifth)} of pets were still waiting after 100 days. If one pet in five gets a sponsor, putting the ones with the most photos first reaches ${pct(L['most photos first'].reached)} of them. This order reaches ${pct(L['this ranking'].reached)}.`), h('p', {}, 'The red shape shows how the chance of still waiting falls day by day. A tall one needs you most.'))), filter, holder];
}
function open(id, gift = 15) {
  const p = pets.find((q) => q.id === id), left = F.room(state, id), err = h('p', { class: 'err', role: 'alert' });
  const form = h('form', { onsubmit: (e) => { e.preventDefault(); const d = new FormData(form), card = d.get('card');
    if (card === 'declined' && state.declines < F.DECLINES) { state = F.decline(state); save(); err.textContent = 'The test card was declined. Nothing was charged. Choose another card.'; return; }
    const r = F.pledge(state, id, card, Number(d.get('amount'))); if (!r.ok) { err.textContent = r.message; return; }
    state = r.state; save(); sheet.close(); location.hash = '#mine'; render(); toast(`${r.trimmed ? `${p.name} only needed ${rm(r.amount)} more, so that is your amount.` : `You now give ${p.name} up to ${rm(r.amount)} a month.`} This is a demo, so nothing will be charged.`); } },
    amounts('amount', 'Each month I give up to', gift),
    h('label', { for: 'card' }, 'Test card'), h('select', { name: 'card', id: 'card' }, h('option', { value: '1111' }, 'Test card ending 1111'), h('option', { value: '2222' }, 'Test card ending 2222'), h('option', { value: 'declined' }, 'Test card that gets declined')), h('p', { class: 'note' }, 'You pay on the last day of the month, for the days this pet was in care. It ends when they are adopted. When the listing reaches 100 days it only goes on if you say so.'), err, h('button', {}, `Sponsor ${p.name}`));
  put(sheet, h('button', { class: 'close', onclick: () => sheet.close() }, 'Close'), h('div', { class: 'sheet' }, h('div', { class: 'face' }, picture(p)), h('div', { class: 'facts' }, h('h2', { id: 'sheet-title' }, p.name), h('p', {}, p.story),
    h('section', { class: 'give' }, h('h3', {}, state.closed[id] ? 'Not open for sponsorship' : left > 0 ? `${rm(left)} a month still needed` : 'Fully covered'), left > 0 ? form : h('p', {}, 'You can choose another pet from the list.')),
    h('section', {}, h('h3', {}, 'How long could the wait be?'), curve(p, true), h('details', {}, h('summary', {}, 'The same as a table'), h('table', {}, h('tbody', {}, p.prediction.bands.map((b, i) => b > 0 && h('tr', {}, h('td', {}, i === 4 ? 'Still waiting after 100 days' : `Adopted ${i ? 'in ' : ''}${BANDS[i]}`), h('td', {}, pct(b)))))))),
    p.prediction.reasons.length > 0 && h('section', {}, h('h3', {}, 'What moves this estimate'), h('p', {}, 'Change in the chance of waiting over 100 days, compared with the most common answer. These are patterns in past listings, not causes.'), h('ul', {}, reasonList(p))),
    h('section', {}, h('h3', {}, 'Where the money goes'), h('table', {}, h('tbody', {}, [['Food and daily care', `${rm(p.goal.care)} a month`], p.goal.oneOff > 0 && ['Vaccination or neutering still needed, paid once', rm(p.goal.oneOff)], ['Goal each month', rm(p.goal.monthly)], ['Likely total up to day 100 of the listing', rm(p.goal.total)]].filter(Boolean).map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b)))))))));
  sheet.showModal(); sheet.scrollTop = 0;
}
const WHAT = { adopted: 'Went home', waiting: 'Is still waiting', died: 'Died', silent: 'Rescuer stopped checking in', day100: 'Reached 100 days' };
function story(e) {
  const name = pets.find((p) => p.id === e.petId)?.name ?? 'This pet', days = `${e.days} day${e.days === 1 ? '' : 's'}`;
  const all = state.history.slice(0, state.history.indexOf(e) + 1).filter((x) => x.petId === e.petId), total = all.length > 1 ? ` In all, ${all.reduce((a, x) => a + x.days, 0)} days for ${rm(Math.round(all.reduce((a, x) => a + x.charged, 0) * 100) / 100)}.` : '';
  return { adopted: [`${name} is home.`, `You looked after ${name} for ${days} this month. Charged: ${rm(e.charged)}.${total}`], waiting: [`${name} is still waiting.`, `You paid ${rm(e.charged)} for ${days}, and your sponsorship went on.${total}`], died: [`${name} has died.`, `We are sorry. You were charged ${rm(e.charged)} for the ${days} ${name} was cared for, and nothing after that.`],
    silent: [`${name}'s sponsorship is paused.`, 'The rescuer did not post a check-in photo, so you were charged RM 0. A person will contact them.'],
    day100: [`${name} has waited 100 days.`, `Charged for the last month: ${rm(e.charged)}. ${e.renewed ? `You chose to stay with ${name}.` : 'Your sponsorship has ended, because it never renews by itself.'} A person now looks at the listing with the rescuer.`] }[e.outcome];
}
function monthEnd(p) {
  const next = () => waiting().find((q) => q.id !== p.id && F.room(state, q.id) > 0), out = h('div', { class: 'choices', 'aria-live': 'polite' });
  const gone = state.history.filter((e) => e.petId === p.id && e.renewed).length, from = p.profile.waited + 30 * gone, B = p.prediction.bands, ahead = playMonth(B, from, 1);
  const strip = month({ days: 0 }), what = h('select', { id: `w-${p.id}`, onchange: () => { if (what.value === 'day100' || what.value === 'waiting') day.value = 30; settle(); } }, h('option', { value: '' }, 'Choose'), F.OUTCOMES.map((k) => h('option', { value: k }, WHAT[k]))), day = h('input', { id: `d-${p.id}`, type: 'number', min: 0, max: 30, value: 12, oninput: () => settle() });
  const paid = p.goal.oneOff > 0 && h('input', { id: `r-${p.id}`, type: 'checkbox', onchange: () => settle() });
  const finish = (more) => () => { const to = more.move ? next() : null, r = F.close(state, p.id, { outcome: what.value, days: Number(day.value), receipt: !!(paid && paid.checked), nextId: to?.id, renew: more.renew }); state = r.state; save(); render(); main.focus({ preventScroll: true }); toast(to ? `${rm(r.moved)} a month moved to ${to.name}${r.ended ? `, and ${rm(r.ended)} ended` : ''}.` : what.value === 'waiting' ? `${p.name}'s next month has started.` : more.renew ? `You are staying with ${p.name}.` : 'This sponsorship has ended.'); };
  // Draws the bill for whatever happened, by luck or by choice.
  const settle = (drawn) => {
    const days = Number(day.value), k = what.value; if (!k) { put(out); return; }
    if (day.value === '' || !Number.isInteger(days) || days < 0 || days > 30) { put(out, h('p', { class: 'err', role: 'alert' }, 'Enter a whole number of days from 0 to 30.')); return; }
    if (drawn !== true) strip.show(k === 'silent' ? 0 : days, k !== 'adopted');
    const b = state.pledges.filter((q) => q.petId === p.id).map((q) => F.bill(q.amount, state.goals[p.id], { days, receipt: !!(paid && paid.checked), clinicLeft: F.clinicDue(state, p.id), checkedIn: k !== 'silent' })), care = b.reduce((a, x) => a + x.care, 0), clinic = b.reduce((a, x) => a + x.clinic, 0), to = next();
    put(out, h('p', {}, h('strong', { class: 'result-line' }, { adopted: `${p.name} went home on day ${days}. `, waiting: `${p.name} is still waiting. `, day100: `${p.name} has now waited 100 days. ` }[k] ?? ''), h('strong', {}, `You would pay ${rm(Math.round((care + clinic) * 100) / 100)}. `), k === 'silent' ? 'No check-in photo, no charge.' : `${rm(Math.round(care * 100) / 100)} for ${days} day${days === 1 ? '' : 's'} of care${clinic ? ` and ${rm(Math.round(clinic * 100) / 100)} towards the clinic bill` : ''}.`),
      k === 'adopted' && to && h('button', { onclick: finish({ move: true }) }, `Move to ${to.name}`), k === 'waiting' && h('button', { onclick: finish({ renew: true }) }, 'Go to next month'), k === 'day100' && h('button', { onclick: finish({ renew: true }) }, `Stay with ${p.name}`), k !== 'waiting' && h('button', { class: k === 'died' || k === 'silent' ? '' : 'quiet', onclick: finish({}) }, 'End it here'));
  };
  const pass = h('button', { onclick: () => { const r = playMonth(B, from, Math.random()); pass.disabled = true; put(out); strip.play(r.days, { still: r.outcome !== 'adopted', done: () => { what.value = r.outcome; day.value = r.days; settle(true); pass.disabled = false; pass.textContent = 'Try that month again'; } }); } }, 'Let a month pass');
  return h('div', { class: 'month' }, strip.box, ahead ? h('p', {}, `The model gives ${p.name} a ${pct(ahead.odds)} chance of going home in the next ${ahead.last} days.`) : h('p', {}, `${p.name} has waited over 100 days. The past listings stop there, so there are no odds after that. You can still choose what happens.`),
    ahead && pass, out, h('details', { open: !ahead }, h('summary', {}, 'Choose what happens yourself'), h('div', { class: 'pick' }, h('div', {}, h('label', { for: `w-${p.id}` }, 'What happened'), what), h('div', {}, h('label', { for: `d-${p.id}` }, 'Days in care this month'), day), paid && h('label', { class: 'tick' }, paid, ' The clinic receipt was checked'))));
}
function viewMine() {
  const ids = [...new Set(state.pledges.map((p) => p.petId))], total = state.pledges.reduce((a, p) => a + p.amount, 0);
  return [h('div', { class: 'page' }, h('h1', {}, 'My sponsorships'), ids.length ? h('p', {}, `You give up to ${rm(total)} a month. In a real version the rescuer reports what happened. Here, let a month pass and see: the chances come from the model.`) : [h('p', {}, 'You are not sponsoring a pet right now. Pick one, and you can play its months forward here.'), h('a', { class: 'btn', href: '#pets' }, 'Choose a pet')],
    h('ul', { class: 'mine' }, ids.map((id) => { const p = pets.find((q) => q.id === id); return h('li', {}, h('div', {}, picture(p), h('h2', { class: 'name' }, p.name), h('p', {}, `Up to ${rm(F.raised(state, id))} a month`)), monthEnd(p)); })),
    state.history.length > 0 && [h('h2', {}, 'What your money did'), h('ul', { class: 'past' }, state.history.slice().reverse().map((e) => { const [t, d] = story(e), name = pets.find((p) => p.id === e.petId)?.name; return h('li', { class: e.outcome === 'adopted' ? 'home' : e.outcome }, h('h3', { class: 'name' }, t), h('p', {}, d), e.outcome === 'adopted' && h('button', { class: 'quiet', onclick: async () => { const text = `${name} found a home, and I helped feed ${name} until that day. The next pet in line is waiting.`; try { await navigator.clipboard.writeText(text); toast('Copied. Paste it wherever you like.'); } catch { toast(text); } } }, 'Copy a message to share')); }))],
    (ids.length > 0 || state.history.length > 0 || state.declines > 0 || pets.some((p) => p.added)) && h('button', { class: 'quiet', onclick: () => { pets = pets.filter((p) => !p.added); start(); save(); render(); toast('The demo is back to the start.'); } }, 'Reset the demo'))];
}
const YNU = { yes: 'Yes', no: 'No', unsure: 'Not sure' };
const GROUPS = { 'The pet': [['species', 'Species', { cat: 'Cat', dog: 'Dog' }], ['age', 'Age in months', 'number'], ['gender', 'Sex', { male: 'Male', female: 'Female' }], ['size', 'Adult size', { small: 'Small', medium: 'Medium', large: 'Large' }], ['fur', 'Fur', { short: 'Short', medium: 'Medium', long: 'Long' }], ['breed', 'Breed', { mixed: 'Mixed', domestic: 'Domestic cat', named: 'A named breed' }]],
  'Health': [['health', 'Health', { healthy: 'Healthy', 'needs care': 'Needs medical care' }], ['vaccinated', 'Vaccinated', YNU], ['dewormed', 'Dewormed', YNU], ['neutered', 'Neutered', YNU]],
  'The listing': [['words', 'Description', 'text'], ['photos', 'Number of photos', 'number'], ['fee', 'Adoption fee in RM', 'number'], ['waited', 'Already listed for', { 0: 'Less than 8 days', 8: '8 to 30 days', 31: '31 to 100 days' }]] };
const FIELDS = Object.values(GROUPS).flat();
const EXAMPLES = { 'An old dog': { name: 'Bruno', species: 'dog', age: 84, gender: 'male', size: 'large', fur: 'short', breed: 'mixed', health: 'healthy', vaccinated: 'yes', dewormed: 'yes', neutered: 'yes', words: 'Bruno guarded a workshop until it closed. He is calm on a lead and sleeps most of the afternoon.', photos: 2, fee: 0, waited: 8 },
  'A kitten': { name: 'Luna', species: 'cat', age: 2, gender: 'female', size: 'small', fur: 'medium', breed: 'domestic', health: 'healthy', vaccinated: 'no', dewormed: 'yes', neutered: 'no', words: 'Luna was found in a drain with two brothers. She eats well, uses the tray and follows people around the house.', photos: 6, fee: 0, waited: 0 },
  'A poor listing': { name: 'Dog', species: 'dog', age: 24, gender: 'male', size: 'medium', fur: 'short', breed: 'mixed', health: 'healthy', vaccinated: 'unsure', dewormed: 'unsure', neutered: 'unsure', words: 'Need home urgent', photos: 0, fee: 0, waited: 0 } };
const countWords = (t) => (t ? t.split(/\s+/).length : 0);
function viewRescuers() {
  const start0 = () => [h('h2', {}, 'Your estimate'), h('p', {}, 'Fill in the form, or start from an example, to see the waiting time and a monthly goal.')], out = h('div', { class: 'result', 'aria-live': 'polite' }, start0());
  const read = () => { const d = new FormData(form), p = {}; for (const [k, , t] of FIELDS) { const v = String(d.get(k) ?? '').trim(); p[k] = t === 'text' ? countWords(v) : t === 'number' || k === 'waited' ? (v === '' ? NaN : Number(v)) : v; } return p; };
  const clear = () => { form.querySelectorAll('.err').forEach((x) => { x.textContent = ''; }); form.querySelectorAll('[aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid')); };
  const answer = (profile, name) => {
    const p = prep({ id: `new-${Date.now()}`, name, story: 'Added by a rescuer in this demo.', profile, added: true }), flags = F.reviewFlags(profile, pets.filter((q) => q.added).length), better = predict({ ...profile, photos: Math.max(5, profile.photos), words: Math.max(80, profile.words) }, model).pLong;
    const add = h('button', { onclick: () => { pets.push(p); state = { ...state, goals: { ...state.goals, [p.id]: p.goal } }; save(); add.disabled = true; add.textContent = 'Added'; toast(`${p.name} is now in the list.`); } }, `Add ${name} to the list`);
    put(out, h('h2', {}, name), h('div', { class: 'big' }, pct(p.prediction.pLong)), h('p', {}, 'chance of waiting over 100 days'), curve(p, true), h('p', {}, `Goal: ${rm(p.goal.monthly)} a month. Likely total up to day 100 of the listing: ${rm(p.goal.total)}.`), better < p.prediction.pLong - 0.02 && h('p', {}, h('strong', {}, 'Improve the listing. '), `Pets like ${name} listed with ${Math.max(5, profile.photos)} photos and ${Math.max(80, profile.words)} words waited that long ${pct(better)} of the time. That is a pattern, not a promise. It does not change the place in the list.`),
      p.prediction.reasons.length > 0 && h('div', {}, h('h3', {}, 'What moves this estimate'), h('ul', {}, reasonList(p))), h('div', { class: 'next' }, flags.length ? [h('p', { class: 'hold' }, h('strong', {}, 'Held for a person to check. '), `${flags.join('. ')}.`)] : add));
  };
  const nameOf = () => String(new FormData(form).get('name')).trim();
  // Once there is an estimate, changing any answer updates it straight away.
  let shown = false; const again = () => { if (shown && nameOf() && !validate(read()).length) { clear(); answer(read(), nameOf()); } };
  const field = ([k, label, t]) => { const a = { id: `f-${k}`, name: k, 'aria-describedby': `e-${k}`, onchange: again }; return h('div', { class: t === 'text' ? 'wide' : '' }, h('label', { for: `f-${k}` }, label), t === 'text' ? h('textarea', { ...a, rows: 3, maxlength: 5000 }) : t === 'number' ? h('input', { ...a, inputmode: 'numeric', autocomplete: 'off' }) : h('select', a, h('option', { value: '' }, 'Choose'), Object.entries(t).map(([v, s]) => h('option', { value: v }, s))), h('span', { class: 'err', id: `e-${k}` })); };
  const form = h('form', { class: 'sheetform', novalidate: true, onsubmit: (e) => { e.preventDefault(); const profile = read(), name = nameOf(), errs = validate(profile); if (!name) errs.unshift({ field: 'name', message: 'Enter a name.' });
    clear(); errs.forEach(({ field: f, message }) => { form.elements[f].setAttribute('aria-invalid', 'true'); $(`#e-${f}`, form).textContent = message; });
    if (errs.length) { shown = false; const bad = errs.map((x) => x.field); form.elements[['name', ...FIELDS.map(([k]) => k)].find((k) => bad.includes(k))].focus(); put(out, h('h2', {}, 'Your estimate'), h('p', {}, 'Some answers need fixing first.')); return; }
    shown = true; answer(profile, name); reveal(); } },
    h('div', { class: 'wide' }, h('label', { for: 'f-name' }, 'Name'), h('input', { id: 'f-name', name: 'name', maxlength: 40, autocomplete: 'off', 'aria-describedby': 'e-name', onchange: again }), h('span', { class: 'err', id: 'e-name' })),
    Object.entries(GROUPS).map(([t, list]) => h('fieldset', {}, h('legend', {}, t), h('div', { class: 'form' }, list.map(field)))), h('button', {}, 'Get the estimate'));
  // On a phone the answer sits below the form, so bring it into view.
  const reveal = () => { if (globalThis.matchMedia?.('(max-width:760px)').matches) out.scrollIntoView({ block: 'start' }); };
  const use = (o) => { for (const [k, v] of Object.entries(o)) form.elements[k].value = v; clear(); shown = true; answer(read(), o.name); reveal(); };
  return [h('div', { class: 'page wideform' }, h('h1', {}, 'How long will they wait?'), h('p', {}, 'Enter one pet as you would list it. The estimate is worked out on your device and nothing is sent anywhere.'),
    h('div', { class: 'filter', role: 'group', 'aria-label': 'Start from an example' }, Object.entries(EXAMPLES).map(([t, o]) => h('button', { type: 'button', class: 'quiet', onclick: () => use(o) }, t))), h('div', { class: 'two' }, form, out))];
}
const table = (head, rows) => h('table', {}, h('thead', {}, h('tr', {}, head.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, rows.map((r) => h('tr', {}, r.map((t) => h('td', {}, t))))));
function viewHow() {
  const R = checks.ranking, facts = R['pet facts, same model'], B = checks.budget['top fifth'], days = (x) => `${Math.round(x)} days`, pets0 = pets[0];
  const calc = h('div', { 'aria-live': 'polite' }), inputs = [['visitors', 'Visitors in a month'], ['rate', 'New sponsors per 1,000 visitors'], ['gift', 'Monthly amount in RM'], ['move', 'Percent who move to a new pet']];
  const f = h('div', { class: 'form' }, inputs.map(([k, l]) => h('div', {}, h('label', { for: `c-${k}` }, l), h('input', { id: `c-${k}`, type: 'number', min: 0, value: CASES.middle[k], oninput: () => work() }))));
  const work = () => { const v = Object.fromEntries(inputs.map(([k]) => { const x = $(`#c-${k}`, f).value; return [k, x === '' ? NaN : Number(x)]; }));
    if (!Object.values(v).every((x) => Number.isFinite(x) && x >= 0) || v.rate > 1000 || v.move > 100) { put(calc, h('p', { class: 'err' }, 'Enter numbers of 0 or more, at most 1,000 sponsors per 1,000 visitors and 100 percent.')); return; }
    const o = forecast(v, facts.topFifth); put(calc, h('p', {}, h('strong', { class: 'big' }, rm(Math.round(o.last))), ' reaches rescuers in month 12.'), h('p', {}, `The first month brings ${rm(Math.round(o.first))} and the whole year ${rm(Math.round(o.year))}, from about ${Math.round(o.sponsors)} active sponsors at the end. Payment fees take ${pct(o.feeShare)}. Hosting costs RM 0 at this size.`)); };
  const preset = h('div', { class: 'filter', role: 'group', 'aria-label': 'Starting guesses' }, Object.keys(CASES).map((k) => h('button', { class: 'quiet', onclick: () => { for (const [n] of inputs) $(`#c-${n}`, f).value = CASES[k][n]; work(); } }, k[0].toUpperCase() + k.slice(1))));
  work();
  const part = (title, ...kids) => h('section', { class: 'part' }, h('h2', {}, title), h('div', {}, kids)), L = checks.lists;
  const order = [['this ranking', 'This ranking'], ['species and age', 'Species and age only'], ['at random', 'Picked at random'], ['most photos first', 'Most photos first'], ['youngest first', 'Youngest first']];
  const bars = h('table', { class: 'bars' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Who comes first'), h('th', { scope: 'col' }, 'Long-waiting pets reached'))), h('tbody', {}, order.map(([k, t], n) => h('tr', { class: n ? '' : 'ours' }, h('th', { scope: 'row' }, t), h('td', {}, h('span', { class: 'track' }, h('i', { style: `width:${L[k].reached * 100 / 0.4}%` })), h('b', {}, pct(L[k].reached)))))));
  return [h('div', { class: 'page how' }, h('h1', {}, 'How it works'), h('p', { class: 'lead' }, 'A rescuer lists a pet. The model works out how long it is likely to wait and what its care will cost in the first 100 days. Supporters cover shares of that until the pet is adopted.'),
    part('Who comes first', h('p', {}, `Say one pet in five gets a sponsor. How many of the pets that wait over 100 days does each order reach? The model learned from ${results.pets.toLocaleString('en-MY')} past PetFinder.my listings and was tested on rescuers it had never seen.`), bars,
      h('p', { class: 'after' }, 'Showing the pets with the most photos first does worse than picking at random, because pets with many photos were adopted sooner.'),
      h('p', {}, `Of the 20% ranked first here, ${pct(facts.topFifth)} really waited over 100 days. Species and age alone get ${pct(R['species and age'].topFifth)}, and picking at random ${pct(results.baselineRates.longInTopFifth)}.`),
      h('p', {}, `Photo count, text length and fee are left out of the ranking. With them it would get ${pct(R['as listed'].topFifth)}, but a rescuer could move a pet up by about ${Math.round(checks.gaming['one photo, under 10 words'].placesUp * 100)} places in 100 just by writing a worse listing.`)),
    part('What happens to the money', h('div', { class: 'words' }, table(['If the pet', 'The sponsor pays'], [['is adopted', 'For the days up to that date. Then they stop, or move to the next pet.'], ['is still waiting', 'For the month. The sponsorship goes on.'], ['dies', 'For the days it was cared for. Nothing moves on by itself.'], ['reaches 100 days', 'Nothing more, unless they say yes to another 100 days. A person looks at the listing.'], ['has no check-in photo that month', 'RM 0. The sponsorship is paused.'], ['needs the clinic', 'Their share of the bill, once the receipt has been checked, and never more than the bill.']])),
      h('p', { class: 'after' }, 'Charging at the end of the month means nobody holds a sponsor\'s money and there is nothing to refund.')),
    part('Is the budget right?', h('p', {}, 'Days of care in the first 100, for the pets ranked first. The same budget for every pet would leave the ones who wait longest short.'),
      table(['How the budget is set', 'Average days'], [['What really happened', days(B.realDays)], ['This model', days(B.model)], ['Species and age only', days(B.speciesAge)], ['Same for every pet', days(B.flat)]])),
    part('When it says 60%, is it 60%?', table(['Predicted chance', 'What happened'], results.calibration.predicted.map((p, i) => [pct(p), pct(results.calibration.actual[i])]).filter((_, i) => i % 3 === 0)),
      h('p', { class: 'after' }, `The odds are updated while a pet waits. After a month, ${pct(checks.waited['31 days'].real)} of the pets still listed went on to pass 100 days, and the updated odds said ${pct(checks.waited['31 days'].updated)}.`)),
    part('What it gets wrong', h('p', {}, `For one pet the estimate is off by ${Math.round(checks.budget['error per pet, days'].model)} days on average, so it is a guide for a group of pets and not a promise about one. It is weakest on pets listed without photos. The listings are several years old, and the data does not say how long the longest waits lasted, so no figure here goes past 100 days.`),
      h('p', {}, 'The data only says which span of days a pet was adopted in. The curves join those points with straight lines.')),
    part('Keeping it honest', h('ul', {}, ['Rescuers do not choose the goal. It is worked out from the pet.', 'A pet cannot be given more than its goal.', `One card can give at most ${rm(F.CARD_CAP)} a month, and ${F.DECLINES} declined cards block a visitor.`, `Listings with no photo, almost no text or a very high fee wait for a person, and so does a new rescuer's pet number ${F.NEW_PETS + 1}.`].map((t) => h('li', {}, t)))),
    part('What it could raise', h('p', {}, 'These are starting guesses, not results. Change them to your own. The time a sponsor stays with a pet comes from the model.'), preset, f, h('div', { class: 'after' }, calc)),
    part('Put it on a listing page', h('p', {}, 'This card is one line of HTML. It is what a pet\'s page on another site would show.'), h('iframe', { src: `embed.html?pet=${pets0.id}`, title: `Sponsor card for ${pets0.name}`, loading: 'lazy' }), h('p', {}, h('code', {}, `<iframe src="embed.html?pet=${pets0.id}" title="Sponsor ${pets0.name}"></iframe>`))),
    part('Where the prices come from', h('ul', {}, h('li', {}, `Care: dogs ${rm(F.COSTS.dog.care)} and cats ${rm(F.COSTS.cat.care)} a month, the sponsorship prices SPCA Kota Kinabalu gave in December 2025. `, h('a', { href: 'https://newswav.com/article/urgent-spca-plea-to-help-sponsor-strays-A2512_NJEaZX' }, 'Article'), '. The same shelter spends about RM 90,000 a month on 310 animals, or RM 290 each, so a full goal here pays only part of it.'),
      h('li', {}, `Clinic: vaccination ${rm(F.COSTS.dog.vaccine)}, neutering ${rm(F.COSTS.dog.neuter)} for dogs and ${rm(F.COSTS.cat.neuter)} for cats, from SPCA Selangor's low-cost list. `, h('a', { href: 'https://www.spca.org.my/what-we-do/spay-neuter/' }, 'Price list'), '.'),
      h('li', {}, `Payment fee: ${FEE.percent}% and ${rm(FEE.flat)} for each charge, Stripe's listed price in Malaysia. On ${rm(15)} that is ${rm(Math.round(fee(15) * 100) / 100)}. `, h('a', { href: 'https://stripe.com/en-my/pricing' }, 'Pricing'), '.'),
      h('li', {}, 'Donors who quit: 71% of monthly donors are still active after a year. ', h('a', { href: 'https://mrbenchmarks.com/fundraising/' }, 'M+R Benchmarks'), '.'))))];
}
const VIEWS = { pets: viewPets, mine: viewMine, rescuers: viewRescuers, how: viewHow };
function render() { const k = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'pets'; put(main, ...VIEWS[k]().filter(Boolean)); document.querySelectorAll('nav a').forEach((a) => (a.hash === `#${k}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))); }
function start() { state = F.newState(); for (const p of pets) state.goals[p.id] = p.goal; }
async function boot() {
  [model, results, checks, pets] = await Promise.all(['model.json', 'results.json', 'checks.json', 'pets.json'].map(load)); pets = pets.map(prep); start();
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) { pets.push(...s.added.map((p) => prep({ ...p, added: true }))); start(); state = { ...state, pledges: s.state.pledges.filter((p) => p.petId in state.goals), closed: s.state.closed, history: s.state.history, declines: s.state.declines, clinicPaid: s.state.clinicPaid }; } } catch { localStorage.removeItem(KEY); pets = pets.filter((p) => !p.added); start(); }
  $('#credits').append(...pets.filter((p) => p.credit).map((p) => h('li', {}, `${p.name}: ${p.credit.by}, ${p.credit.licence}, resized. `, h('a', { href: p.credit.page }, 'Source'))));
  // The address after # picks the page, so the skip link moves focus itself.
  document.querySelector('.skip')?.addEventListener('click', (e) => { e.preventDefault(); main.focus(); });
  addEventListener('hashchange', () => { sheet.close(); render(); scrollTo(0, 0); main.focus({ preventScroll: true }); }); render();
}
boot().catch(() => put(main, h('p', { class: 'pad' }, 'The pets could not be loaded. Check your connection and reload the page.')));
