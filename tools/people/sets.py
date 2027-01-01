# The three sets of armour. Plates are drawn flat, as outlines on a chart round the limb, and then wrapped over the suit.
import numpy as np,sys
import kit
from kit import *
from suitpaint import stamp
hexc=lambda h:tuple(int(h[i:i+2],16)/255 for i in(0,2,4))
STEELP,STEELD,PLATE,PEARL,GOLD,EDGE,MARK,GLOW=map(hexc,('5b656f','3c444c','d6dadc','e2ddd2','c9a056','22272c','d2561f','9fe0ff'))
W='';SLOT=0
def add(name,g,f,paint,mat,bone,twin=False,keep=1.,over=None):
    if f.min()>0: print('EMPTY',name); return
    part(name,g,f,paint,mat,bone,twin,keep); PARTS[-1]['slot']=SLOT; PARTS[-1]['label']=over; worn(PARTS[-1]) if base_(paint) else None
def base_(p): return W=='guard'
def worn(p):
    # paint rubbed off along the edges, most where the noise says
    import scipy.sparse as sp; V,F,N=p['V'],p['F'],p['N']; e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); n=len(V); A=sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)).tocsr(); A=sp.diags(1/np.asarray(A.sum(1)).ravel().clip(1))@A
    if p['mat']!='paint': return
    N2=N.copy()
    for _ in range(3): N2=A@N2
    c=1-np.linalg.norm(N2,axis=1); D=V.copy()
    for _ in range(3): D=A@D
    c=c*(((D-V)*N).sum(1)<0); rng=np.random.default_rng(5); q=rng.normal(size=n)
    for _ in range(12): q=A@q
    q/=q.std(); k=np.clip((c*(1+.45*q)-.05)/.06,0,1)[:,None]*.75; col=p['paint']; p['paint']=(col*(1-k)+np.array([.62,.65,.68])*k*(col.mean(1,keepdims=True)*.6+.75).clip(0,1)).astype(np.float32).clip(0,1)
def slot(n): global SLOT; SLOT=n
def shell(s,h,o,ch=.003,inner=.004): # a plate as thick as h over the body, inside the outline
    return mx(cmx(s-h,o,ch),-(s-inner))
def cutline(f,d,w=.002,deep=.0024): return f+deep*np.clip(1.4-abs(d)/max(w,.002),0,1)
def bolts(g,f,s,h,pts,uv,r=.0052,up=.0022):
    u,v=uv
    for a,b in pts: f=mn(f,cmx(np.sqrt((u-a)**2+(v-b)**2)-r,s-h-up,.0012)); f=mx(f,-mx(abs(u-a)-.0009,abs(v-b)-r*.7,-(s-h-up+.0014)))
    return f
def two(base,rules): # paint by place
    def p(P,N):
        c=np.tile(base,(len(P),1)).astype(float)
        for fn,col in rules: m=fn(P,N); c[m]=col
        return c
    return p
class Pt:
    def __init__(s,P): s.x,s.y,s.z=P[:,0],P[:,1],P[:,2]
# charts
def torso(g): return np.arctan2(g.x,g.z+.02)*.15,g.y
def legs_field(g): # cloth, and the shaft of the boot
    an=J['l-ankle']; return mn(g.coarse(cloth()),cap(g,(an[0]-.004,.345,-.004),(an[0],.12,0),.071,.056))
def arm_field(g): # cloth, and the cuff of the glove
    u,v,r=fore(g); return mn(g.coarse(cloth()),cyl(g,fore.a+fore.d*.15,fore.a+fore.d*(fore.L-.02),.052,.004))
SH=np.array([.222,1.487,.014])
def wrap(u,c,R): # round the limb, measured from another side
    p=2*np.pi*R; return (u-c+p/2)%p-p/2
