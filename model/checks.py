"""Checks behind the ranking and the money rules, on held-out rescuers. Writes model/checks.json and web/checks.json (totals only)."""
import json,numpy as np,pandas as pd
from sklearn.metrics import roc_auc_score
from train import load,fit,design,folds,FIELDS
EFFORT=['photos','words','fee']            # what a rescuer can change by typing
DAYS=np.array([0,4,19,60,100])             # care days inside the first 100, middle of each band
def oof(X,y,g,drop=()):
    "held-out odds: as listed, and with the listing fields set to their most common value"
    X=X.copy()
    for f in drop: X[f]='x'
    cats={f:sorted(X[f].unique()) for f in FIELDS}; P=np.zeros((len(y),5)); Q=P.copy(); F=P.copy(); B=P.copy()
    U=X.copy()
    for f in EFFORT: U[f]=X[f].mode()[0]
    for tr,va in folds(g):
        m=fit(X.iloc[tr],y[tr],cats); P[va]=m.predict_proba(design(X.iloc[va],cats)); Q[va]=m.predict_proba(design(U.iloc[va],cats))
        r=np.bincount(y[tr],minlength=5)/len(tr); F[va]=r; t=pd.crosstab(X.age[tr],y[tr]); B[va]=(t+20*r).div(t.sum(axis=1)+20,axis=0).reindex(X.age[va]).to_numpy()
    return P,Q,F,B
def main():
    X,y,g=load(); long=y==4; n=len(y); P,Q,F,B=oof(X,y,g); D=oof(X,y,g,EFFORT)[0]
    top=lambda s,w:w[np.argsort(-s[w],kind='stable')[:len(w)//5]]; A=np.arange(n); out={}
    rows=[np.where(g==v)[0] for v in np.unique(g)]; rng=np.random.default_rng(0)
    boot=[np.concatenate([rows[i] for i in rng.integers(0,len(rows),len(rows))]) for _ in range(500)]
    ci=lambda f:[round(float(v),4) for v in np.quantile([f(w) for w in boot],[.025,.975])]
    R={'as listed':P[:,4],'pet facts, same model':Q[:,4],'pet facts, refit':D[:,4],'species and age':B[:,4]}
    out['ranking']={k:dict(auc=round(roc_auc_score(long,s),4),topFifth=round(long[top(s,A)].mean(),4),ci=ci(lambda w,s=s:long[top(s,w)].mean()),
        gain=ci(lambda w,s=s:long[top(s,w)].mean()-long[top(B[:,4],w)].mean())) for k,s in R.items()}
    # which pets a list would put first, and how many days of care a sponsor of each would really have covered
    raw=pd.read_csv('data/petfinder-adoption-prediction/train/train.csv'); real=DAYS[y]; tie=np.random.default_rng(1).random(n)
    L={'this ranking':Q[:,4],'species and age':B[:,4],'most photos first':raw.PhotoAmt.to_numpy()+tie,'youngest first':-raw.Age.to_numpy()+tie}
    out['lists']={k:dict(waitedLong=round(long[top(s,A)].mean(),4),reached=round(long[top(s,A)].sum()/long.sum(),4),careDays=round(real[top(s,A)].mean(),1),
        ciCareDays=ci(lambda w,s=s:real[top(s,w)].mean())) for k,s in L.items()}
    out['lists']['at random']=dict(waitedLong=round(long.mean(),4),reached=.2,careDays=round(real.mean(),1),ciCareDays=ci(lambda w:real[w].mean()))
    # gaming: every listing one at a time stripped to no photos and one word, or just one photo and short text
    cats={f:sorted(X[f].unique()) for f in FIELDS}; m=fit(X,y,cats); full=m.predict_proba(design(X,cats))[:,4]
    out['gaming']={}
    for k,ch in {'one photo, under 10 words':dict(photos='1',words='1')}.items():
        G=X.copy()
        for f,v in ch.items(): G[f]=v
        s=m.predict_proba(design(G,cats))[:,4]; q=lambda v:np.searchsorted(np.sort(full),v)/n
        out['gaming'][k]=dict(oddsUp=round((s-full).mean(),4),placesUp=round((q(s)-q(full)).mean(),4))
    out['waited']={}
    for name,b in {'8 days':2,'31 days':3}.items():
        w=y>=b; q=P[w,4]/P[w,b:].sum(1); q0=P[w,4]; l=long[w]; d=pd.DataFrame(dict(p=q,r=l)).groupby(pd.qcut(q,5,labels=False)).mean()
        out['waited'][name]=dict(pets=int(w.sum()),auc=round(roc_auc_score(l,q),4),real=round(l.mean(),4),updated=round(q.mean(),4),notUpdated=round(q0.mean(),4),predicted=d.p.round(3).tolist(),actual=d.r.round(3).tolist())
    e={k:p@DAYS for k,p in dict(model=P,flat=F,speciesAge=B).items()}; real=DAYS[y]; out['budget']={}
    order=np.argsort(-Q[:,4],kind='stable')
    for name,w in {'top fifth':order[:n//5],'bottom fifth':order[-(n//5):],'all':A}.items():
        out['budget'][name]=dict(realDays=round(real[w].mean(),1),**{k:round(v[w].mean(),1) for k,v in e.items()})
    out['budget']['ci top fifth']={k:ci(lambda w,v=v:(lambda t:v[t].sum()/real[t].sum()-1)(top(Q[:,4],w))) for k,v in e.items()}
    out['budget']['error per pet, days']={k:round(np.abs(v-real).mean(),1) for k,v in e.items()}
    z=pd.DataFrame(dict(g=g,l=long,p=P[:,4],v=P[:,4]*(1-P[:,4]))).groupby('g').agg(n=('l','size'),l=('l','sum'),p=('p','sum'),v=('v','sum')); z=z[z.n>=10]; s=(z.l-z.p)/np.sqrt(z.v)
    out['rescuers']=dict(count=len(z),over2=round((s>2).mean(),4),over3=round((s>3).mean(),4),sd=round(s.std(),2))
    [json.dump(out,open(p,'w'),indent=1) for p in ('model/checks.json','web/checks.json')]; print(json.dumps(out))
if __name__=='__main__': main()
