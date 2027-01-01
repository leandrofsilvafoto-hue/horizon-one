# Shapes as distance fields on a grid, in metres. Negative is inside.
import numpy as np, pickle
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates, zoom
from skimage.measure import marching_cubes
from cloth import normals
def nrm(v): v=np.asarray(v,float); return v/np.linalg.norm(v)
class Box_:
    def __init__(s,lo,hi,h):
        s.lo=np.array(lo,float); s.h=h; s.n=np.ceil((np.array(hi)-s.lo)/h).astype(int)+1
        g=[s.lo[i]+np.arange(s.n[i])*h for i in range(3)]; s.x,s.y,s.z=np.meshgrid(*g,indexing='ij'); s.x=s.x.astype(np.float32);s.y=s.y.astype(np.float32);s.z=s.z.astype(np.float32)
    def coarse(s,fn,st=.006):
        m=np.ceil((s.n-1)*s.h/st).astype(int)+1; ax=[np.linspace(0,(s.n[i]-1)*s.h,m[i])+s.lo[i] for i in range(3)]
        G=np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3); v=fn(G).reshape(m)
        c=[np.linspace(0,m[i]-1,s.n[i]) for i in range(3)]
        return map_coordinates(v,np.meshgrid(*c,indexing='ij'),order=1).astype(np.float32)
class Surf:
    """Smooth signed distance to a mesh, out to a few centimetres."""
    def __init__(s,V,F,k=10): s.V=V; s.N=normals(V,F); s.t=cKDTree(V); s.k=k
    def __call__(s,G):
        d,i=s.t.query(G,k=s.k,workers=4); w=1/(d**2+.004**2)**1.5; w/=w.sum(1,keepdims=True)
        h=((G[:,None]-s.V[i])*s.N[i]).sum(-1); q=(h*w).sum(1)
        far=d[:,0]; return np.where(far>.05,np.sign(q)*far,q)