def helm(kind):
    g=Box_((-.20,1.57,-.20),(.20,1.97,.25),.002); az,el=sphere_chart(g)
    if kind=='guard': V=chaikin([(-70,15),(-52,27),(-20,31),(20,31),(52,27),(70,15),(72,-3),(56,-20),(26,-29),(-26,-29),(-56,-20),(-72,-3)]); o=shell_out(g,.004)
    elif kind=='bulwark': V=[(-80,21),(-30,25),(30,25),(80,21),(83,8),(70,-3),(30,-6),(-30,-6),(-70,-3),(-83,8)]; o=shell_out(g,.010); o=smn(o,ell(g,HC+[0,-.085,.062],(.088,.062,.112),p=2.8),.02)
    else: V=chaikin([(-80,26),(-50,44),(-18,50),(18,50),(50,44),(80,26),(70,-8),(46,-30),(20,-40),(-20,-40),(-46,-30),(-70,-8)],3); o=shell_out(g,.003); o=smn(o,ell(g,HC+[0,-.06,-.02],(.10,.09,.145),p=2.2),.03)
    v=poly(az,el,V)*.0026; x,y,z=loc(g,HC); neckc=cyl(g,(0,1.5,.005),(0,1.655,.012),.114 if kind!='bulwark' else .118,.004)
    if kind=='guard':
        # flat plates bolted over the shell: crown, temples, a brow and a chin
        crown=poly(x,-z,[(-.050,-.135),(.050,-.135),(.060,-.02),(.052,.13),(-.052,.13),(-.060,-.02)]); o2=o-.006*np.clip(.5-crown/.003,0,1)*(y>.05)
        temple=mx(poly(az,el,[(78,34),(112,36),(122,4),(112,-26),(84,-22),(80,0)])*.0026,-abs(x)+.05) ; temple=mn(temple,mx(poly(-az,el,[(78,34),(112,36),(122,4),(112,-26),(84,-22),(80,0)])*.0026,-abs(x)+.05)); o2=o2-.006*np.clip(.5-temple/.003,0,1)
        o2=o2-.005*np.clip(1.6-abs(v-.008)/.005,0,1)
        for d in(.0035,-.0): o2=cutline(o2,temple-.0055) if d==0 else cutline(o2,crown-.0055+(y<.05)*1.)
        o2=cutline(o2,abs(x)-.0155+(y<.06)*1.)
        brow=box(g,HC+[0,.083,.122],(.090,.008,.045),.003,rotm(-20,0,0)); brow=mx(brow,-(o+.004)); brow=mx(brow,o-.0125); o2=mn(o2,brow)
        sh=mx(cmx(o2,-(v-.0005),.002),-(o+.010),-neckc)
        for s in(-1,1): 
            for a,b in((84,27),(108,28),(110,-18),(88,-14)): 
                t,e=np.radians(s*a),np.radians(b); d=np.array([np.sin(t)*np.cos(e),np.sin(e),np.cos(t)*np.cos(e)]); R=np.linspace(.08,.2,120); q=shell_out(Pt(HC+R[:,None]*d),.004); p=HC+d*R[np.argmax(q>0)]; sh=mn(sh,cyl(g,p,p+d*.0085,.0058,.0015))
        add('helmet',g,sh,two(STEELP,[(lambda P,N:(np.abs(P[:,0])<.0155)&(P[:,1]>HC[1]+.07),MARK),(lambda P,N:(poly(np.degrees(np.arctan2(P[:,0]-HC[0],P[:,2]-HC[2])),np.degrees(np.arctan2(P[:,1]-HC[1],np.hypot(P[:,0],P[:,2]-HC[2]))),V)*.0026<.0125),EDGE),(lambda P,N:((P-HC)*N).sum(1)<.02,EDGE)]),'paint','head',keep=1.6)
    if kind=='bulwark':
        o2=o; ridge=abs(x)-.017-.02*np.clip(-z/.15,0,1); o2=o2-.007*np.clip(.5-ridge/.003,0,1)*(y>.055)
        pl=mx(poly(az,el,[(-76,30),(76,30),(70,60),(-70,60)])*.0026); o2=cutline(o2,pl); side=mn(*[poly(s*az,el,[(74,24),(120,26),(135,-8),(118,-38),(80,-34),(70,-8)])*.0026 for s in(1,-1)]); o2=o2-.006*np.clip(.5-side/.0035,0,1); o2=cutline(o2,side-.005)
        sh=mx(cmx(o2,-(v-.0005),.0035),-(o+.016),-neckc)
        hood=box(g,HC+[0,.070,.145],(.095,.008,.045),.003,rotm(-12,0,0)); hood=mx(hood,-(o+.006),o-.014); sh=mn(sh,hood)
        # the jaw is one dark guard with slots along its sides
        jaw=poly(az,el,[(-62,-14),(62,-14),(56,-34),(34,-58),(-34,-58),(-56,-34)])*.0026; sh=mn(sh,mx(cmx(o-.007,jaw,.004),-(o+.006))); sh=cutline(sh,mx(jaw,-jaw-.001)+0) if False else sh
        for s_ in(-1,1):
            for k_ in range(4): sh=mx(sh,-mx(poly(s_*az,el,[(18+k_*1.5,-22.5-k_*6),(46-k_*3,-20.5-k_*6),(46-k_*3,-23.3-k_*6),(18+k_*1.5,-25.3-k_*6)])*.0026,-(o+.001)))
        sh=cutline(sh,abs(x)+(el>-14)*1.)
        add('helmet',g,sh,two(PLATE,[(lambda P,N:(poly(np.degrees(np.arctan2(P[:,0]-HC[0],P[:,2]-HC[2])),np.degrees(np.arctan2(P[:,1]-HC[1],np.hypot(P[:,0],P[:,2]-HC[2]))),V)*.0026<.006),EDGE),
            (lambda P,N:poly(np.degrees(np.arctan2(P[:,0]-HC[0],P[:,2]-HC[2])),np.degrees(np.arctan2(P[:,1]-HC[1],np.hypot(P[:,0],P[:,2]-HC[2]))),[(-62,-14),(62,-14),(56,-34),(34,-58),(-34,-58),(-56,-34)])*.0026<.0005,STEELD),(lambda P,N:(np.abs(P[:,0])<.0065)&(P[:,1]>HC[1]+.09)&(P[:,2]<.15),MARK),(lambda P,N:((P-HC)*N).sum(1)<.02,EDGE)]),'shell','head',keep=1.6)
    if kind=='meridian':
        o2=o; crest=abs(x)-(.014+.020*np.clip((-z+.02)/.14,0,1)); o2=o2-.007*np.clip(.5-crest/.006,0,1)*(y>.03); 
        sw=mn(*[line(s*az,el,[(84,30),(104,22),(128,16),(165,20)],0)*.0026 for s in(1,-1)]); o2=cutline(o2,sw,.0012,.0026); sw2=mn(*[line(s*az,el,[(74,-12),(98,-24),(130,-28),(170,-24)],0)*.0026 for s in(1,-1)]); o2=cutline(o2,sw2,.0012,.0026)
        sh=mx(cmx(o2,-(v-.0055),.002),-(o+.010),-neckc)
        add('helmet',g,sh,two(PEARL,[(lambda P,N:((P-HC)*N).sum(1)<.02,EDGE)]),'shell','head',keep=1.5)
        rim=cmx(o-.0045,abs(v-.0005)-.005,.002); rim=mx(rim,-(o+.008)); cr=mx(o-.0095,abs(x)-.0045,-(y-.035),(z-.10)); cr=mx(cr,-(o+.001)); add('rim',g,mn(rim,cr),GOLD,'gold','head',keep=1.)
        for_=mn(*[cyl(g,HC+[s*.120,-.006,-.022],HC+[s*.1425,-.006,-.022],.030,.005) for s in(1,-1)]); for_=mx(for_,-mn(*[cyl(g,HC+[s*.139,-.006,-.022],HC+[s*.16,-.006,-.022],.0215,.001) for s in(1,-1)])); add('ears',g,for_,GOLD,'gold','head')
        gl=mn(*[cyl(g,HC+[s*.130,-.006,-.022],HC+[s*.1425,-.006,-.022],.014,.002) for s in(1,-1)]); add('earglow',g,gl,GLOW,'screen','head',keep=.4)
    vis=ell(g,HC+[0,.004,.012],(.124,.140,.1435),p=2.1) if kind!='bulwark' else ell(g,HC+[0,.004,.012],(.126,.142,.150),p=2.1)
    add('visor',g,mx(vis,v-.006,-(z-.0)),GOLD if kind=='meridian' else BLACK,'goldvisor' if kind=='meridian' else 'visor','head')
    if kind!='meridian':
        g=Box_((.10,1.68,-.08),(.19,1.86,.11),.0016); c=np.array([.142 if kind=='guard' else .157,1.742,-.012]); p_=cyl(g,c-[.03,0,0],c+[.010,0,0],.030,.004); p_=mx(p_,-cyl(g,c+[.0065,0,0],c+[.03,0,0],.021,.001)); p_=mn(p_,cyl(g,c,c+[.009,0,0],.0135,.002)); p_=mn(p_,box(g,c+[-.008,.055,.045],(.014,.016,.024),.004)); add('ear',g,p_,EDGE,'dark','head',True,keep=1.5)
        add('lamp',g,box(g,c+[-.008,.055,.0685],(.0105,.0115,.003),.001),(1,1,1),'lamp','head',True,keep=.5)
