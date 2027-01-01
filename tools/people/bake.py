# From the fine shapes to a light mesh with its pictures: normals and soft shade, and colour.
import numpy as np,pickle,sys,time,trimesh,xatlas,fast_simplification as fs,numba as nb
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter,distance_transform_edt,zoom
from PIL import Image
from kit import MAT
from pose import B15
SW=lambda b:b[:-1]+("R" if b[-1]=="L" else "L") if b[-1] in "LR" else b
MATS=list(MAT)
body=pickle.load(open('body.pkl','rb'))
def clothweights(P,_c={}):
    if not _c:
        from cloth import nb as adj
        X,Q,S,L,C=pickle.load(open('cloth.pkl','rb')); V,w=body[0],body[3]; d,i=cKDTree(V).query(C,k=6); k=1/(d+.004)**2; k/=k.sum(1,keepdims=True); W=(w[i]*k[...,None]).sum(1); A=adj(Q,len(C))
        for _ in range(35): W=.5*W+.5*(A@W)
        _c['t']=cKDTree(X);_c['W']=W
    d,i=_c['t'].query(P,k=4); k=1/(d+.004)**2; k/=k.sum(1,keepdims=True); return (_c['W'][i]*k[...,None]).sum(1)
def weights(bone,P):
    W=np.zeros((len(P),20))
    if bone=='cloth': return clothweights(P)
    if callable(bone): return bone(P)
    if isinstance(bone,dict):
        for b,x in bone.items(): W[:,B15.index(b)]=x
        return W
    W[:,B15.index(bone)]=1; return W
def split(V,F,ang=48):
    """Corners with their own normals where the surface turns sharply."""
    a,b,c=V[F[:,0]],V[F[:,1]],V[F[:,2]]; n=np.cross(b-a,c-a); ar=np.linalg.norm(n,axis=1); un=n/ar.clip(1e-14)[:,None]
    inc=[[] for _ in range(len(V))]
    for f,t in enumerate(F):
        for v in t: inc[v].append(f)
    out={};P=[];N=[];G=np.empty_like(F); co=np.cos(np.radians(ang))
    for v,fl in enumerate(inc):
        if not fl: continue
        fl=np.array(fl); U=un[fl]; D=U@U.T>co
        # groups that hang together
        lab=-np.ones(len(fl),int); k=0
        for i in range(len(fl)):
            if lab[i]<0:
                st=[i];lab[i]=k
                while st:
                    q=st.pop()
                    for j in np.nonzero(D[q]&(lab<0))[0]: lab[j]=k; st.append(j)
                k+=1
        for g in range(k):
            m=lab==g; s=(n[fl[m]]/np.sqrt(ar[fl[m]]).clip(1e-9)[:,None]).sum(0); s/=np.linalg.norm(s)+1e-12; idx=len(P); P.append(V[v]);N.append(s)
            for f in fl[m]: G[f][F[f]==v]=idx
    return np.array(P),np.array(N),G
@nb.njit
def raster(uv,F,n,tri,bar):
    for f in range(len(F)):
        a,b,c=uv[F[f,0]],uv[F[f,1]],uv[F[f,2]]; x0=int(max(0,min(a[0],b[0],c[0])-2));x1=int(min(n-1,max(a[0],b[0],c[0])+2));y0=int(max(0,min(a[1],b[1],c[1])-2));y1=int(min(n-1,max(a[1],b[1],c[1])+2))
        d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-9: continue
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                px,py=x+.5,y+.5; u=((b[0]-px)*(c[1]-py)-(c[0]-px)*(b[1]-py))/d; v=((c[0]-px)*(a[1]-py)-(a[0]-px)*(c[1]-py))/d; w=1-u-v; m=min(u,v,w)
                if m>-1e-6: tri[y,x]=f; bar[y,x]=(u,v,w)
