"""Builds model/until-home.ipynb. Feature code is copied from train.py so the two cannot drift apart."""
import json
src=open('model/train.py',encoding='utf8').read()
features=src[src.index('AGE=['):src.index('def main()')].replace("pd.read_csv('data/petfinder-adoption-prediction/train/train.csv')","pd.read_csv(PATH)").strip()
C=[]
def md(t): C.append(dict(cell_type='markdown',metadata={},source=t.strip()))
def py(t): C.append(dict(cell_type='code',metadata={},execution_count=None,outputs=[],source=t.strip()))
md("""
# How long will this pet wait?
Until Home asks people to sponsor one rescue pet until it is adopted. The site needs three things from data: which pets to show first, what to budget for each one, and how the odds change while a pet is still waiting. This notebook trains the model behind all three and tests it on rescuers it has never seen.

**What I found**
- Of the 20% of pets ranked first, about 52% really waited over 100 days. Ranking by species and age gets about 42%, and picking at random 28%.
- If one pet in five can have a sponsor, putting the pets with the most photos first reaches 14% of the ones that wait over 100 days. Picking at random reaches 20%, and this ranking 37%.
- A budget from the model matches the care those pets needed to within about 4%. The same budget for every pet would leave them about 30% short.
- My first ranking could be gamed by writing a worse listing. I fixed that, and it cost 2 to 3 points.
- One idea, spotting dishonest rescuers from their waiting times, raised too many false alarms, so I left it out.

The data is the PetFinder.my Adoption Prediction set. Each listing has one of five outcomes: adopted the same day, in 1 to 7 days, 8 to 30 days, 31 to 90 days, or still waiting after 100 days.
""")
py("""
import glob,json,warnings,zlib,numpy as np,pandas as pd,matplotlib.pyplot as plt,xgboost as xgb
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
warnings.filterwarnings('ignore')
PATH = glob.glob('/kaggle/input/**/petfinder-adoption-prediction/train/train.csv', recursive=True)
def show(d): print(d.to_string()); return d
PATH = PATH[0] if PATH else 'data/petfinder-adoption-prediction/train/train.csv'
""")
md("## Features\nI only use things a rescuer can put on a short form. Ages, photo counts, fees and text lengths go into ranges, because their effect is not a straight line. The site uses exactly the same ranges.")
py(features)
py("""
X, y, g = load(); n = len(y); long = y == 4
cats = {f: sorted(X[f].unique()) for f in FIELDS}
print(n, 'listings from', len(np.unique(g)), 'rescuers;', f'{long.mean():.1%} still waiting after 100 days')
fig, ax = plt.subplots(1, 2, figsize=(11, 3.6), sharey=True)
for a, f, names, t in ((ax[0], 'photos', ['none', '1', '2', '3-4', '5-7', '8+'], 'Photos in the listing'), (ax[1], 'age', None, 'Age of dogs in months')):
    s = pd.Series(long).groupby(X[f]).mean(); s = s[s.index.str.startswith('dog')] if f == 'age' else s
    a.bar(names or ['0-1', '2', '3', '4', '5-6', '7-9', '10-12', '13-24', '25-48', '49+'], s, color='#ff4a1c'); a.set_title(t); a.axhline(long.mean(), color='#15120f', lw=1)
ax[0].set_ylabel('Waited over 100 days'); plt.tight_layout(); plt.show()
""")
md("""
## Testing on rescuers the model has not seen
Some rescuers post hundreds of pets. If the same rescuer is in both the training and test parts, the score looks better than it should, so each rescuer is kept on one side only.

I compare the overall rates, a table by species and age, boosted trees, and a small logistic model used in two ways: with the listing as it is, and with the photo count, text length and fee set to their most common value. The second one looks only at the pet.
""")
py("""
raw = pd.read_csv(PATH); raw['words'] = raw.Description.fillna('').str.split().str.len()
raw = raw[['Type','Age','PhotoAmt','Fee','words','Gender','MaturitySize','FurLength','Vaccinated','Dewormed','Sterilized','Health','Breed1','Breed2','Quantity']].astype(float)
FACTS, LISTED = 'logistic, pet facts only (ranking)', 'logistic, as listed (odds)'
P = {k: np.zeros((n, 5)) for k in ['overall rates', 'species and age', 'boosted trees', LISTED, FACTS]}
U = X.copy()
for f in ('photos', 'words', 'fee'): U[f] = X[f].mode()[0]
for tr, va in folds(g):
    r = np.bincount(y[tr], minlength=5) / len(tr); P['overall rates'][va] = r
    t = pd.crosstab(X.age[tr], y[tr])
    P['species and age'][va] = (t + 20*r).div(t.sum(axis=1) + 20, axis=0).reindex(X.age[va]).to_numpy()
    m = fit(X.iloc[tr], y[tr], cats)
    P[LISTED][va] = m.predict_proba(design(X.iloc[va], cats)); P[FACTS][va] = m.predict_proba(design(U.iloc[va], cats))
    b = xgb.train(dict(objective='multi:softprob', num_class=5, max_depth=4, eta=.05, min_child_weight=20, subsample=.8, colsample_bytree=.6, reg_lambda=5), xgb.DMatrix(raw.iloc[tr], y[tr]), 160)
    P['boosted trees'][va] = b.predict(xgb.DMatrix(raw.iloc[va]))
Y = np.eye(5)[y]; everyone = np.arange(n)
rps = lambda p: ((p.cumsum(1) - Y.cumsum(1))[:, :4]**2).sum(1).mean()
def first(p, w): return w[np.argsort(-p[w, 4], kind='stable')[:len(w)//5]]
rows = [np.where(g == v)[0] for v in np.unique(g)]; rng = np.random.default_rng(0)
boot = [np.concatenate([rows[i] for i in rng.integers(0, len(rows), len(rows))]) for _ in range(500)]
ci = lambda f: np.quantile([f(w) for w in boot], [.025, .975])
base = P['species and age']; T = {}
for k, p in P.items():
    if k == 'overall rates': T[k] = [rps(p), .5, long.mean(), '']; continue
    lo, hi = ci(lambda w: long[first(p, w)].mean() - long[first(base, w)].mean())
    T[k] = [rps(p), roc_auc_score(long, p[:, 4]), long[first(p, everyone)].mean(), '' if p is base else f'{lo:+.1%} to {hi:+.1%}']
show(pd.DataFrame(T, index=['ranked probability score (lower is better)', 'AUC, over 100 days', 'really waited, first fifth', 'gain over species and age, 95%']).T)
""")
md("""
The interval comes from resampling whole rescuers 500 times. The trees get the raw numbers and the exact breed, so the gap between them and the logistic model is what I give up by using the simpler one. I keep the logistic model because it can say which answers moved an estimate, and it is small enough to run in the visitor's browser at no cost.

## Which pets does each list reach?
Any site has to put some pet at the top of the page. Suppose there are sponsors for one pet in five. I compare four simple orders with this ranking and count how many of the pets that waited over 100 days each one reaches. Pets with the same photo count or age are put in random order.
""")
py("""
pets_ = pd.read_csv(PATH); tie = np.random.default_rng(1).random(n); S_ = {'this ranking': P[FACTS][:, 4], 'species and age': base[:, 4], 'most photos first': pets_.PhotoAmt.to_numpy() + tie, 'youngest first': -pets_.Age.to_numpy() + tie}
pick = lambda s_, w: w[np.argsort(-s_[w], kind='stable')[:len(w)//5]]; T = {}
for k, s_ in S_.items():
    t = pick(s_, everyone); lo, hi = ci(lambda w: long[pick(s_, w)].sum() / long[w].sum()); T[k] = [long[t].sum() / long.sum(), f'{lo:.0%} to {hi:.0%}', long[t].mean()]
T['at random'] = [.2, '', long.mean()]; T = pd.DataFrame(T, index=['long-waiting pets reached', '95%', 'really waited, first fifth']).T.sort_values('long-waiting pets reached')
fig, ax = plt.subplots(figsize=(8, 3)); ax.barh(T.index, T.iloc[:, 0].astype(float), color=['#ff4a1c' if k == 'this ranking' else '#b9b2a6' for k in T.index]); ax.set_xlabel('Share of pets waiting over 100 days that get a sponsor'); plt.tight_layout(); plt.show(); show(T)
""")
md("""
Putting the pets with the most photos or the youngest pets first does worse than chance, because those pets are adopted sooner. This shows who each list would reach. It does not show that a sponsor changes how long a pet waits.

## Can a rescuer cheat the ranking?
In my first version the pets with the longest predicted wait came first, using the whole listing. Then a rescuer could move a pet up by removing photos. Here I strip every listing to one photo and fewer than 10 words and see how far it climbs.
""")
py("""
m = fit(X, y, cats); before = m.predict_proba(design(X, cats))[:, 4]; S = X.copy(); S['photos'] = '1'; S['words'] = '1'
after = m.predict_proba(design(S, cats))[:, 4]; place = lambda v: np.searchsorted(np.sort(before), v) / n
print(f'As listed: moves up {(place(after) - place(before)).mean():.1%} of the list on average. Pet facts only: 0, because those fields are not used.')
""")
md("""
The ranking on the site now uses pet facts only. The odds a visitor sees still use the full listing, because those are the more accurate ones. A rescuer can still give a wrong age or size, so a check of the pet's record is needed for real use.

## When it says 60%, is it 60%?
Points on the line are perfect.
""")
py("""
p = P[LISTED][:, 4]; d = pd.DataFrame({'p': p, 'real': long}).groupby(pd.qcut(p, 10, labels=False)).mean()
fig, ax = plt.subplots(figsize=(5, 5)); ax.plot([0, .7], [0, .7], color='#999', lw=1); ax.plot(d.p, d.real, 'o-', color='#d81e3a')
ax.set(xlabel='Predicted chance of waiting over 100 days', ylabel='Share that really did', title='Predicted and real, in ten equal groups'); plt.show(); show(d.round(3))
""")
md("""
## The odds while a pet is still waiting
A pet that is still listed after a month cannot have been adopted in the first week. So I drop the outcomes that have passed and scale the rest back to 100%. This needs no new model, but it does need a check, because the pets left behind could differ in ways the model misses.
""")
py("""
R = {}
for name, b in (('after 8 days', 2), ('after 31 days', 3)):
    w = y >= b; q = P[LISTED][w, 4] / P[LISTED][w, b:].sum(1); d = pd.DataFrame({'p': q, 'r': long[w]}).groupby(pd.qcut(q, 5, labels=False)).mean()
    R[name] = {'pets': w.sum(), 'really passed 100 days': long[w].mean(), 'odds, updated': q.mean(), 'odds, not updated': P[LISTED][w, 4].mean(), 'AUC': roc_auc_score(long[w], q), 'largest gap in five groups': (d.p - d.r).abs().max()}
show(pd.DataFrame(R).T.round(3))
""")
md("""
## Is the budget right?
The money covers care up to day 100 of a listing, because that is where the data stops. Each outcome counts as the middle of its range: 0, 4, 19, 60 or 100 days. I compare the days of care that the pets ranked first needed with three ways of budgeting for them.
""")
py("""
DAYS = np.array([0, 4, 19, 60, 100]); real = DAYS[y]; front = first(P[FACTS], everyone); back = np.argsort(-P[FACTS][:, 4], kind='stable')[-(n//5):]
B = {'same for every pet': P['overall rates'], 'species and age': base, 'this model': P[LISTED]}; T = {'what really happened': [real[front].mean(), '', real[back].mean(), '']}
for k, q in B.items():
    e = q @ DAYS; lo, hi = ci(lambda w: (lambda t: e[t].sum() / real[t].sum() - 1)(first(P[FACTS], w)))
    T[k] = [e[front].mean(), f'{lo:+.0%} to {hi:+.0%}', e[back].mean(), round(np.abs(e - real).mean(), 1)]
show(pd.DataFrame(T, index=['days, ranked first', 'over or under budget, 95%', 'days, ranked last', 'error for one pet, days']).T)
""")
md("""
The model is right for a group of pets and poor for a single one, where it misses by about a month. So the site charges sponsors for the days that really happen, and uses the estimate only to set goals and plan.

## An idea that failed
A dishonest rescuer could keep a pet listed after it was adopted. I hoped to spot that by comparing how many of a rescuer's pets waited over 100 days with how many the model expected. I decided to use it only if fewer than 5% of rescuers were flagged in this data, where I know of no cheating.
""")
py("""
q = P[LISTED][:, 4]; z = pd.DataFrame(dict(g=g, l=long, p=q, v=q*(1-q))).groupby('g').agg(n=('l', 'size'), l=('l', 'sum'), p=('p', 'sum'), v=('v', 'sum')); z = z[z.n >= 10]; s = (z.l - z.p) / np.sqrt(z.v)
print(len(z), 'rescuers with 10 or more listings;', f'{(s > 3).mean():.1%} flagged at three standard deviations; spread of the scores {s.std():.2f} (1 would be chance)')
""")
md("""
Rescuers differ too much for this to be fair, so it is not in the site. The site asks for a dated photo each month instead, and charges nothing without one.

## Where it goes wrong
""")
py("""
G = {'cats': X.species == 'cat', 'dogs': X.species == 'dog', 'needs medical care': X.health == 'needs care', 'no photos': X.photos == '0', 'older than 4 years': X.age.str[3:] == '9'}
show(pd.DataFrame({k: {'listings': m_.sum(), 'AUC': roc_auc_score(long[m_], p[m_]), 'predicted': p[m_].mean(), 'real': long[m_].mean(), 'share of the first fifth': m_[front].mean(), 'share of all pets': m_.mean()} for k, m_ in ((k, v.to_numpy()) for k, v in G.items())}).T.round(3))
""")
md("""
- It is weakest on listings without photos.
- The listings are several years old and all from Malaysia. The model should be fitted again on recent ones before real use.
- These are patterns, not causes. Listings with more photos are adopted faster, but the rescuers who take more photos may differ in other ways too.

## What it could raise
The model also says how long a sponsor stays with one pet. If about 52% of the pets ranked first are still waiting after 100 days, then at a steady pace about 18% of them go home each month. When that happens a sponsor stops or moves to the next pet. The other inputs are guesses, except two: 71% of monthly donors are still active after a year (M+R Benchmarks 2026), and a payment costs 3.7% plus RM 1 (Stripe Malaysia's listed price).
""")
py("""
home = 1 - long[front].mean() ** .3; quits = 1 - .71 ** (1/12); F = {}
for k, (rate, gift, move) in dict(careful=(1, 20, .25), middle=(3, 30, .5), hopeful=(8, 30, .75)).items():
    net = gift - gift*.037 - 1; stay = (1 - quits) * (1 - home*(1 - move)); active = np.cumsum(stay ** np.arange(12)) * rate
    F[k] = {'new sponsors per 1,000 visitors': rate, 'RM a month': gift, 'move to a new pet': move, 'reaches rescuers in month 1': net*rate, 'in month 12': net*active[-1], 'in the first year': net*active.sum()}
show(pd.DataFrame(F).round(2))
""")
md("## The file the site uses\nThe site loads these weights and does the same sum in the browser. A test in the project checks that both give the same odds for 60 invented pets.")
py("""
W = {}; i = 0
for f in FIELDS: W[f] = {c: np.round(m.coef_[:, i+j], 6).tolist() for j, c in enumerate(cats[f])}; i += len(cats[f])
typical = {k: X[k].mode()[0] for k in FIELDS}; typical['age'] = {s_: X.age[X.species == s_].mode()[0] for s_ in ('cat', 'dog')}
json.dump(dict(fields=FIELDS, edges=dict(age=AGE, photos=PHOTOS, fee=FEE, words=WORDS), intercept=np.round(m.intercept_, 6).tolist(), weights=W, typical=typical), open('model.json', 'w'), indent=1)
print('model.json written,', sum(len(v) for v in W.values()) * 5 + 5, 'numbers')
""")
for i,c in enumerate(C): c['id']=f'c{i}'
json.dump(dict(cells=C,metadata=dict(kernelspec=dict(display_name='Python 3',language='python',name='python3'),language_info=dict(name='python')),nbformat=4,nbformat_minor=5),open('model/until-home.ipynb','w',encoding='utf8'),indent=1)
