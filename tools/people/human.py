import json,gzip,numpy as np,sys
import os; R=os.environ['MPFB']+'/src/mpfb/data/' # a copy of github.com/makehumancommunity/mpfb2
def load():
    V=[];F=[];G=[];g='';UV=[];FT=[];groups={}
    for l in open(R+'3dobjs/base.obj'):
        p=l.split()
        if not p: continue
        if p[0]=='v': V.append([float(a) for a in p[1:4]])
        elif p[0]=='g': g=p[1]
        elif p[0]=='f':
            f=[int(a.split('/')[0])-1 for a in p[1:]]
            groups.setdefault(g,set()).update(f)
            if g=='body': F.append(f)
    return np.array(V),F,groups
def target(V,name,w):
    for l in gzip.open(R+'targets/'+name+'.target.gz','rt'):
        p=l.split()
        if len(p)==4 and p[0][0]!='#': V[int(p[0])]+=w*np.array([float(a) for a in p[1:]])
def human(muscle=.55,height=0,tg=()):
    V,F,G=load()
    for e in ('african','asian','caucasian'): target(V,f'macrodetails/{e}-male-young',1/3)
    target(V,'macrodetails/universal-male-young-averagemuscle-averageweight',1-muscle)
    target(V,'macrodetails/universal-male-young-maxmuscle-averageweight',muscle)
    for n,w in tg: target(V,n,w)
    J={k[6:]:V[sorted(v)].mean(0) for k,v in G.items() if k.startswith('joint-')}
    W=json.load(open(R+'rigs/standard/weights.game_engine.json'))['weights']
    return V,F,J,W
if __name__=='__main__':
    import os
    print(os.listdir(R+'targets/macrodetails/height')[:80]); print(os.listdir(R+'targets/macrodetails/proportions')[:80])
    V,F,J,W=human()
    b=sorted({i for f in F for i in f}); print(len(b),len(F),V[b].min(0),V[b].max(0))
    for k in ('pelvis','spine-1','spine-2','spine-3','spine-4','neck','head','head-2','l-clavicle','l-shoulder','l-elbow','l-hand','l-finger-3-1','l-finger-3-4','l-upper-leg','l-knee','l-ankle','l-foot-1','l-foot-2','ground'): print(k,J[k].round(3))
