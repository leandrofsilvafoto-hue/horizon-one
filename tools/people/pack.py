# Two meshes, near and far, in one small file. Layout is read in src/people.ts.
import pickle,sys,gzip,struct,numpy as np,bpy
def far(d,want):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    V,F,U,M,W=d['V'],d['F'],d['U'],d['M'],d['W']; key=np.round(V*1e5).astype(np.int64); _,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); P=V[first]; G=inv[F]; ok=(G[:,0]!=G[:,1])&(G[:,1]!=G[:,2])&(G[:,0]!=G[:,2]); G=G[ok];FF=F[ok]
    m=bpy.data.meshes.new('m'); m.from_pydata(P.tolist(),[],G.tolist()); uv=m.uv_layers.new(name='u'); uv.data.foreach_set('uv',U[FF].reshape(-1,2).ravel()); 
    at=m.attributes.new('mat','INT','FACE'); at.data.foreach_set('value',M[FF[:,0]].astype(np.int32)); 
    o=bpy.data.objects.new('o',m); bpy.context.collection.objects.link(o)
    for b in range(20): 
        g=o.vertex_groups.new(name=str(b)); w=W[first][:,b]
        for i in np.nonzero(w>.004)[0]: g.add([int(i)],float(w[i]),'REPLACE')
    md=o.modifiers.new('d','DECIMATE'); md.ratio=want/len(G); md.use_collapse_triangulate=True
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=e.to_mesh(); n=len(q.loops); lv=np.empty(n,int);q.loops.foreach_get('vertex_index',lv); u=np.empty(n*2);q.uv_layers[0].data.foreach_get('uv',u);u=u.reshape(-1,2); p=np.empty(len(q.vertices)*3);q.vertices.foreach_get('co',p);p=p.reshape(-1,3); fm=np.empty(len(q.polygons),int); q.attributes['mat'].data.foreach_get('value',fm); w=np.zeros((len(p),20))
    for v in q.vertices:
        for g in v.groups: w[v.index,g.group]=g.weight
    T=lv.reshape(-1,3); from bake import split
    P2,N2,G2=split(p,T,62); loops=np.c_[G2.reshape(-1),np.round(u*4096).astype(int),np.repeat(fm,3)]; un,fi,iv=np.unique(loops,axis=0,return_index=True,return_inverse=True); g=un[:,0]
    # where each corner came from
    src=np.empty(len(P2),int); src[G2.reshape(-1)]=lv
    from scipy.spatial import cKDTree
    z=np.nonzero(w.sum(1)<.5)[0]
    if len(z): w[z]=W[cKDTree(V).query(p[z])[1]]
    return dict(V=P2[g],N=N2[g],U=u[fi],M=un[:,3],W=w[src[g]],F=iv.reshape(-1,3))
def write(f,d):
    V,N,U,M,W,F=d['V'],d['N'],d['U'],d['M'],d['W'],d['F']
    sl=M[F[:,0]]//32; F=F[np.argsort(sl,kind='stable')]; many=[int((sl==k).sum())*3 for k in range(5)]; M=M%32
    # in the order they are used, so that neighbours are close together
    seen=-np.ones(len(V),int);order=[];
    for i in F.ravel():
        if seen[i]<0: seen[i]=len(order);order.append(i)
    o=np.array(order);F=seen[F];V,N,U,M,W=V[o],N[o],U[o],M[o],W[o]; n=len(V); lo=V.min(0);sz=(V.max(0)-lo).max(); f.write(struct.pack('<II5Iffff',n,F.size,*many,*lo,sz))
    def planes(a): a=a.astype(np.uint16); f.write((a&255).astype(np.uint8).tobytes()); f.write((a>>8).astype(np.uint8).tobytes())
    dz=lambda a:((d:=np.diff(a,prepend=0).astype(np.int64))<<1^(d>>63))&65535
    q=np.round((V-lo)/sz*16383).astype(np.int64)
    for k in range(3): planes(dz(q[:,k]))
    u=np.round(U.clip(0,1)*16383).astype(np.int64)
    for k in range(2): planes(dz(u[:,k]))
    f.write(np.round(N*127).clip(-127,127).astype(np.int8).T.tobytes()); f.write(M.astype(np.uint8).tobytes())
    z=np.nonzero(W.sum(1)<.5)[0]
    if len(z): from scipy.spatial import cKDTree; k=np.nonzero(W.sum(1)>=.5)[0]; print('no bones',len(z),V[z].min(0),V[z].max(0)); W[z]=W[k[cKDTree(V[k]).query(V[z])[1]]]
    b=np.argsort(-W,1)[:,:4]; w=np.take_along_axis(W,b,1); w/=w.sum(1,keepdims=True); wi=np.floor(w*255).astype(int); wi[:,0]+=255-wi.sum(1); f.write(b.astype(np.uint8).T.tobytes()); f.write(wi.astype(np.uint8).T.tobytes())
    hi=0;back=np.empty(F.size,int)
    for i,x in enumerate(F.ravel()):
        back[i]=hi-x
        if x==hi: hi+=1
    planes(back)
if __name__=='__main__':
    for n in sys.argv[1:]:
        d,fr=pickle.load(open(f'out/{n}.pkl','rb')); g=far(d,fr); import io; f=io.BytesIO(); write(f,d); write(f,g); z=gzip.compress(f.getvalue(),9); open(f'out/{n}.bin','wb').write(z); print(n,len(d['F']),len(d['V']),'far',len(g['F']),len(g['V']),len(z))
