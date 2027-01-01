import numpy as np,pickle,sys,time,numba as nb
from cloth import sub,nb as adj,normals
V,F,J,w=pickle.load(open('body.pkl','rb'))
@nb.njit(fastmath=True)
def solve(X,P,a,b,L,ka,mass,S,N,lo,hi,steps,iters,drop,damp):
    n=len(X); m=len(a)
    for s in range(steps):
        for i in range(n):
            for k in range(3):
                v=(X[i,k]-P[i,k])*damp; P[i,k]=X[i,k]
                if mass[i]>0: X[i,k]+=v+(drop if k==1 else 0.)
        for it in range(iters):
            r=(it+s)%2
            for q in range(m):
                e=q if r else m-1-q
                i=a[e];j=b[e]; d0=X[j,0]-X[i,0];d1=X[j,1]-X[i,1];d2=X[j,2]-X[i,2]; l=(d0*d0+d1*d1+d2*d2)**.5+1e-12
                k_=ka[e]
                if k_<0: # bending: only pushes apart
                    if l>=L[e]: continue
                    k_=-k_
                wi=mass[i];wj=mass[j]; t=wi+wj
                if t==0: continue
                c=k_*(l-L[e])/l/t
                X[i,0]+=c*wi*d0;X[i,1]+=c*wi*d1;X[i,2]+=c*wi*d2;X[j,0]-=c*wj*d0;X[j,1]-=c*wj*d1;X[j,2]-=c*wj*d2
            for i in range(n):
                h=(X[i,0]-S[i,0])*N[i,0]+(X[i,1]-S[i,1])*N[i,1]+(X[i,2]-S[i,2])*N[i,2]
                c=lo[i]-h if h<lo[i] else (hi[i]-h if h>hi[i] else 0.)
                if c!=0.:
                    for k in range(3): X[i,k]+=c*N[i,k]; P[i,k]+=(X[i,k]-P[i,k])*.3
