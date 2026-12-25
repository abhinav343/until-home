"""Train the waiting-time model and export it for the browser.
Writes web/model.json (weights), model/results.json (cross-validated results) and model/parity.json (invented profiles)."""
import json,warnings,zlib,numpy as np,pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
warnings.filterwarnings('ignore')
AGE=[2,3,4,5,7,10,13,25,49]; PHOTOS=[1,2,3,5,8]; FEE=[1,51,151]; WORDS=[1,10,30,80,160]
FIELDS=['species','age','photos','fee','words','gender','size','fur','vaccinated','dewormed','neutered','health','breed']
YN={1:'yes',2:'no',3:'unsure'}
def level(edges,v): return int(np.searchsorted(edges,v,side='right'))
def encode(p):
    "profile -> one category per field; web/model.js must do exactly the same"
    return {**{k:str(p[k]) for k in ('species','gender','size','fur','vaccinated','dewormed','neutered','health','breed')},
            'age':f"{p['species']}{level(AGE,p['age'])}",'photos':str(level(PHOTOS,p['photos'])),'fee':str(level(FEE,p['fee'])),'words':str(level(WORDS,p['words']))}
def load():
    d=pd.read_csv('data/petfinder-adoption-prediction/train/train.csv')
    r=[encode(dict(species='cat' if t==2 else 'dog',age=a,photos=ph,fee=f,words=len(str(s).split()) if isinstance(s,str) else 0,
        gender={1:'male',2:'female',3:'mixed'}[g],size={1:'small',2:'medium',3:'large',4:'large'}[m],fur={1:'short',2:'medium',3:'long'}[l],
        vaccinated=YN[v],dewormed=YN[w],neutered=YN[n],health='healthy' if h==1 else 'needs care',
        breed='mixed' if 307 in (b1,b2) else 'domestic' if b1 in (264,265,266) else 'named'))
       for t,a,ph,f,s,g,m,l,v,w,n,h,b1,b2 in d[['Type','Age','PhotoAmt','Fee','Description','Gender','MaturitySize','FurLength','Vaccinated','Dewormed','Sterilized','Health','Breed1','Breed2']].itertuples(index=False)]
    return pd.DataFrame(r)[FIELDS],d.AdoptionSpeed.to_numpy(),d.RescuerID.to_numpy()
def design(X,cats): return np.concatenate([(X[f].to_numpy()[:,None]==np.array(cats[f],dtype=object)).astype(float) for f in FIELDS],1)
def fit(X,y,cats): return LogisticRegression(C=.3,max_iter=1000,tol=1e-8).fit(design(X,cats),y)
def folds(g):
    "five parts, each rescuer in one part, chosen by a checksum so any library version gives the same split"
    k=np.array([zlib.crc32(str(v).encode())%5 for v in g]); return [(np.where(k!=i)[0],np.where(k==i)[0]) for i in range(5)]
