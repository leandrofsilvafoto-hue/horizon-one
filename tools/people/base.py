import pickle,numpy as np,sys
from bake import *
from cloth import sub,normals
from suitpaint import fabric
from cover import J,shin
from kit import *
def clothpart():
    X,Q,S,L,C=pickle.load(open('cloth.pkl','rb')); A,F=sub(X,Q,1); A=A.copy(); B,_=sub(S,Q,1); B=B.copy(); F=np.array(F)
    F3=np.concatenate([F[:,[0,1,2]],F[:,[0,2,3]]]); N=normals(A,F)
    return dict(name='cloth',V=A,F=F3,N=N,S=B,paint=np.zeros((len(A),3),np.float32),fine=fabric,mat='fabric',bone='cloth',twin=False,keep=2.0)
def boot(P):
    W=np.zeros((len(P),20)); t=np.clip((P[:,1]-.085)/(.17-.085),0,1); t=t*t*(3-2*t); W[:,B15.index('kneeL')]=t; W[:,B15.index('footL')]=1-t; return W
def knee(P):
    from cover import thigh
    v=(P-thigh.a)@thigh.d-thigh.L; t=np.clip((v+.095)/.17,0,1); t=.12+.8*t*t*(3-2*t); W=np.zeros((len(P),20)); W[:,B15.index('kneeL')]=t; W[:,B15.index('legL')]=1-t; return W
def glove(P):
    V,w=body[0],body[3]; d,i=cKDTree(V).query(P,k=5); k=1/(d+.003)**2; k/=k.sum(1,keepdims=True); W=(w[i]*k[...,None]).sum(1); h=[B15.index(b) for b in('handL','gripL','tipL')]; o=np.zeros_like(W); o[:,h]=W[:,h]; o[:,h[0]]+=1-o.sum(1); return o
BONES={'glove':glove,'boot':boot,'bootbuckle':'kneeL','kneebase':'cloth','kneeplate':lambda P:knee(P),'strap':'cloth'}
KEEP={'shell':1.5,'visor':.8,'hose':1.1,'pod':2.2,'unit':1.3,'neckring':.9,'bottle':2.4,'sole':.8,'collar':.5,'seal':.5,'clamps':1.2,'unitscreen':.2,'wristscreen':.2,'headlamp':.5,'glove':1.9,'boot':1.2,'cuff':1.5,'bucklemain':1.6}
DENSE={'shell':1.35,'visor':.5,'unit':1.5,'pod':1.3,'sole':.6,'collar':.6,'seal':.7,'strap':.9,'glove':1.15,'unitscreen':.5,'wristscreen':.5,'bottle':.8,'cloth':1.0}
def over(name):
    def unit(P,c):
        return c,np.zeros(len(P))
    def pack(P,c):
        from suitpaint import stamp
        t=stamp(-P[:,0],P[:,1],'HELIX',0,1.455,.135)*(P[:,2]<-.2); return c*(1-t[:,None])+np.array(GRAPH)*t[:,None],np.zeros(len(P))
    def screen(P,c):
        # a dark glass with a trace, bars and a frame
        bar=name=='wristscreen'; o=P.mean(0); ax=np.array([1,0,0]) if not bar else shin.d*0+np.linalg.svd(P-o,full_matrices=False)[2][1]; up=np.array([0,1,0]) if not bar else np.linalg.svd(P-o,full_matrices=False)[2][0]
        up=up*np.sign(up[1]); ax=ax if bar else ax; u=(P-o)@ax; v=(P-o)@up; u/=np.abs(u).max();v/=np.abs(v).max(); k=np.zeros(len(P))
        k=np.maximum(k,(np.abs(v-.25-.35*np.sin(u*9)*np.exp(-u*u*3))<.07)&(np.abs(u)<.85)); k=np.maximum(k,(v<-.45)&(v>-.85)&(np.mod(u*6,1)<.55)&(np.abs(u)<.85)&(v<-.85+.4*(np.sin(np.floor(u*6)*2.1)*.5+.6))); k=np.maximum(k,.5*((np.abs(np.abs(v)-.93)<.04)|(np.abs(np.abs(u)-.95)<.03)))
        return np.array([.03,.07,.10])+k[:,None]*np.array([.42,.78,.9]),np.zeros(len(P))
    return {'pack':pack,'unitscreen':screen,'wristscreen':screen}.get(name)
def load():
    ps=[clothpart()]
    for f in ['helmet','chest','pack','arms','legs']:
        for p in pickle.load(open(f'parts_{f}.pkl','rb')):
            p['bone']=BONES.get(p['name'],p['bone']); p['keep']=KEEP.get(p['name'],p['keep']); p['dense']=DENSE.get(p['name'],1.); 
            p['slot']={'shell':1,'pod':1,'headlamp':1,'visor':1,'kneebase':4,'kneeplate':4,'unit':2,'unitscreen':2,'buckle':2,'buckle2':2,'hose':2,'wrist':3,'wristscreen':3}.get(p['name'],0)
            p['whole']=p['name'] in('bottle','pod','headlamp','clamps','cuff')
            if p['name']=='pocket': p['twin']=False
            if over(p['name']): p['over']=over(p['name'])
            ps.append(p)
    return ps
if __name__=='__main__':
    ps=load(); m=scene(ps); unhide(ps,m); ready(ps); bake('suit',ps,int(sys.argv[1]),int(sys.argv[2]),int(sys.argv[3]),m,step=1.5,q=76)