ARMHOLE=lambda g,r:-cap(g,J['l-shoulder']+np.array([.0,.0,0]),J['l-elbow'],r)
def chest(kind):
    g=Box_((-.005,1.10,-.15),(.26,1.60,.24),.0022); s=g.coarse(cloth()); u,y=torso(g); hole=-cap(g,J['l-shoulder']+[-.005,-.005,0],J['l-elbow'],.083 if kind!='bulwark' else .079); neck=-cyl(g,(0,1.45,.0),(0,1.7,.017),.143,.001)
    sym=lambda f:f
    if kind=='guard':
        o=poly(u,y,[(.006,1.325),(.085,1.315),(.168,1.345),(.185,1.42),(.16,1.56),(.006,1.56)]); h=.024+.010*np.exp(-((u-.075)/.05)**2)-.10*np.maximum(0,u-.12); f=mx(shell(s,h,mx(o,hole,neck),.0035,.008),-(g.z+.0))
        up=abs(y-1.452)+(u>.19); f=cutline(f,up); f=cutline(f,poly(u,y,[(.028,1.475),(.125,1.475),(.118,1.525),(.028,1.525)])); f=bolts(g,f,s,h,[(.020,1.342),(.15,1.365),(.020,1.435),(.155,1.435)],(u,y))
        lab=lambda P,c:(ink(P,c,stamp(P[:,0],P[:,1],'HELIX',.083,1.50,.062)*(P[:,2]>0),PLATE),np.zeros(len(P)))
        add('breast',g,f,two(STEELP,[(lambda P,N:(np.abs(P[:,1]-1.545)<.008)&(P[:,2]>.05),MARK)]),'paint','chest',True,1.5,lab_mirror('HELIX',.083,1.50,.062,PLATE))
        mid=mx(shell(s,.019,mx(abs(g.x)-.013,abs(y-1.43)-.10),.002,.006),-g.z); add('spineplate',g,mid,EDGE,'dark','chest',True,.4)
        for i,(a,b) in enumerate(((1.245,1.308),(1.172,1.238))):
            o=poly(u,y,[(-.01,a),(.11-.01*i,a+.006),(.135-.01*i,b-.01),(.128-.01*i,b),(-.01,b-.004)]); f=mx(shell(s,.021-.06*np.maximum(0,u-.08)+.0,o,.003,.008),-g.z); f=cutline(f,abs(u-.045)); add(f'belly{i}',g,f,STEELP if i==0 else STEELD,'paint','waist',True,.8)
        cl=mx(shell(s,.030,mx(poly(u,y,[(-.01,1.545),(.16,1.545),(.17,1.60),(-.01,1.60)]),neck),.003,.006)); 
    if kind=='bulwark':
        o=poly(u,y,[(-.01,1.305),(.10,1.30),(.185,1.335),(.20,1.42),(.18,1.575),(-.01,1.575)]); h=.036+.012*np.clip(1-abs(y-1.44)/.10,0,1)-.16*np.maximum(0,u-.105)-.22*np.maximum(0,1.345-y); f=mx(shell(s,h,mx(o,hole,neck),.005,.010),-(g.z+.01))
        rec=poly(u,y,[(-.01,1.345),(.020,1.345),(.031,1.37),(.031,1.49),(.020,1.515),(-.01,1.515)]); f=mx(f,-mx(rec,-(s-h+.010))); f=cutline(f,poly(u,y,[(.045,1.37),(.135,1.36),(.15,1.43),(.14,1.50),(.045,1.50)]),.0013,.0028); f=bolts(g,f,s,h,[(.055,1.325),(.155,1.355),(.05,1.535)],(u,y),.006)
        for k_ in range(3): f=mx(f,-mx(poly(u,y,[(.085+k_*.014,1.385),(.091+k_*.014,1.385),(.099+k_*.014,1.435),(.093+k_*.014,1.435)]),-(s-h+.006)))
        add('breast',g,f,two(PLATE,[(lambda P,N:(np.abs(P[:,0])<.0335)&(P[:,1]>1.345)&(P[:,1]<1.515)&(np.abs(N[:,2])<2)&(depth(P)<.040),EDGE)]),'shell','chest',True,1.6,lab_mirror('B-07',.098,1.478,.040,STEELD))
        bar=mx(cmx(s-h+.004,poly(u,y,[(-.01,1.385),(.011,1.385),(.011,1.475),(-.01,1.475)]),.002),-(s-h+.012),-g.z); add('core',g,bar,GLOW,'screen','chest',True,.3)
        # a collar that guards the throat
        q=np.sqrt(g.x**2+((g.z-.006)*.98)**2); r=.158+.10*np.clip(y-1.56,0,.1); top=1.655-.20*np.clip(g.z+.0,0,.2)+.0; co=mx(cmx(abs(q-r-.006)-.0075,mx(y-top,1.53-y),.004)); co=cutline(co,abs(abs(np.arctan2(g.x,g.z))-1.15)*.16)
        g2=g; gg=Box_((-.005,1.52,-.2),(.2,1.70,.2),.002); q=np.sqrt(gg.x**2+((gg.z-.006)*.98)**2); r=.160+.16*np.clip(gg.y-1.56,0,.1); top=1.668-.34*np.clip(gg.z,0,.2); co=cmx(abs(q-r)-.0075,mx(gg.y-top,1.525-gg.y),.004); co=cutline(co,abs(abs(np.arctan2(gg.x,gg.z))-1.15)*.16); co=mx(co,-(gg.z+.075)); add('collar',gg,co,two(PLATE,[(lambda P,N:(N[:,0]*P[:,0]+N[:,2]*P[:,2])<-.02,EDGE)]),'shell','chest',True,.9)
        for i,(a,b) in enumerate(((1.238,1.300),(1.168,1.232))):
            o=poly(u,y,[(-.01,a-.006),(.13-.01*i,a+.008),(.165-.015*i,b-.012),(.15-.01*i,b),(-.01,b-.006)]); hh=.029-.004*i-.07*np.maximum(0,u-.07); f=mx(shell(s,hh,o,.004,.010),-g.z-.02); f=cutline(f,abs(u-.055)); add(f'belly{i}',g,f,PLATE if i==0 else STEELD,'shell','waist',True,.9)
        gg=Box_((-.005,.84,.02),(.13,1.07,.24),.0022); ss=gg.coarse(cloth()); uu=abs(gg.x); o=poly(uu,gg.y,[(-.01,.865),(.022,.868),(.060,.96),(.066,1.045),(-.01,1.045)]); f=shell(ss,.026-.10*np.maximum(0,uu-.03),o,.004,.006); f=mx(f,-gg.z+.06); f=cutline(f,poly(uu,gg.y,[(-.01,.90),(.016,.90),(.040,.965),(.044,1.02),(-.01,1.02)])); add('codpiece',gg,f,PLATE,'shell','hips',True,.6)
    if kind=='meridian':
        edge=[(-.01,1.345),(.055,1.325),(.120,1.335),(.172,1.385),(.19,1.45),(.16,1.57),(-.01,1.57)]; o=poly(u,y,chaikin(edge,2)); h=.022+.011*np.exp(-((u-.08)/.055)**2-((y-1.44)/.07)**2); f=mx(shell(s,h,mx(o,hole,neck),.0025,.008),-(g.z+.0)); f=mx(f,-(np.sqrt(g.x**2+(y-1.425)**2)-.0335))
        arc=abs(poly(u,y,chaikin([(.045,1.36),(.10,1.358),(.145,1.40),(.155,1.455),(.125,1.52),(.055,1.52)],3))); f=cutline(f,arc+(g.x<.045)*1.,.0011,.0022); add('breast',g,f,PEARL,'shell','chest',True,1.4,lab_mirror('MERIDIAN',.098,1.490,.058,GOLD))
        tr=mx(shell(s,h+.0022,mx(abs(o+.0035)-.0035,hole,neck),.001,.008),-(g.z+.0)); tr=mx(tr,y-1.43,-(np.sqrt(g.x**2+(y-1.425)**2)-.036)); add('trim',g,tr,GOLD,'gold','chest',True,1.)
        rr=np.sqrt(g.x**2+(y-1.425)**2); ring=mx(cmx(s-.036,abs(rr-.0275)-.0065,.002),-(s-.006),-g.z); add('ring',g,ring,GOLD,'gold','chest',True,.8); add('core',g,mx(ell(g,(0,1.425,float(front(1.425))+.020),(.0205,.0205,.012))),GLOW,'screen','chest',True,.4)
        for i,(a,b) in enumerate(((1.275,1.322),(1.222,1.268),(1.170,1.215))):
            o=poly(u,y,[(-.01,a-.010),(.07,a-.002),(.145-.012*i,a+.016),(.155-.012*i,b+.004),(.07,b-.006),(-.01,b-.014)]); f=mx(shell(s,.0205,o,.002,.008),-g.z-.01); add(f'belly{i}',g,f,PEARL if i!=1 else GOLD,'shell' if i!=1 else 'gold','waist',True,.7)