def bake(name,parts,size,budget,far,aoscene,q=84,cq=80,step=1):
    t0=time.time(); tot=sum(p['area']**.62*p['keep']*(2 if p['twin'] else 1) for p in parts); at=xatlas.Atlas(); low=[]
    for p in parts:
        want=max(p.get('least',24),int(budget*p['area']**.62*p['keep']/tot)); F=p['F'].astype(np.int32)
        V,F,agg=p['V'].astype(np.float32),F,p.get('agg',4)
        for k in range(14): # little by little, which keeps small round things round
            if len(F)<=want*1.1: break
            n_=len(F); V,F=fs.simplify(V,F,target_count=max(want,int(len(F)*.45)),agg=agg+(k>8)*2)
            if len(F)>n_*.97: agg+=1
        V=V.astype(float); f=F; ok=(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2]); P,N,F=split(V,F[ok]); low.append((P,N,F)); print(pt_(p),want,len(F),flush=True) if 0 else None; p['got']=(want,len(F)); sc=p.get('dense',1.)
        at.add_mesh((P*sc).astype(np.float32),F.astype(np.uint32),N.astype(np.float32))
    co=xatlas.ChartOptions(); co.max_iterations=4; co.normal_deviation_weight=1.5; co.normal_seam_weight=.6; co.roundness_weight=.02; co.straightness_weight=3.; co.max_cost=7.; po=xatlas.PackOptions(); po.resolution=size; po.padding=4; po.bruteForce=False; po.texels_per_unit=0
    # as large as fits on one sheet
    at.generate(co,po); print(name,'charts',at.chart_count,'sheets',at.atlas_count,at.width,at.height,round(at.utilization,2),round(time.time()-t0),flush=True)
    sc=size/max(at.width,at.height); print(' '.join(f"{p['name']}:{p['got'][0]}>{p['got'][1]}/{at[i][1].shape[0] and len(at[i][0])}" for i,p in enumerate(parts)))
    P_=[];N_=[];U_=[];F_=[];I_=[];off=0
    for i,(P,N,F) in enumerate(low):
        m,f,uv=at[i]; P_.append(P[m]);N_.append(N[m]);U_.append(uv*np.array([at.width,at.height])*sc);F_.append(f.astype(np.int64)+off);I_.append(np.full(len(f),i));off+=len(m)
    P,N,U,F,I=map(np.concatenate,(P_,N_,U_,F_,I_)); print('corners',len(P),'triangles',len(F),'drawn',sum(len(f)*(2 if p['twin'] else 1) for f,p in zip(F_,parts)),flush=True)
    tri=np.full((size,size),-1,np.int64);bar=np.zeros((size,size,3)); raster(U,F,size,tri,bar); ys,xs=np.nonzero(tri>=0); T=tri[ys,xs];B=bar[ys,xs]; f=F[T]
    p=(P[f]*B[...,None]).sum(1); n=(N[f]*B[...,None]).sum(1); n/=np.linalg.norm(n,axis=1,keepdims=True)
    hp=p.copy();hn=n.copy();hc=np.zeros_like(p);H=np.zeros(len(p))
    for i,pt in enumerate(parts):
        m=np.nonzero(I[T]==i)[0]
        if not len(m): continue
        me=trimesh.Trimesh(pt['V'],pt['F'],process=False); R=.006 if pt['name']!='cloth' else .02
        best=np.full(len(m),9.); hit=np.zeros(len(m),int); loc=p[m].copy()
        for sgn in(1,-1):
            o=p[m]+0*n[m]; ix=me.ray.intersects_first(o-n[m]*sgn*1e-5,n[m]*sgn); ok=ix>=0
            if ok.any():
                tv=me.triangles[ix[ok]]; nn=np.cross(tv[:,1]-tv[:,0],tv[:,2]-tv[:,0]); dn=(nn*n[m][ok]).sum(1); d=((tv[:,0]-o[ok])*nn).sum(1)/np.where(np.abs(dn)<1e-16,1e-16,dn); good=(dn>0)&(np.abs(d)<R)&(np.abs(d)<np.abs(best[ok])); k=np.nonzero(ok)[0][good]; best[k]=d[good];hit[k]=ix[ok][good]; loc[k]=o[k]+n[m][k]*d[good][:,None]
        miss=np.nonzero(best>8)[0]
        if len(miss): # nearest corner that looks the same way
            d,j=pt['tree'].query(np.c_[p[m][miss],n[m][miss]*.01]); loc[miss]=pt['V'][j]; hn[m[miss]]=pt['N'][j]; hc[m[miss]]=pt['paint'][j]
        k=np.nonzero(best<8)[0]; fi=pt['F'][hit[k]]; tv=pt['V'][fi]; b=trimesh.triangles.points_to_barycentric(tv,loc[k]); hn[m[k]]=(pt['N'][fi]*b[...,None]).sum(1); hc[m[k]]=(pt['paint'][fi]*b[...,None]).sum(1); hp[m]=loc
        if 'fine' in pt:
            s=loc.copy(); s[k]=(pt['S'][fi]*b[...,None]).sum(1)
            if len(miss): s[miss]=pt['S'][j]
            hc[m],H[m]=pt['fine'](s)
        elif 'over' in pt: hc[m],H[m]=pt['over'](loc,hc[m])
    hn/=np.linalg.norm(hn,axis=1,keepdims=True).clip(1e-9); print('hit',round(time.time()-t0),flush=True)
    # fine relief, as a lean of the surface: finite differences on the sheet
    e1=P[F[:,1]]-P[F[:,0]];e2=P[F[:,2]]-P[F[:,0]];d1=(U[F[:,1]]-U[F[:,0]]);d2=(U[F[:,2]]-U[F[:,0]]); nT=n
    cr=lambda a,b:np.cross(a,b)
    g1=cr(e2[T],n);g2=cr(n,e1[T]); det=((e1[T]*g1).sum(1)); det=np.where(np.abs(det)<1e-16,1e-16,det)
    Tu=(g1*d1[T][:,:1]+g2*d2[T][:,:1])/det[:,None]; Bv=(g1*d1[T][:,1:]+g2*d2[T][:,1:])/det[:,None] # gradients of u and v along the surface, in texels a metre
    if H.any():
        Hs=np.zeros((size,size));Hs[ys,xs]=H; M=tri>=0; gx=np.zeros_like(Hs);gy=np.zeros_like(Hs); gx[:,1:-1]=np.where(M[:,2:]&M[:,:-2],(Hs[:,2:]-Hs[:,:-2])/2,0);gy[1:-1]=np.where(M[2:]&M[:-2],(Hs[2:]-Hs[:-2])/2,0)
        hn=hn-(Tu*gx[ys,xs][:,None]+Bv*gy[ys,xs][:,None]); hn/=np.linalg.norm(hn,axis=1,keepdims=True)
    # picture rows run down, v runs up in the game: v is turned round there, so turn it here as well
    sT=Tu;sB=-Bv; big=np.sqrt(np.maximum((sT**2).sum(1),(sB**2).sum(1))).clip(1e-12)[:,None]; M3=np.stack([sT/big,sB/big,n],-1); m=np.linalg.solve(M3+np.eye(3)*1e-9,hn[...,None])[...,0]; m[:,2]=m[:,2].clip(.05); m/=np.linalg.norm(m,axis=1,keepdims=True)
    # soft shade
    sel=((ys%2==0)&(xs%2==0)) if size>1500 else np.ones(len(ys),bool); rng=np.random.default_rng(1); k=28; occ=np.zeros(sel.sum()); op=hp[sel];on=hn[sel]; fn=n[sel]; mesh=aoscene
    for r in range(k):
        v=rng.normal(size=(len(op),3)); v/=np.linalg.norm(v,axis=1,keepdims=True); d=on*1.02+v; d/=np.linalg.norm(d,axis=1,keepdims=True); d=np.where(((d*fn).sum(1)<.02)[:,None],d+fn*.15,d); o=op+fn*.0025+on*.0005
        ix,lo=mesh.ray._scene,None
        dist=ix.run(o.astype(np.float32),d.astype(np.float32),query='DISTANCE'); occ+=np.clip(1-dist/ix.scale/.22,0,1)**1.3
    ao=1-occ/k; A=np.ones((size,size)); W=np.zeros((size,size)); A[ys[sel],xs[sel]]=ao; W[ys[sel],xs[sel]]=1; num=gaussian_filter(A*W,1.3);den=gaussian_filter(W,1.3); AO=np.where(den>1e-4,num/den.clip(1e-4),1)[ys,xs]; print('shade',round(time.time()-t0),flush=True)
    nm=np.zeros((size,size,3));nm[...,:2]=.5;nm[...,2]=1; nm[ys,xs]=np.c_[m[:,0]*.5+.5,m[:,1]*.5+.5,AO]; cl=np.zeros((size,size,3)); cl[ys,xs]=hc
    idx=distance_transform_edt(tri<0,return_distances=False,return_indices=True); nm=nm[idx[0],idx[1]];cl=cl[idx[0],idx[1]]
    Image.fromarray((nm*255+.5).clip(0,255).astype(np.uint8)).save(f'out/{name}-relief.jpg',quality=q,subsampling=0,optimize=True); ci=Image.fromarray((cl*255+.5).clip(0,255).astype(np.uint8)); ci=ci.resize((round(size/step),)*2,Image.LANCZOS) if step>1 else ci; ci.save(f'out/{name}-paint.jpg',quality=cq,optimize=True)
    # both sides, with bones
    Vs=[];Ns=[];Us=[];Fs=[];Ms=[];Ws=[];o=0; uv=U/size; uv=np.c_[uv[:,0],1-uv[:,1]]; start=0
    for i,pt in enumerate(parts):
        k=len(P_[i]); sl=slice(start,start+k); f=F_[i]-start; start+=k
        for s in((1,-1) if pt['twin'] else (1,)):
            W=weights(pt['bone'],P[sl]); 
            if s<0: W=W[:,[B15.index(SW(b)) for b in B15]]
            Vs.append(P[sl]*[s,1,1]);Ns.append(N[sl]*[s,1,1]);Us.append(uv[sl]);Ms.append(np.full(k,MATS.index(pt['mat'])+32*pt.get('slot',0)));Ws.append(W);Fs.append((f if s>0 else f[:,::-1])+o);o+=k
    full=dict(V=np.concatenate(Vs),N=np.concatenate(Ns),U=np.concatenate(Us),M=np.concatenate(Ms),W=np.concatenate(Ws),F=np.concatenate(Fs)); pickle.dump((full,far),open(f'out/{name}.pkl','wb')); print('done',round(time.time()-t0),flush=True)
