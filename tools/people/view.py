# render meshes: list of (V,F,color,rough,metal,smooth), views
import bpy,numpy as np,math
def setcol(m,mt,b,col):
    col=np.asarray(col,float); lin=lambda c:np.where(c<.04045,c/12.92,((c+.055)/1.055)**2.4)
    if col.ndim==1: b.inputs['Base Color'].default_value=(*lin(col),1); return
    a=m.color_attributes.new('c','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[lin(col),np.ones(len(col))].ravel()); n=mt.node_tree.nodes.new('ShaderNodeVertexColor'); n.layer_name='c'; mt.node_tree.links.new(n.outputs[0],b.inputs['Base Color'])
def show(ms,out,views=((30,0),(200,0)),h=1.95,cy=.97,res=(500,900),samples=24,gap=0):
    from PIL import Image
    bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
    sc.render.engine='CYCLES'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.render.resolution_x,sc.render.resolution_y=res
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.16,.18,.22,1)
    for V,F,col,ro,me,sm in ms:
        m=bpy.data.meshes.new('m'); V=np.asarray(V); F=np.asarray(F); k=F.shape[1]; m.vertices.add(len(V)); m.vertices.foreach_set('co',np.c_[V[:,0],-V[:,2],V[:,1]].ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index',F.ravel()); m.polygons.add(len(F)); m.polygons.foreach_set('loop_start',np.arange(len(F))*k); m.update(calc_edges=True) 
        if sm: m.polygons.foreach_set('use_smooth',[True]*len(m.polygons))
        o=bpy.data.objects.new('m',m); sc.collection.objects.link(o)
        mt=bpy.data.materials.new('x'); mt.use_nodes=True; b=mt.node_tree.nodes['Principled BSDF']; setcol(m,mt,b,col); b.inputs['Roughness'].default_value=ro; b.inputs['Metallic'].default_value=me; m.materials.append(mt)
    for e,a in ((3.2,(50,0,35)),(.9,(60,0,200))):
        l=bpy.data.lights.new('s','SUN'); l.energy=e; l.angle=.05; lo=bpy.data.objects.new('s',l); lo.rotation_euler=[math.radians(q) for q in a]; sc.collection.objects.link(lo)
    c=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',c); sc.collection.objects.link(co); sc.camera=co; c.type='ORTHO'; c.ortho_scale=h*1.02*max(1,res[0]/res[1])
    ims=[]
    for i,v in enumerate(views):
        az,el=math.radians(v[0]),math.radians(v[1]); cx=v[2] if len(v)>2 else 0; cyy=v[3] if len(v)>3 else cy; cz=v[4] if len(v)>4 else 0
        if len(v)>5: c.ortho_scale=v[5]*max(1,res[0]/res[1])
        d=np.array([math.sin(az)*math.cos(el),math.sin(el),math.cos(az)*math.cos(el)]); p=np.array([cx,cyy,cz])+d*6
        co.location=(p[0],-p[2],p[1]); from mathutils import Vector; co.rotation_euler=Vector((-d[0],d[2],-d[1])).to_track_quat('-Z','Y').to_euler()
        sc.render.filepath=f'{out}_v{i}.png'; bpy.ops.render.render(write_still=True); ims.append(Image.open(sc.render.filepath).convert('RGB'))
    W=sum(i.width for i in ims); im=Image.new('RGB',(W,ims[0].height)); x=0
    for i in ims: im.paste(i,(x,0)); x+=i.width
    im.save(out)