mx=lambda *a:np.maximum.reduce(a); mn=lambda *a:np.minimum.reduce(a)
def cmx(a,b,c): return np.maximum(np.maximum(a,b),(a+b+c)*.7071) # cut with a chamfer c wide
def cmn(a,b,c): return np.minimum(np.minimum(a,b),(a+b-c)*.7071)
def smn(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def smx(a,b,k): return -smn(-a,-b,k)
def rotm(rx=0,ry=0,rz=0):
    rx,ry,rz=np.radians([rx,ry,rz]); c,s=np.cos,np.sin
    X=np.array([[1,0,0],[0,c(rx),-s(rx)],[0,s(rx),c(rx)]]);Y=np.array([[c(ry),0,s(ry)],[0,1,0],[-s(ry),0,c(ry)]]);Z=np.array([[c(rz),-s(rz),0],[s(rz),c(rz),0],[0,0,1]]); return Y@X@Z
def loc(g,c,R=None):
    d=(g.x-c[0],g.y-c[1],g.z-c[2])
    if R is None: return d
    return tuple(d[0]*R[0,i]+d[1]*R[1,i]+d[2]*R[2,i] for i in range(3))
def box(g,c,half,ch=.003,R=None):
    x,y,z=loc(g,c,R); a=abs(x)-half[0];b=abs(y)-half[1];d=abs(z)-half[2]; return cmx(cmx(a,b,ch),d,ch)
def cap(g,a,b,ra,rb=None):
    rb=ra if rb is None else rb; a=np.array(a,float);b=np.array(b,float);d=b-a; L=d@d; x,y,z=loc(g,a); t=np.clip((x*d[0]+y*d[1]+z*d[2])/L,0,1)
    return np.sqrt((x-d[0]*t)**2+(y-d[1]*t)**2+(z-d[2]*t)**2)-(ra+(rb-ra)*t)
def cyl(g,a,b,r,ch=.002,r2=None):
    a=np.array(a,float);b=np.array(b,float);L=np.linalg.norm(b-a);d=(b-a)/L;x,y,z=loc(g,a);t=x*d[0]+y*d[1]+z*d[2]
    q=np.sqrt(np.maximum((x-d[0]*t)**2+(y-d[1]*t)**2+(z-d[2]*t)**2,0)); rr=r if r2 is None else r+(r2-r)*np.clip(t/L,0,1)
    return cmx(q-rr,abs(t-L/2)-L/2,ch)
def ell(g,c,r,R=None,p=2.):
    x,y,z=loc(g,c,R); k=(abs(x/r[0])**p+abs(y/r[1])**p+abs(z/r[2])**p)**(1/p); 
    gx=np.sqrt((x/r[0]**2)**2+(y/r[1]**2)**2+(z/r[2]**2)**2)+1e-6; k2=np.sqrt((x/r[0])**2+(y/r[1])**2+(z/r[2])**2)+1e-9
    return (k-1)*k2/gx if p==2 else (k-1)*min(r)*1.05
def plane(g,c,n): n=nrm(n); return (g.x-c[0])*n[0]+(g.y-c[1])*n[1]+(g.z-c[2])*n[2]
def poly(u,v,pts,r=0):
    """Distance to an outline in two dimensions."""
    P=np.array(pts,float); d=np.full(u.shape,1e9,np.float32); inside=np.zeros(u.shape,bool)
    for i in range(len(P)):
        a,b=P[i],P[i-1]; e=b-a; wx=u-a[0];wy=v-a[1]; t=np.clip((wx*e[0]+wy*e[1])/(e@e),0,1); d=np.minimum(d,(wx-e[0]*t)**2+(wy-e[1]*t)**2)
        c=((a[1]<=v)&(b[1]>v))|((b[1]<=v)&(a[1]>v))
        with np.errstate(all='ignore'): inside^=c&(u<(v-a[1])/(e[1] if e[1] else 1e-9)*e[0]+a[0])
    return (np.sqrt(d)*np.where(inside,-1,1)-r).astype(np.float32)
def line(u,v,pts,w):
    """Distance to a drawn line of half width w."""
    P=np.array(pts,float); d=np.full(u.shape,1e9,np.float32)
    for a,b in zip(P[:-1],P[1:]):
        e=b-a; wx=u-a[0];wy=v-a[1]; t=np.clip((wx*e[0]+wy*e[1])/(e@e),0,1); d=np.minimum(d,(wx-e[0]*t)**2+(wy-e[1]*t)**2)
    return np.sqrt(d)-w
def groove(d,w,deep): return -np.clip(1-abs(d)/w,0,1)*deep
def mesh(g,f,smooth=0):
    f=np.pad(f,1,constant_values=.01); V,F,_,_=marching_cubes(f,0); 
    G=np.stack(np.gradient(f),-1); N=np.stack([map_coordinates(G[...,i],V.T,order=1) for i in range(3)],-1); N/=np.linalg.norm(N,axis=1,keepdims=True).clip(1e-9)
    V=(V-1)*g.h+g.lo; a,b,c=V[F[:,0]],V[F[:,1]],V[F[:,2]]
    if (np.cross(b-a,c-a)*N[F[:,0]]).sum()<0: F=F[:,::-1]
    return V,F,N
class Limb:
    """A chart round a bone: v metres from its start, u metres round it from the front."""
    def __init__(s,a,b,front=(0,0,1),R=.07): s.a=np.array(a,float); s.b=np.array(b,float); s.L=np.linalg.norm(s.b-s.a); s.d=(s.b-s.a)/s.L; f=np.array(front,float); f-=s.d*(f@s.d); s.f=nrm(f); s.o=np.cross(s.d,s.f); s.R=R
    def __call__(s,g):
        x,y,z=loc(g,s.a); v=x*s.d[0]+y*s.d[1]+z*s.d[2]; p=x*s.f[0]+y*s.f[1]+z*s.f[2]; q=x*s.o[0]+y*s.o[1]+z*s.o[2]
        return np.arctan2(q,p)*s.R,v,np.sqrt(p*p+q*q)
