"""Small helpers for shapes: make them finer, neighbours, and which way they face."""
import bpy,numpy as np
def sub(V,F,lv):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    m=bpy.data.meshes.new('b'); m.from_pydata(V.tolist(),[],[list(map(int,f)) for f in F]); o=bpy.data.objects.new('b',m); bpy.context.collection.objects.link(o)
    md=o.modifiers.new('s','SUBSURF'); md.levels=lv; md.subdivision_type='CATMULL_CLARK'
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    P=np.empty(len(e.vertices)*3); e.vertices.foreach_get('co',P); return P.reshape(-1,3),[tuple(p.vertices) for p in e.polygons]
def nb(F,n):
    import scipy.sparse as sp
    a=np.array([(f[i],f[i-1]) for f in F for i in range(len(f))]); A=sp.coo_matrix((np.ones(len(a)),(a[:,0],a[:,1])),shape=(n,n)).tocsr(); A=((A+A.T)>0).astype(float); d=np.asarray(A.sum(1)).ravel(); d[d==0]=1
    return sp.diags(1/d)@A
def normals(V,F):
    Q=np.array([f if len(f)==4 else (*f,f[-1]) for f in F]); n=np.cross(V[Q[:,2]]-V[Q[:,0]],V[Q[:,3]]-V[Q[:,1]]); N=np.zeros_like(V)
    for i in range(4): np.add.at(N,Q[:,i],n)
    return N/np.linalg.norm(N,axis=1,keepdims=True).clip(1e-12)