def front(y): P=np.c_[np.zeros(200),np.full(200,y),np.linspace(0,.25,200)]; v=cloth()(P); return P[np.argmax(v>0),2]
def depth(P): return cloth()(P)
def ink(P,c,t,col): t=t[:,None]; return c*(1-t)+np.array(col)*t
def lab_mirror(t,cx,cy,w,col): return ('breast',t,cx,cy,w,col)
def arms(kind):
    g=Box_((.12,1.24,-.15),(.40,1.68,.18),.0022); s=g.coarse(cloth()); u,v,r=upper(g); out=wrap(u,-np.pi/2*.07,.07)
    tilt=rotm(0,0,-24); dome=lambda rad,c=SH:ell(g,c,rad,tilt,p=2.3)
    inner=-(g.x-.145-.10*np.maximum(0,1.55-g.y)*0); neckc=-cyl(g,(0,1.3,.0),(0,1.9,.02),.150 if kind!='bulwark' else .178,.001)
    inner=-(g.x-(.168 if kind!='bulwark' else .160)-.25*np.clip(1.52-g.y,0,.2)); low=-(g.y-1.37)*0-1; top=np.maximum(0,g.y-1.515); w=abs(g.z-SH[2])
    def lame(a,b,h,ch=.003,curve=.0,flats=(),side=.135): # a band round the shoulder, from a to b along the arm
        sw=curve*np.clip(.07-w,0,.07); f=s-(h-.10*np.maximum(0,w-.055))
        for p in flats: f=cmx(f,p,.004)
        return mx(cmx(f,mx(a-v,v-b-sw,inner,neckc,-(out+side),out-side),ch),-(f+.008))
    if kind=='guard':
        h=.026; f1=lame(-.2,.030,h,.003,0,(plane(g,SH+[.0,.083,0],(.25,1,0)),plane(g,SH+[.078,0,0],(1,.35,0)))); f1=cutline(f1,abs(w-.040)); f1=cutline(f1,abs(v+.030)+(v>.0)); f2=lame(.022,.070,h-.004); f3=lame(.062,.108,h-.008); f3=cutline(f3,abs(w-.030))
        f1=bolts(g,f1,s,h,[],(out,v)); add('cap',g,f1,STEELP,'paint','armL',True,1.2); add('lame',g,f2,two(STEELP,[(lambda P,N:np.abs(((P-upper.a)@upper.d)-.054)<.0075,MARK)]),'paint','armL',True,.9); add('lame2',g,f3,STEELP,'paint','armL',True,.9)
    if kind=='bulwark':
        h=.046; f1=lame(-.2,.060,h,.005,0,(plane(g,SH+[0,.098,0],(.18,1,0)),plane(g,SH+[.096,0,0],(1,.30,0)),plane(g,SH+[.072,.072,0],(.8,.75,0)),plane(g,SH+[.05,.02,.100],(.3,.15,1)),plane(g,SH+[.05,.02,-.100],(.3,.15,-1)))); f1=cutline(f1,abs(w-.050),.002,.003); f1=cutline(f1,abs(v-.030),.002,.003); f1=mx(f1,-mx(w-.026,abs(v-.045)-.0045,-(s-h+.020))*1.)
        f2=lame(.050,.100,h-.014,.005,side=.105); f3=lame(.090,.145,h-.022,.004,side=.092)
        add('cap',g,f1,two(PLATE,[(lambda P,N:(np.abs(P[:,2]-SH[2])<.050)&(((P-upper.a)@upper.d)>.0315)&(N@upper.d<.75),MARK),(lambda P,N:(N@upper.d>.75),EDGE)]),'shell','armL',True,1.4); add('lame',g,f2,STEELD,'paint','armL',True,.9); add('lame2',g,f3,PLATE,'shell','armL',True,.9)
    if kind=='meridian':
        h=.023; c_=.55; f1=lame(-.2,.020,h,.002,c_); f2=lame(.006,.056,h-.0045,.002,c_); f3=lame(.042,.092,h-.009,.002,c_); f1=cutline(f1,abs(w-.030)+(v>.0)*.0)
        for nm,f in(('cap',f1),('lame',f2),('lame2',f3)): add(nm,g,f,PEARL,'shell','armL',True,1.)
        sw=c_*np.clip(.07-w,0,.07); tr=mn(*[shell(s,hh+.0018,mx(abs(v-b_-sw+.0035)-.0032,inner,neckc,abs(out)-.135),.001,hh-.006) for hh,b_ in((h,.020),(h-.0045,.056),(h-.009,.092))]); add('captrim',g,tr,GOLD,'gold','armL',True,1.5)
    # elbow and forearm
    g=Box_((.30,.99,-.10),(.57,1.34,.16),.0021); s=arm_field(g); u,v,r=fore(g); out=wrap(u,-np.pi/2*.07,.07); back=wrap(u,np.pi*.07,.07); L=fore.L
    if kind=='guard':
        o=poly(out,v,[(-.075,.085),(.075,.085),(.085,.12),(.070,L-.045),(.05,L-.032),(-.05,L-.032),(-.070,L-.045),(-.085,.12)]); h=.0165-.05*np.maximum(0,abs(out)-.035); f=shell(s,h,o,.003,.004); f=cutline(f,abs(abs(out)-.030)+(v<.10)); f=bolts(g,f,s,h,[(-.045,.11),(.045,.11),(-.045,L-.06),(.045,L-.06)],(out,v)); add('bracer',g,f,two(STEELP,[]),'paint','elbowL',True,1.2)
        st=mn(*[shell(s,.0055,abs(v-q)-.0095,.001,.001) for q in(.125,L-.065)]); add('straps',g,st,EDGE,'rubber','elbowL',True,.8)
    if kind=='bulwark':
        o=cmx(.060-v,v-(L-.022),.001); h=.026-.10*np.maximum(0,.095-v)-.045*np.maximum(0,abs(out)-.04)*(abs(out)<.11); f=shell(s,h,o,.005,.006); f=cutline(f,abs(back),.0016,.004); f=cutline(f,abs(v-.115),.0015,.003); f=mx(f,-mx(poly(out,v,[(-.020,.135),(.020,.135),(.020,.195),(-.020,.195)]),-(s-h+.006))); 
        for k_ in range(4): f=mn(f,mx(shell(s,h-.001,mx(abs(out)-.017,abs(v-.144-k_*.0145)-.0038),.001,.01)))
        add('bracer',g,f,two(PLATE,[(lambda P,N:(((P-fore.a)@fore.d)>L-.036),EDGE),(lambda P,N:mx(np.abs(wrap(chartu(fore,P),-np.pi/2*.07,.07))-.0205,np.abs(((P-fore.a)@fore.d)-.165)-.031)<0,STEELD)]),'shell','elbowL',True,1.3)
        el_=shell(s,.030-.14*np.maximum(0,abs(back)-.018),poly(back,v,[(-.030,-.050),(.030,-.050),(.046,-.01),(.040,.040),(-.040,.040),(-.046,-.01)]),.004,.006); el_=cutline(el_,abs(v+.005)); add('elbow',g,el_,STEELD,'paint','elbowL',True,.8)
    if kind=='meridian':
        tip=.050+.55*np.clip(abs(out),0,.11)*.55; o=mx(tip-v,v-(L-.030)+.25*np.clip(abs(out)-.03,0,.1),abs(out)-.098); h=.0145+.006*np.exp(-((v-.12)/.05)**2); f=shell(s,h,o,.002,.004); f=cutline(f,abs(abs(out)-.022)+(v>L-.06)+(v<.09)); add('bracer',g,f,PEARL,'shell','elbowL',True,1.2)
        t=shell(s,h+.002,abs(o+.003)-.003,.001,.004); add('bracertrim',g,t,GOLD,'gold','elbowL',True,1.); gl=mx(shell(s,h+.0012,mx(abs(out)-.0022,abs(v-.145)-.035),.0005,h-.001)); add('bracerglow',g,gl,GLOW,'screen','elbowL',True,.3)