def unhide(ps,m,rays=14,rings=2):
    """Leave out what nobody can ever see: the insides, and what lies under other things."""
    import scipy.sparse as sp; rng=np.random.default_rng(3); E=m.ray._scene
    for p in ps:
        if p.get('whole'): p['was']=len(p['F']); continue
        V,F,N=p['V'],p['F'],p['N']; seen=np.zeros(len(V),bool)
        for _ in range(rays):
            i=np.nonzero(~seen)[0]
            if not len(i): break
            v=rng.normal(size=(len(i),3)); v/=np.linalg.norm(v,axis=1,keepdims=True); d=N[i]*1.05+v; d/=np.linalg.norm(d,axis=1,keepdims=True); d[:,1]=np.where(V[i,1]<.06,d[:,1],d[:,1]); h=E.run((V[i]+N[i]*.0015).astype(np.float32),d.astype(np.float32),query='INTERSECT'); seen[i[h<0]]=1
        e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); A=sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(V),)*2).tocsr(); A=A+A.T
        # one lucky ray through a crack does not count
        few=np.asarray(A@seen.astype(float)).ravel()/np.asarray(A.sum(1)).ravel().clip(1); seen&=few>.3
        r=rings if p['name']!='cloth' else 6
        for _ in range(r): seen=seen|(np.asarray(A@seen.astype(float)).ravel()>0)
        k=seen[F].all(1); u=np.zeros(len(V),bool);u[F[k]]=1; mp=np.cumsum(u)-1; p['was']=len(F); p['F']=mp[F[k]]
        for q in('V','N','paint','S'):
            if q in p: p[q]=p[q][u]
    print('kept',' '.join(f"{p['name']}:{len(p['F'])/p['was']:.2f}" for p in ps),flush=True)
def ready(ps):
    for p in ps:
        V,F=p['V'],p['F']; a,b,c=V[F[:,0]],V[F[:,1]],V[F[:,2]]; p['area']=np.linalg.norm(np.cross(b-a,c-a),axis=1).sum()/2; p['tree']=cKDTree(np.c_[V,p['N']*.01])
    return ps
def scene(ps):
    ms=[]
    for p in ps:
        for s in((1,-1) if p['twin'] else (1,)): ms.append(trimesh.Trimesh(p['V']*[s,1,1],p['F'] if s>0 else p['F'][:,::-1],process=False))
    m=trimesh.util.concatenate(ms); m.ray.intersects_any(np.zeros((1,3)),np.ones((1,3))); return m
