// One pet's sponsor card, made to sit inside a listing page: embed.html?pet=kopi
import { predict } from './model.js';
import { goal } from './funding.js';
import { h, pct, rm, curve, load, put } from './dom.js';
const box = document.querySelector('#card');
try {
  const [model, pets] = await Promise.all(['model.json', 'pets.json'].map(load));
  const p = pets.find((q) => q.id === new URLSearchParams(location.search).get('pet')) || pets[0];
  p.prediction = predict(p.profile, model); const g = goal(p.profile, p.prediction);
  put(box, h('h1', { class: 'name' }, `Keep ${p.name} fed until home`), h('p', {}, `${pct(p.prediction.pLong)} chance of waiting over 100 days. ${p.name} needs ${rm(g.monthly)} a month.`), curve(p),
    h('p', {}, h('a', { class: 'btn', href: './#pets', target: '_top' }, `Sponsor ${p.name}`)), h('small', {}, 'Demo. No real money moves.'));
} catch { put(box, h('p', {}, 'The sponsor card could not be loaded.')); }