def main():
    X,y,g=load(); cats={f:sorted(X[f].unique()) for f in FIELDS}; n=len(y); long=y==4
    P=np.zeros((n,5)); B=np.zeros((n,5)); R=np.zeros((n,5))
    for tr,va in folds(g):
        P[va]=fit(X.iloc[tr],y[tr],cats).predict_proba(design(X.iloc[va],cats)); r=np.bincount(y[tr],minlength=5)/len(tr); R[va]=r
        t=pd.crosstab(X.age[tr],y[tr]); B[va]=(t+20*r).div(t.sum(axis=1)+20,axis=0).reindex(X.age[va]).to_numpy()
    Y=np.eye(5)[y]; rps=lambda p:((p.cumsum(1)-Y.cumsum(1))[:,:4]**2).sum(1)
    def stats(p,w): 
        k=np.argsort(-p[w,4],kind='stable')[:len(w)//5]; return [rps(p)[w].mean(),roc_auc_score(long[w],p[w,4]),long[w][k].mean()]
    rows={v:np.where(g==v)[0] for v in np.unique(g)}; ids=list(rows); rng=np.random.default_rng(0)
    boot=[[*stats(P,w),stats(P,w)[2]-stats(B,w)[2]] for w in (np.concatenate([rows[ids[i]] for i in rng.integers(0,len(ids),len(ids))]) for _ in range(200))]
    ci=np.quantile(boot,[.025,.975],axis=0).round(4).T.tolist(); w=np.arange(n); s=stats(P,w)
    dec=pd.DataFrame({'p':P[:,4],'r':long}).groupby(pd.qcut(P[:,4],10,labels=False)).mean().round(4)
    groups={k:dict(pets=int(m.sum()),auc=round(roc_auc_score(long[m],P[m,4]),3),predicted=round(P[m,4].mean(),3),actual=round(long[m].mean(),3)) for k,m in
      {'cats':X.species=='cat','dogs':X.species=='dog','needs care':X.health=='needs care','no photos':X.photos=='0','older than 4 years':X.age.str[3:]=='9'}.items() for m in [m.to_numpy()]}
    res=dict(pets=n,rescuers=len(ids),bandRates=(np.bincount(y)/n).round(4).tolist(),
      model=dict(rps=round(s[0],4),aucLong=round(s[1],4),longInTopFifth=round(s[2],4),brierLong=round(((P[:,4]-long)**2).mean(),4)),
      ci95=dict(rps=ci[0],aucLong=ci[1],longInTopFifth=ci[2],topFifthGainOverAge=ci[3]),
      baselineAge=dict(zip(['rps','aucLong','longInTopFifth'],np.round(stats(B,w),4).tolist())),baselineRates=dict(rps=round(rps(R).mean(),4),longInTopFifth=round(long.mean(),4)),
      calibration=dict(predicted=dec.p.tolist(),actual=dec.r.tolist()),groups=groups)
    m=fit(X,y,cats); W={}; i=0
    for f in FIELDS: W[f]={c:np.round(m.coef_[:,i+j],6).tolist() for j,c in enumerate(cats[f])}; i+=len(cats[f])
    typical={k:X[k].mode()[0] for k in FIELDS}; typical['age']={s:X.age[X.species==s].mode()[0] for s in ('cat','dog')}
    model=dict(fields=FIELDS,edges=dict(age=AGE,photos=PHOTOS,fee=FEE,words=WORDS),intercept=np.round(m.intercept_,6).tolist(),weights=W,typical=typical)
    rng=np.random.default_rng(5); ch=lambda *a:a[rng.integers(len(a))]; par=[]
    for _ in range(60):
        p=dict(species=ch('cat','dog'),age=int(rng.integers(0,121)),photos=int(rng.integers(0,13)),fee=int(ch(0,0,1,50,51,150,151,400)),words=int(ch(0,1,9,10,29,30,79,80,160,300)),gender=ch('male','female','mixed'),size=ch('small','medium','large'),fur=ch('short','medium','long'),vaccinated=ch('yes','no','unsure'),dewormed=ch('yes','no','unsure'),neutered=ch('yes','no','unsure'),health=ch('healthy','needs care'),breed=ch('mixed','domestic','named'))
        waited,start=[(0,0),(8,2),(31,3)][int(rng.integers(0,3))]; e=encode(p)
        def odds(e):
            z=np.array(model['intercept'])
            for f in FIELDS: z=z+np.array(W[f].get(e[f],[0]*5))
            q=np.exp(z-z.max()); q[:start]=0; return (q/q.sum()).tolist()
        par.append(dict(profile={**p,'waited':waited},bands=odds(e),rank=odds({**e,**{f:typical[f] for f in ('photos','words','fee')}})[4]))
    for path,o in (('web/model.json',model),('web/results.json',res),('model/results.json',res),('model/parity.json',par)): json.dump(o,open(path,'w'),indent=1)
    print(json.dumps(res,indent=1))
if __name__=='__main__': main()