def chartu(l,P): x=P-l.a; return np.arctan2(x@l.o,x@l.f)*l.R
def legs(kind):
    g=Box_((.01,.50,-.15),(.27,1.03,.20),.0023); s=g.coarse(cloth()); u,v,r=thigh(g); L=thigh.L; fo=wrap(u,-.030,.07)
    if kind=='guard':
        o=poly(fo,v,[(-.052,.10),(.040,.10),(.055,.13),(.046,L-.105),(.030,L-.085),(-.040,L-.085),(-.058,L-.115),(-.066,.14)]); h=.0205-.06*np.maximum(0,abs(fo)-.030); f=shell(s,h,o,.0035,.005); f=cutline(f,poly(fo,v,[(-.034,.135),(.022,.135),(.026,.20),(-.038,.20)])); f=cutline(f,abs(v-.235)); f=bolts(g,f,s,h,[(-.048,.118+.02),(.036,.118),(.03,L-.10),(-.04,L-.10)],(fo,v)); add('thigh',g,f,two(STEELP,[(lambda P,N:(np.abs(((P-thigh.a)@thigh.d)-.250)<.0085)&(depth(P)>.014),MARK)]),'paint','legL',True,1.2)
        st=mn(*[shell(s,.0085,abs(v-q)-.011,.001,.0) for q in(.155,.285)]); add('thighstraps',g,st,EDGE,'rubber','legL',True,.9)
    if kind=='bulwark':
        o=mx(.085+.0*u-v,v-(L-.075),-( -wrap(u,np.pi*.5*.07+.0,.07)*0+1)); side=wrap(u,np.pi/2*.07,.07); o=mx(.075+.35*np.maximum(0,.05-abs(side))-v,v-(L-.078)); h=.032-.05*np.maximum(0,.14-v)-.06*np.maximum(0,abs(fo)-.045)*(abs(fo)<.11); h=mn(h,.018+.25*abs(side)); f=shell(s,h,o,.005,.006); f=cutline(f,abs(abs(fo)-.046),.0014,.003); f=cutline(f,abs(v-.25),.0016,.0035); f=mx(f,-mx(poly(fo,v,[(-.026,.15),(.026,.15),(.020,.215),(-.020,.215)]),-(s-h+.004))); add('thigh',g,f,two(PLATE,[(lambda P,N:(((P-thigh.a)@thigh.d)>L-.095),EDGE)]),'shell','legL',True,1.5,)
        ho=wrap(u,-np.pi/2*.07,.07); tp=shell(s,.050-.12*np.maximum(0,abs(ho)-.03),poly(ho,v,[(-.045,-.045),(.045,-.045),(.060,.0),(.050,.105),(.025,.135),(-.025,.135),(-.050,.105),(-.060,.0)]),.005,.034); tp=cutline(tp,abs(v-.03)); add('tasset',g,tp,PLATE,'shell','legL',True,.9)
    if kind=='meridian':
        o=mx(.085+.55*np.clip(abs(wrap(u,-.05,.07)),0,.12)-v,v-(L-.085)-.35*np.clip(.05-abs(fo),0,.05),abs(wrap(u,-.05,.07))-.118); h=.0185+.008*np.exp(-((v-.20)/.08)**2); f=shell(s,h,o,.0025,.005); f=cutline(f,abs(wrap(u,-.05,.07)+.0+.3*(v-.2))+(v<.14)+(v>.33)); add('thigh',g,f,PEARL,'shell','legL',True,1.2); add('thightrim',g,shell(s,h+.0022,abs(o+.0035)-.0035,.001,.005),GOLD,'gold','legL',True,1.1)
    # knee
    g=Box_((.03,.42,-.02),(.24,.71,.22),.002); s=g.coarse(cloth()); u,v,r=thigh(g); w=v-L
    pts={'guard':[(-.036,-.070),(.036,-.070),(.050,-.030),(.046,.035),(.028,.072),(-.028,.072),(-.046,.035),(-.050,-.030)],'bulwark':[(-.046,-.085),(.046,-.085),(.060,-.03),(.056,.045),(.034,.082),(-.034,.082),(-.056,.045),(-.060,-.03)],'meridian':chaikin([(0,-.105),(.034,-.045),(.046,.0),(.034,.05),(0,.080),(-.034,.05),(-.046,0),(-.034,-.045)],2)}[kind]; o=poly(u,w,pts)
    hh={'guard':.027,'bulwark':.040,'meridian':.029}[kind]; h=hh+.008*np.clip(1-(w/.07)**2,0,1)-(.22 if kind!='meridian' else .0)*np.maximum(0,abs(u)-.022)-(8*u*u if kind=='meridian' else 0); f=shell(s,h,o,.004,.006)
    if kind=='guard': f=cutline(f,abs(w-.040)); f=cutline(f,abs(w+.038)); f=bolts(g,f,s,h,[(0,-.054),(0,.055)],(u,w))
    if kind=='bulwark': f=cutline(f,abs(w+.045),.0016,.004); f=mx(f,-mx(poly(u,w,[(-.018,-.02),(.018,-.02),(.014,.03),(-.014,.03)]),-(s-h+.005)))
    if kind=='meridian': f=cutline(f,abs(o+.012))
    add('knee',g,f,{'guard':STEELP,'bulwark':PLATE,'meridian':PEARL}[kind],{'guard':'paint','bulwark':'shell','meridian':'shell'}[kind],'knee',True,1.)
    if kind=='meridian': add('kneetrim',g,shell(s,h+.0018,abs(o+.0035)-.0032,.001,h-.008),GOLD,'gold','knee',True,1.)
    b=shell(s,.0125,poly(u,w,[(a*1.12,c*1.10) for a,c in pts]),.003,-.002); b=mn(b,*[shell(s,.0085,abs(w-q)-.0115,.001,-.002) for q in(-.045,.048)]); add('kneepad',g,b,EDGE,'rubber','cloth',True,.9)
    # shin, over the boot
    g=Box_((.03,.06,-.12),(.25,.56,.20),.0023); s=legs_field(g); u,v,r=shin(g); L=shin.L; back=wrap(u,np.pi*.07,.07)
    if kind=='guard':
        o=poly(u,v,[(-.036,.085),(.036,.085),(.058,.12),(.050,L-.10),(.036,L-.065),(-.036,L-.065),(-.050,L-.10),(-.058,.12)]); h=.0195-.10*np.maximum(0,abs(u)-.020)+.004*np.clip(1-abs(u)/.012,0,1); f=shell(s,h,o,.0035,.004); f=cutline(f,abs(v-.17)); f=cutline(f,abs(v-.30)); f=bolts(g,f,s,h,[(-.036,.135),(.036,.135),(-.032,L-.11),(.032,L-.11)],(u,v)); add('shin',g,f,STEELP,'paint','kneeL',True,1.2); add('shinstraps',g,mn(*[shell(s,.0065,abs(v-q)-.011,.001,-.001) for q in(.145,.255)]),EDGE,'rubber','kneeL',True,.9)
    if kind=='bulwark':
        o=mx(.070+.25*np.clip(abs(u)-.02,0,.1)-v,v-(L-.055)); h=.030-.06*np.maximum(0,abs(u)-.03)*(abs(u)<.12)+.006*np.clip(1-abs(u)/.014,0,1); f=shell(s,h,o,.005,.005); f=cutline(f,abs(back),.0016,.004); f=cutline(f,abs(abs(u)-.050),.0014,.003); f=cutline(f,abs(v-.27),.0016,.0035); 
        for k_ in range(4): f=mx(f,-mx(abs(abs(u)-.075)-.014,abs(v-.14-k_*.012)-.003,-(s-h+.005)))
        add('shin',g,f,two(PLATE,[(lambda P,N:(((P-shin.a)@shin.d)>L-.085),EDGE),]),'shell','kneeL',True,1.5)
    if kind=='meridian':
        o=mx(.070+.9*np.clip(abs(u)-.0,0,.06)*.5-v,v-(L-.055)-.2*np.clip(.05-abs(u),0,.05),abs(u)-.135); h=.0165+.008*np.exp(-((v-.16)/.07)**2)+.006*np.clip(1-abs(u)/.02,0,1); f=shell(s,h,o,.0025,.004); f=cutline(f,abs(abs(u)-.045-.1*(v-.2))+(v<.12)+(v>.33)); add('shin',g,f,PEARL,'shell','kneeL',True,1.3); add('shintrim',g,shell(s,h+.002,abs(o+.0035)-.0035,.001,.004),GOLD,'gold','kneeL',True,1.1)
def _w(d,P): return d
def make(kind):
    global W; W=kind; PARTS.clear(); slot(1);helm(kind);slot(2);chest(kind);slot(3);arms(kind);slot(4);legs(kind); return PARTS
if __name__=='__main__':
    import pickle; k=sys.argv[1]; ps=make(k); pickle.dump(ps,open(f'parts_{k}.pkl','wb')); print(k,' '.join(f"{p['name']}:{len(p['F'])}" for p in ps))