def build(grow=.16,bend=.25,seed=1,name='c2',steps=160,ret=False):
    P,Q=sub(V,F,2); P=P.copy()
    wr=np.abs(P[:,0])*.5-P[:,1]*.866; wl=J['l-hand'][0]*.5-J['l-hand'][1]*.866
    arm=(np.abs(P[:,0])>.26)&(P[:,1]<1.5)
    keep=(P[:,1]<1.585+.25*np.clip(-P[:,2],0,.1))&(P[:,1]>.13)&~(arm&(wr>wl-.005))
    FQ=[f for f in Q if all(keep[i] for i in f)]; used=np.zeros(len(P),bool); used[np.array(FQ).ravel()]=1
    mp=np.cumsum(used)-1; C=P[used]; FC=mp[np.array(FQ)]; n=len(C)
    from cloth import nb as A_; A=A_(FC,n)
    E=np.sort(np.concatenate([FC[:,[i,(i+1)%4]] for i in range(4)]),1); E,cnt=np.unique(E,axis=0,return_counts=True); edge=np.zeros(n,bool); edge[E[cnt==1].ravel()]=1
    S=C.copy()
    for _ in range(60): S2=A@S; S2[edge]=S[edge]; S=.5*S+.5*S2
    gr=(np.abs(C[:,0])<.09)&(np.abs(C[:,1]-.93)<.09)&(C[:,2]>-.02)
    for _ in range(300): S[gr]=(A@S)[gr]
    NS=normals(S,FC); S=S+NS*.009+np.maximum(0,((C-S)*NS).sum(1))[:,None]*NS
    for _ in range(6): S2=A@S; S2[edge]=S[edge]; S=S2
    NS=normals(S,FC)
    near=lambda p,r:np.exp(-((C-p)**2).sum(1)/r**2)
    along=lambda s,a,b,t:J[s+a]*(1-t)+J[s+b]*t
    L=0.16+sum(near(along(s,a,b,t),r)*k for s in('l-','r-') for a,b,t,r,k in(('elbow','hand',0,.10,1.),('elbow','hand',.55,.08,.45),('shoulder','elbow',.45,.09,.4),('knee','ankle',0,.12,.95),('knee','ankle',.35,.12,.5),('knee','ankle',.72,.1,1.),('upper-leg','knee',.12,.12,.9),('upper-leg','knee',.55,.12,.25),('shoulder','elbow',0,.09,.9)))
    L+=.8*np.exp(-((C[:,1]-1.17)/.055)**2)*(np.abs(C[:,0])<.25); L=np.clip(L,0,1); L*=1-.5*np.exp(-((C[:,1]-.9)/.09)**2)*(np.abs(C[:,0])<.07)
    belt=(np.abs(C[:,1]-1.085)<.018)&(np.abs(C[:,0])<.25); pin=edge|belt
    mass=np.where(pin,0.,1.)
    # limb direction at each point
    ax=np.tile([0,1.,0],(n,1)); armw=np.clip((np.abs(C[:,0])-.19)/.05,0,1)*(C[:,1]<1.6); ax=ax*(1-armw[:,None])+np.c_[-np.sign(C[:,0])*.5,np.full(n,.866),np.zeros(n)]*armw[:,None]; ax/=np.linalg.norm(ax,axis=1)[:,None]
    # triangulated quads for shear
    D=np.concatenate([FC[:,[0,2]],FC[:,[1,3]]]); al=np.concatenate([E,D]); d=S[al[:,1]]-S[al[:,0]]; l=np.linalg.norm(d,axis=1); co=np.abs((d*ax[al[:,0]]).sum(1))/l.clip(1e-9)
    Lm=(L[al[:,0]]+L[al[:,1]])/2; rest=l*(1+grow*Lm*(.22+.78*co**2)); k=np.r_[np.full(len(E),.9),np.full(len(D),.25)]
    # bending: neighbours two and four steps away along the weave
    nbr=[[] for _ in range(n)]
    opp={}
    for f in FC:
        for i in range(4): opp.setdefault((f[i],f[(i+1)%4]),[]).append((f[(i+3)%4],f[(i+2)%4]))
    nxt={}
    from collections import defaultdict
    vn=defaultdict(set); vf=defaultdict(set)
    for fi,f in enumerate(FC):
        for i in range(4): vn[f[i]].update((f[i-1],f[(i+1)%4])); vf[f[i]].add(fi)
    fs=[set(f) for f in FC]
    def straight(u,v):
        if len(vn[v])!=4: return -1
        sh=vf[v]; bad=set().union(*[fs[q] for q in sh if u in fs[q]]); c=[x for x in vn[v] if x not in bad]; return c[0] if len(c)==1 else -1
    ba=[]
    for (u,v) in E:
        for a_,b_ in((u,v),(v,u)):
            x=straight(a_,b_)
            if x>=0:
                if a_<x: ba.append((a_,x,2))
                y=straight(b_,x)
                if y>=0:
                    z=straight(x,y)
                    if z>=0 and a_<z: ba.append((a_,z,4))
    ba=np.array(ba); dl=np.linalg.norm(S[ba[:,1]]-S[ba[:,0]],axis=1); lo_=(L[ba[:,0]]+L[ba[:,1]])/2
    a=np.r_[al[:,0],ba[:,0]].astype(np.int64); b=np.r_[al[:,1],ba[:,1]].astype(np.int64)
    R=np.r_[rest,dl*(1+grow*.5*lo_)*np.where(ba[:,2]==2,.99,.93)]; ka=np.r_[k,-np.where(ba[:,2]==2,bend,bend*.5)]
    rng=np.random.default_rng(seed); ns=rng.normal(size=n); ns2=rng.normal(size=n)
    for _ in range(10): ns=A@ns
    for _ in range(50): ns2=A@ns2
    ns=ns/ns.std()+ns2/ns2.std(); ns[pin]=0
    from cover import flat; fl=flat(C); hi=(.004+.0155*L)*(1-fl)+.001*fl; lo=np.full(n,-.007); hi=A@(A@hi)
    X=S+NS*(ns*.0016)[:,None]; t=time.time(); solve(X,X.copy(),a,b,R,ka,mass,S,NS,lo,hi,steps,8,-2.5e-5,.96); print('solved',round(time.time()-t,1),'moved',np.linalg.norm(X-S,axis=1).max())
    pickle.dump((X,FC,S,L,C),open(name+'.pkl','wb'))
    return X,FC,S
if __name__=='__main__':
    X,Q,S=build(float(sys.argv[1]),float(sys.argv[2]),name=sys.argv[3])
    from view import show
    show([(V,F,(.1,.1,.1),.6,0,1),(X,Q,(.6,.6,.6),.8,0,1)],sys.argv[3]+".png",views=((0,0),(35,0),(180,0),(20,0,.12,.55,0,.8)))
