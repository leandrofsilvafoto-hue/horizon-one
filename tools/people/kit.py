# The hard parts of the plain suit.
import numpy as np,pickle
from sdf import *
from cover import V as BV,F as BF,J,fore,upper,thigh,shin
from cloth import sub
import functools
@functools.lru_cache(None)
def cloth(): X,FC,S,L,C=pickle.load(open('cloth.pkl','rb')); return Surf(S,FC)
@functools.lru_cache(None)
def skin(): P,Q=sub(BV,BF,1); return Surf(P.copy(),Q,k=8)
WHITE,PALE,GRAPH,BLACK,STEEL,ORANGE,GREY,SOLE=[tuple(int(h[i:i+2],16)/255 for i in(0,2,4)) for h in('d2d6d8','b4babd','2b3035','15181b','8b9299','d2561f','6b737a','1d2023')]
# finish: metal, roughness, glow
MAT={'shell':(.05,.42,0),'rubber':(0,.72,0),'steel':(.9,.34,0),'dark':(.35,.5,0),'visor':(1,.07,0),'lamp':(0,.5,1),'screen':(0,.3,.5),'fabric':(0,.88,0),'gold':(1,.24,0),'goldvisor':(1,.08,0),'paint':(.25,.42,0),'satin':(.6,.4,0)}
PARTS=[]
def part(name,g,f,paint,mat,bone,twin=False,keep=1.):
    V,F,N=mesh(g,f); paint=np.clip(paint(V,N) if callable(paint) else np.tile(paint,(len(V),1)),0,1).astype(np.float32); PARTS.append(dict(name=name,V=V,F=F,N=N,paint=paint,mat=mat,bone=bone,twin=twin,keep=keep)); return V
h=.0022
L_=lambda s:s # left side
def strapbox(g,c,half,ch=.003,R=None): return box(g,c,half,ch,R)
HC=np.array([0,1.744,.022])
def sphere_chart(g,c=HC):
    x,y,z=g.x-c[0],g.y-c[1],g.z-c[2]; return np.degrees(np.arctan2(x,z)),np.degrees(np.arctan2(y,np.sqrt(x*x+z*z)))
def chaikin(p,n=2):
    p=np.array(p,float)
    for _ in range(n): q=np.roll(p,-1,0); p=np.stack([p*.78+q*.22,p*.22+q*.78],1).reshape(-1,2)
    return [tuple(a) for a in p]
VIS=[(-72,20),(-56,37),(-22,43),(22,43),(56,37),(72,20),(74,-4),(58,-24),(30,-35),(-30,-35),(-58,-24),(-74,-4)]; VIS=chaikin(VIS)
def shell_out(g,o=0):
    """Outside of the helmet: a skull, a jaw, and a flat-sided crown."""
    a=ell(g,HC+[0,.006,-.014],(.132+o,.150+o,.158+o),p=2.25); b=ell(g,HC+[0,-.075,.022],(.112+o,.078+o,.128+o),p=2.4)
    return smn(a,b,.035)
def helmet():
    g=Box_((-.175,1.57,-.18),(.175,1.945,.22),.002)
    o=shell_out(g); az,el=sphere_chart(g); v=poly(az,el,VIS)*.0026 # about metres
    neck=cyl(g,(0,1.5,.005),(0,1.655,.012),.112,.004)
    # a raised lip round the opening, a spine over the top, seams
    lip=np.clip(1-abs(v-.007)/.0075,0,1); o2=o-.0045*np.clip(lip*2.2,0,1)
    spine=poly(g.x,-g.z,[(-.021,-.115),(.021,-.115),(.026,.05),(.017,.16),(-.017,.16),(-.026,.05)]); o2=o2-.005*np.clip(.5-spine/.003,0,1)*(g.y>1.79)
    seam=mn(abs(v-.022),abs(np.abs(az)-104)*.0026+(el<-20)*.1); o2=o2+.0022*np.clip(1.4-seam/.0014,0,1)
    jaw=abs(el+45)*.0026+(np.abs(az)>62)*.1; o2=o2+.0022*np.clip(1.4-jaw/.0014,0,1)
    for s in(-1,1):
        for k in range(4): 
            ve=poly(az,el,[(s*(9+k*5),-56),(s*(11.6+k*5),-56),(s*(12.6+k*5),-47.5),(s*(10+k*5),-47.5)])*.0026; o2=mx(o2,-mx(ve,-(o+.006)))
    shell=mx(o2,-(o+.011)); shell=cmx(shell,-(v-.0005),.002); shell=mx(shell,-neck)
    def paint(P,N):
        x,y,z=(P-HC).T; c=np.tile(WHITE,(len(P),1)); az=np.degrees(np.arctan2(x,z));el=np.degrees(np.arctan2(y,np.hypot(x,z)))
        vv=poly(az,el,VIS)*.0026; c[vv<.0145]=GRAPH; c[(np.abs(x)<.019)&(y>.06)&(z<.10)]=GREY; c[(np.abs(x)<.006)&(y>.06)&(z<.10)]=ORANGE
        c[(el<-44.5)&(np.abs(az)<62)]=GRAPH; c[((P-HC)*N).sum(1)<.02]=GRAPH
        return c
    part('shell',g,shell,paint,'shell','head',keep=1.5)
    sg=Box_((-.14,1.565,-.13),(.14,1.69,.15),.002); k=cyl(sg,(0,1.578,.006),(0,1.655,.012),.1085,.004); k=k+.002*np.cos((sg.y-.1*sg.z)/.0125*2*np.pi)*(sg.y<1.64); k=mn(k,cmx(cyl(sg,(0,1.622,.01),(0,1.645,.012),.1175,.003),-10+0*k,.001)); part('seal',sg,mx(k,-cyl(sg,(0,1.5,0),(0,1.7,.01),.09)),GRAPH,'rubber','head')
    vis=ell(g,HC+[0,.004,.012],(.122,.138,.1415),p=2.1); part('visor',g,mx(vis,v-.006,-(g.z-HC[2]-.02)),BLACK,'visor','head')
    # ear pods with a dial, a lamp above, an aerial
    g=Box_((.085,1.66,-.12),(.18,1.90,.10),.0016); c=np.array([.131,1.744,-.006]); ax=nrm((1,.02,.05))
    pod=cyl(g,c-ax*.03,c+ax*.0135,.041,.004); pod=mx(pod,-cyl(g,c+ax*.009,c+ax*.03,.029,.0015)); pod=mn(pod,cyl(g,c,c+ax*.0125,.0215,.002)); pod=mx(pod,-box(g,c+ax*.0135,(.003,.0155,.0022),.0005))
    arm=box(g,c+[-.006,.053,.018],(.014,.035,.021),.004,rotm(0,0,9)); pod=mn(pod,arm); pod=mx(pod,-box(g,c+[.0065,.06,.018],(.004,.018,.012),.001,rotm(0,0,9)))
    pod=mn(pod,box(g,c+[.0,-.055,-.01],(.01,.022,.014),.003,rotm(0,0,-10)))
    part('pod',g,pod,GRAPH,'dark','head',True)
    g=Box_((.10,1.78,-.02),(.17,1.84,.065),.0016); part('headlamp',g,mn(box(g,(.1265,1.803,.034),(.011,.0135,.006),.002),box(g,(.1265,1.803,.0205),(.0045,.004,.02),.001)),(1,1,1),'lamp','head',True)
def neck():
    g=Box_((-.16,1.50,-.16),(.16,1.645,.17),.002); a=np.array([0,1.565,.004]); d=nrm((0,1,.10))
    f=cyl(g,a,a+d*.018,.136,.004); f=mn(f,cyl(g,a+d*.018,a+d*.032,.124,.003)); f=mn(f,cyl(g,a-d*.03,a,.126,.003,))
    for k in range(12):
        t=k*np.pi/6+.26; p=a+d*.009+np.array([np.sin(t)*.134,-np.cos(t)*.0134,np.cos(t)*.134]); f=mn(f,cyl(g,p-nrm(p-a)*.01,p+nrm(p-a)*.0075,.0075,.002))
    f=mx(f,-cyl(g,a-d*.1,a+d*.1,.104,.002)); part('neckring',g,f,STEEL,'steel','chest')
    # soft collar under it
    g=Box_((-.2,1.46,-.16),(.2,1.58,.17),.003); s=g.coarse(cloth()); col=cyl(g,a-d*.085,a-d*.006,.150,.01,.134); part('collar',g,mx(smx(col,-(s+.02),.01),-cyl(g,a-d*.12,a+d*.1,.104,.002)),GRAPH,'rubber','chest')
def chest():
    g=Box_((-.005,1.14,-.13),(.2,1.58,.21),.002); s=g.coarse(cloth())
    # shoulder straps: webbing with a raised middle and stitching
    cx=.088+.012*np.clip((g.y-1.36)/.15,0,1); d=abs(g.x-cx)-.0235; th=.0062+.0018*np.clip(3-abs(abs(g.x-cx)-.0195)/.001,0,1)-.0012*(abs(g.x-cx)<.017)
    st=cmx(mx(s-th,-s-.004),d,.0015); st=mx(st,1.255-g.y)
    def paint(P,N):
        c=np.tile(GRAPH,(len(P),1)).astype(float); x=np.abs(P[:,0]); cx=.088+.012*np.clip((P[:,1]-1.36)/.15,0,1); q=np.abs(np.abs(x-cx)-.0195)<.0012; c[q]=np.array(GREY)*1.2; return c
    part('strap',g,st,paint,'fabric','chest',True)
    f=lambda y,x=.09: (lambda z:z)(0)
    def onface(x,y): # depth of the cloth there
        P=np.c_[np.full(200,x),np.full(200,y),np.linspace(.0,.25,200)]; v=cloth()(P); return P[np.argmax(v>0),2]
    def lean(x,y): return -np.degrees(np.arctan2(onface(x,y+.02)-onface(x,y-.02),.04))
    for nm,y,hh in(('buckle',1.455,.0175),('buckle2',1.285,.015)):
        z=onface(.095,y); R=rotm(lean(.095,y),12,0); g=Box_((.05,y-.04,z-.03),(.145,y+.04,z+.045),.0014)
        b=box(g,(.094,y,z+.007),(.031,hh,.0075),.003,R); b=mx(b,-box(g,(.094,y,z+.0155),(.019,hh-.006,.003),.001,R)); b=mn(b,box(g,(.094,y,z+.012),(.006,hh-.004,.004),.001,R)); part(nm,g,b,STEEL,'satin','chest',True)
    # the unit on the chest
    z=onface(0,1.37); R=rotm(lean(0,1.37),0,0); g=Box_((-.125,1.27,z-.05),(.125,1.47,z+.085),.0018); c=np.array([0,1.37,z+.021])
    at=lambda x,y,zz:c+R@np.array([x,y,zz])
    b=box(g,c,(.094,.062,.026),.008,R); b=mn(b,box(g,at(0,-.066,-.006),(.06,.014,.016),.004,R)); b=mn(b,box(g,at(0,.008,-.014),(.108,.03,.012),.004,R))
    b=mx(b,-box(g,at(-.036,.018,.0275),(.044,.029,.004),.0015,R))
    b=mx(b,-mx(box(g,at(0,-.0245,.027),(.088,.0008,.003),.0002,R)))
    for x in(.034,.066): b=mn(b,cyl(g,at(x,.022,.02),at(x,.022,.036),.0125,.002)); b=mx(b,-box(g,at(x,.022,.037),(.0012,.01,.003),.0003,R))
    for k in range(5): b=mn(b,box(g,at(-.07+k*.0215,-.042,.027),(.0075,.0075,.0035),.0012,R))
    b=mn(b,cyl(g,at(.062,-.042,.02),at(.062,-.042,.031),.0155,.002)); b=mx(b,-cyl(g,at(.062,-.042,.0275),at(.062,-.042,.04),.0115,.001))
    for sx in(-1,1): 
        for sy in(-1,1): b=mn(b,cyl(g,at(sx*.0855,sy*.0535,.02),at(sx*.0855,sy*.0535,.0278),.0042,.001))
    def paint(P,N):
        q=(P-c)@R; c_=np.tile(PALE,(len(P),1)).astype(float)*1.06; x,y,zz=q.T; c_[zz<-.006]=GRAPH; c_[(np.abs(x+.036)<.0445)&(np.abs(y-.018)<.0295)&(zz<.0262)&(zz>.01)]=BLACK
        c_[(y<-.034)&(y>-.05)&(x<.03)&(zz>.0275)]=GRAPH; m=(np.abs(x+.07)<.0078)&(np.abs(y+.042)<.0078)&(zz>.0275); c_[m]=ORANGE; c_[(np.hypot(x-.062,y+.042)<.0158)&(zz>.0265)]=STEEL
        for X in(.034,.066): c_[(np.hypot(x-X,y-.022)<.0128)&(zz>.0265)]=GRAPH
        return np.minimum(c_,1)
    part('unit',g,b,paint,'shell','chest',keep=1.3)
    gg=Box_((-.09,1.35,z+.01),(.02,1.43,z+.07),.0016); part('unitscreen',gg,box(gg,at(-.036,.018,.0225),(.040,.025,.0025),.0005,R),(.35,.72,.85),'screen','chest')
    # hoses from the pack, under the arms, to the unit
    g=Box_((.07,1.2,-.16),(.235,1.42,z+.06),.0022); s=g.coarse(cloth())
    pts=[(.09,1.352,z+.008),(.125,1.33,z-.004),(.160,1.305,z-.05)]
    for a_ in(35,0,-35): 
        t=np.radians(a_); pts.append((.0+.196*np.cos(t)*1.0,1.29,.035+.10*np.sin(t)*1.0+.0))
    pts.append((.13,1.29,-.12)); P=np.array(pts); import scipy.interpolate as si; cs=si.CubicSpline(np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))],P); T=np.linspace(0,cs.x[-1],60); Q=cs(T)
    d=np.full(g.x.shape,9.,np.float32); arc=np.zeros(g.x.shape,np.float32)
    for i in range(59):
        k=cap(g,Q[i],Q[i+1],.0108); m=k<d; e=Q[i+1]-Q[i]; x,y,zz=loc(g,Q[i]); t=np.clip((x*e[0]+y*e[1]+zz*e[2])/(e@e),0,1); arc[m]=(T[i]+t*(T[i+1]-T[i]))[m]; d=np.minimum(d,k)
    d=d-.0016*np.cos(arc/.0075*2*np.pi)
    part('hose',g,d,GRAPH,'rubber','chest',True)
def pack():
    g=Box_((-.19,1.10,-.33),(.19,1.64,-.04),.0024); s=g.coarse(cloth()); c=np.array([0,1.375,-.17])
    zz=-g.z; 
    outline=poly(g.x,g.y,[(-.155,1.20),(-.13,1.165),(.13,1.165),(.155,1.20),(.155,1.50),(.115,1.585),(-.115,1.585),(-.155,1.50)])
    depth=.238-.05*np.clip((g.y-1.50)/.09,0,1)-.03*np.clip((1.22-g.y)/.06,0,1)
    b=cmx(outline,zz-depth,.011); b=mx(b,-(zz-.085)); b=mx(b,-(s-.004))
    # panels cut into the back: a door above, a vented frame under it
    door=poly(g.x,g.y,[(-.105,1.36),(.105,1.36),(.105,1.49),(.085,1.545),(-.085,1.545),(-.105,1.49)]); b=b+.004*np.clip(1.5-abs(door)/.0018,0,1)*(zz>.15)
    rec=box(g,(0,1.27,-.245),(.10,.056,.016),.004); b=mx(b,-rec)
    for k in range(7): b=mn(b,box(g,(0,1.227+k*.0145,-.226),(.096,.0042,.009),.001,rotm(-28,0,0)))
    for sx in(-1,1): 
        b=mn(b,cyl(g,(sx*.092,1.40,-.235),(sx*.092,1.40,-.2425),.007,.0015)); b=mn(b,cyl(g,(sx*.092,1.48,-.235),(sx*.092,1.48,-.2425),.007,.0015))
        b=mx(b,-box(g,(sx*.155,1.33,-.165),(.005,.11,.034),.002))
    # a handle on top
    hd=mn(cap(g,(-.05,1.57,-.165),(-.05,1.612,-.165),.0075),cap(g,(.05,1.57,-.165),(.05,1.612,-.165),.0075),cap(g,(-.05,1.612,-.165),(.05,1.612,-.165),.0085)); 
    def paint(P,N):
        x,y,z=P.T; c=np.tile(WHITE,(len(P),1)).astype(float); c[(np.abs(x)<.101)&(np.abs(y-1.27)<.057)&(z>-.2375)&(z<-.2)]=GRAPH
        d=poly(x,y,[(-.105,1.36),(.105,1.36),(.105,1.49),(.085,1.545),(-.085,1.545),(-.105,1.49)]); c[(y<1.205)|(z>-.118)]=GRAPH; c[(np.abs(y-1.342)<.004)&(np.abs(x)<.14)&(z<-.2)]=ORANGE; c[y>1.5905]=GRAPH; return c
    part('pack',g,mn(b,hd),paint,'shell','chest',keep=1.2)
    g=Box_((.13,1.18,-.215),(.215,1.53,-.10),.002); bt=cap(g,(.168,1.235,-.16),(.168,1.455,-.16),.0315); bt=mn(bt,cyl(g,(.168,1.47,-.16),(.168,1.508,-.16),.0135,.002)); bt=mn(bt,cyl(g,(.168,1.492,-.16),(.168,1.502,-.16),.0185,.002)); part('bottle',g,bt,STEEL,'satin','chest',True)
    g=Box_((.12,1.24,-.215),(.215,1.46,-.10),.002); bd=None
    for y in(1.275,1.41):
        q=mx(cyl(g,(.168,y-.011,-.16),(.168,y+.011,-.16),.0352,.0015),-cyl(g,(.168,y-.1,-.16),(.168,y+.1,-.16),.031,.001)); q=mn(q,box(g,(.145,y,-.16),(.016,.011,.02),.002),box(g,(.2035,y,-.16),(.005,.0085,.012),.0015)); bd=q if bd is None else mn(bd,q)
    part('clamps',g,bd,GRAPH,'dark','chest',True)
def belt():
    g=Box_((-.24,1.03,-.16),(.24,1.14,.20),.0024); s=g.coarse(cloth()); y=g.y-1.085
    b=cmx(mx(s-.0085,-s-.005),abs(y)-.0265,.002); b=b-.0014*np.clip(3-abs(abs(y)-.0225)/.001,0,1); b=mx(b,abs(g.x)-.235)
    part('belt',g,b,GRAPH,'fabric','hips')
    def face(x,z0,out): # point of the cloth along a direction
        out=nrm(out); P=np.array([x,1.075,z0])+np.linspace(0,.2,300)[:,None]*out; return P[np.argmax(cloth()(P)>0)]
    c=face(0,.05,(0,0,1)); g=Box_(c-[.05,.04,.02],c+[.05,.05,.04],.0014); b=box(g,c+[0,.01,.0105],(.036,.0245,.0075),.0035); b=mx(b,-box(g,c+[0,.01,.0185],(.025,.0145,.003),.001)); b=mn(b,box(g,c+[0,.01,.0145],(.0115,.0165,.0055),.002)); part('bucklemain',g,b,STEEL,'steel','hips')
    for i,(ang,w_,h_,d_) in enumerate(((38,.032,.046,.018),(78,.040,.056,.023),(128,.034,.044,.018))):
        t=np.radians(ang); o=np.array([np.sin(t),0,np.cos(t)]); p=face(0,.03,o); p[1]=1.058; n=cloth(); e=.01; gr=np.array([n((p+d)[None])[0]-n((p-d)[None])[0] for d in np.eye(3)*e]); gr[1]=0; o=nrm(gr)
        az=np.degrees(np.arctan2(o[0],o[2])); R=rotm(0,az,0); c=p+o*(d_+.006); ex=w_+d_+.02; g=Box_(c-ex,c+ex,.0018); at=lambda a,b_,e_:c+R@np.array([a,b_,e_])
        b=box(g,c,(w_,h_,d_),.006,R); fl=box(g,at(0,h_*.52,d_*.25),(w_+.003,h_*.42,d_*.9),.004,R); b=mn(b,fl); b=mn(b,box(g,at(0,h_*.16,d_*1.16),(.007,.0105,.002),.0008,R)); b=mn(b,box(g,at(0,h_*.9,-d_*.4),(w_*.7,h_*.35,d_*.5),.003,R))
        part(f'pouch{i}',g,b,(tuple(np.array(GREY)*1.05) if i!=1 else GRAPH),'fabric','hips',True)
def arms():
    # gloves: the hand itself, a little thicker, with plates on the back
    sk=skin(); kn=J['l-knuckle'];ha=J['l-hand'];el=J['l-elbow']; lo=np.array([.44,.79,-.09]);hi=np.array([.62,1.06,.16]); g=Box_(lo,hi,.0017); s=g.coarse(sk,.0045)
    d=nrm(kn-ha); u,v,r=fore(g); gl=s-.0036-.0012*np.exp(-((v-fore.L-.012)/.02)**2)
    along=(g.x-ha[0])*d[0]+(g.y-ha[1])*d[1]+(g.z-ha[2])*d[2]; 
    gl=gl+.0011*np.clip(1.3-abs(along-.112)/.0012,0,1)+.0011*np.clip(1.3-abs(along-.052)/.0012,0,1)
    gl=mx(gl,(fore.L-.02)-v)
    part('glove',g,gl,lambda P,N:np.where((((P-ha)@d)>.118)[:,None]&(((P-ha)@d)<.3)[:,None],np.array(GRAPH)*.8,np.array(GRAPH)*1.15),'rubber','handL',True,keep=1.1)
    # back of the hand
    out=nrm(np.cross(d,[0,0,1])); out=out if out[0]>0 else -out; side=nrm(np.cross(out,d)); R=np.stack([side,d,out],1); c=ha+d*.076+out*.0; x,y,z=loc(g,c,R)
    pl=poly(x,y,[(-.027,-.032),(.027,-.032),(.034,.022),(.026,.034),(-.028,.034),(-.035,.02)]); hp=cmx(mx(s-.0098,-(s-.001)),pl,.002); hp=mx(hp,-z); hp=hp+.0016*np.clip(1.4-abs(y-.016)/.001,0,1)
    part('handplate',g,hp,WHITE,'shell','handL',True)
    # knuckle guards
    fk=None
    for q in(-.026,-.0085,.009,.026):
        p=ha+d*.119+side*q; x,y,z=loc(g,p,R); k=mx(s-.0082,-(s-.001),abs(x)-.0072,abs(y)-.0095,-z); fk=k if fk is None else mn(fk,k)
    part('knuckles',g,fk,GREY,'rubber','handL',True)
    # the cuff: a hard ring, then a sleeve over the forearm
    L=fore.L; g=Box_((.37,.97,-.06),(.56,1.20,.12),.0019); u,v,r=fore(g); s=g.coarse(cloth()); sk_=g.coarse(sk)
    rad=.047-.0*v; q=np.sqrt(((g.x-fore.a[0]-fore.d[0]*v))**2+((g.y-fore.a[1]-fore.d[1]*v))**2+((g.z-fore.a[2]-fore.d[2]*v)/1.0)**2)
    # follows the arm, but rounder
    base=.5*(s-.0)+.5*(q-.0435+.00*v)
    prof=np.interp(v,[.145,.150,.16,L-.055,L-.045],[.0045,.0075,.0085,.007,.005]); cu=cmx(base-prof,mx(.147-v,v-(L-.046)),.003); cu=cu+.0016*np.clip(1.4-abs(v-.166)/.001,0,1); cu=mx(cu,-(base+.010)); cu=mn(cu,mx(base-.004,abs(v-(L-.040))-.006))
    def pc(P,N):
        vv=(P-fore.a)@fore.d; c=np.tile(PALE,(len(P),1)).astype(float); c[(vv<.166)|(vv>L-.0455)]=GRAPH; return c
    part('cuff',g,cu,pc,'fabric','elbowL',True)
    rg=cmx(base-.0125,abs(v-(L-.036))-.0085,.0025); rg=mx(rg,-(base+.008)); rg=mn(rg,mx(cmx(base-.009,abs(v-(L-.022))-.007,.002),-(base+.008)))
    for k in range(6): 
        t=k*np.pi/3; rg=mx(rg,-(mx(abs(u-t*fore.R+(np.pi*fore.R*2 if t>np.pi else 0))-.006,abs(v-(L-.036))-.003,-(base-.0105))))
    part('cuffring',g,rg,STEEL,'steel','elbowL',True)
    # the computer on the left forearm
    o=nrm(np.cross(fore.d,[0,0,1])); o=o if o[0]>0 else -o; side=nrm(np.cross(o,fore.d)); R=np.stack([side,fore.d,o],1); m=fore.a+fore.d*.185; P=m+np.linspace(0,.12,200)[:,None]*o; p=P[np.argmax(cloth()(P)>0)]; c=p+o*.016
    g=Box_(c-.075,c+.075,.0016); at=lambda a,b_,e_:c+R@np.array([a,b_,e_]); b=box(g,c,(.031,.045,.0125),.0045,R); b=mx(b,-box(g,at(0,-.008,.0125),(.024,.028,.002),.0008,R)); 
    for k in range(3): b=mn(b,box(g,at(-.016+k*.016,.033,.0125),(.0052,.0045,.0025),.001,R))
    b=mn(b,box(g,at(0,0,-.012),(.036,.03,.008),.003,R)); part('wrist',g,b,GRAPH,'dark','elbowL',False)
    part('wristscreen',g,box(g,at(0,-.008,.0095),(.0215,.0255,.002),.0004,R),(.35,.72,.85),'screen','elbowL',False)
def legs():
    L=thigh.L; T=Limb(J['l-upper-leg'],J['l-knee']); g=Box_((.03,.45,-.1),(.24,.70,.18),.002); s=g.coarse(cloth()); u,v,r=T(g); w=v-L
    # knee: a pad of three plates on a dark base, two straps
    base=poly(u,w,[(-.056,-.06),(-.04,-.078),(.04,-.078),(.056,-.06),(.060,.03),(.042,.078),(-.042,.078),(-.060,.03)]); b=cmx(mx(s-.0135,-(s+.003)),base,.004)
    for y,wd in((-.048,.02),(.05,.0)): b=mn(b,mx(cmx(s-.0085,abs(w-y)-.0125,.002),-(s+.003)))
    part('kneebase',g,b,GRAPH,'rubber','kneeL',True)
    dome=.021+.010*np.clip(1-(w/.07)**2,0,1)-.10*np.maximum(0,abs(u)-.022)**1.0*.5
    p1=poly(u,w,[(-.034,-.034),(.034,-.034),(.044,-.008),(.034,.034),(.02,.044),(-.02,.044),(-.034,.034),(-.044,-.008)]); p2=poly(u,w,[(-.028,-.066),(.028,-.066),(.033,-.039),(-.033,-.039)]); p3=poly(u,w,[(-.019,.049),(.019,.049),(.03,.040),(.032,.05),(.022,.069),(-.022,.069),(-.032,.05),(-.03,.04)])
    f=mn(cmx(s-dome,p1,.0035),cmx(s-dome+.002,p2,.003),cmx(s-dome+.003,p3,.003)); f=mx(f,-(s-.008)); f=f+.0015*np.clip(1.4-abs(abs(u)-.017)/.001,0,1)*(abs(w)<.026)
    part('kneeplate',g,f,WHITE,'shell','kneeL',True)
    # pocket on the outside of the thigh
    g=Box_((.1,.66,-.09),(.27,.90,.12),.002); s=g.coarse(cloth()); u,v,r=T(g); uu=u+.115; q=poly(uu,v,[(-.052,.165),(.052,.165),(.052,.30),(.044,.312),(-.044,.312),(-.052,.30)]); b=cmx(mx(s-.017,-(s+.004)),q,.006)
    fl=poly(uu,v,[(-.056,.158),(.056,.158),(.056,.205),(.0,.220),(-.056,.205)]); b=mn(b,cmx(mx(s-.0215,-(s+.004)),fl,.003)); b=b+.0014*np.clip(1.3-abs(fl+.004)/.0009,0,1)+.0014*np.clip(1.3-abs(q+.005)/.0009,0,1)*(v>.22)
    part('pocket',g,b,lambda P,N:np.tile(PALE,(len(P),1)),'fabric','legL',True)
def boots():
    sk=skin(); an=J['l-ankle']; g=Box_((.05,-.004,-.13),(.235,.345,.27),.0022); s=g.coarse(sk,.005); cl=g.coarse(cloth()) if True else None
    T=Limb(J['l-knee'],J['l-ankle']); u,v,r=T(g); fx=an[0]+.004
    foot=smn(s-.0075,ell(g,(fx+.005,.052,.150),(.041,.035,.074),p=2.3),.025); foot=smn(foot,ell(g,(fx-.002,.065,-.045),(.041,.055,.045)),.03)
    shaft=cap(g,(an[0]-.004,.345,-.004),(an[0],.12,.0),.066,.051); leg=smn(foot,smn(shaft,cl-.006 if False else shaft,.01),.035)
    leg=mx(leg,g.y-.318,-(g.y-.026)); up=leg
    # seams and overlays
    toe=poly(g.z,g.y,[(.130,-.1),(.4,-.1),(.4,.2),(.118,.2),(.142,.09)]); toecap=mx(up-.004,toe,.03-g.y); heel=mx(up-.004,poly(g.z,g.y,[(-.2,0),(-.028,0),(-.022,.07),(-.04,.13),(-.2,.145)])); up=mn(up,cmx(up-.0035,mn(toe,heel),.002))
    for y,z_ in((.172,1),): 
        k=abs(g.y-y-.18*(g.z)*(.35))-.0145; up=mn(up,mx(leg-.0058-.0014*np.clip(3-abs(k+.003)/.0009,0,1),k))
    k=abs((g.y-.108)-(.075-g.z)*.62*1.0)-.013; up=mn(up,mx(leg-.006,k,-(g.z+.0),g.z-.13))
    up=mn(up,cmx(leg-.006,abs(g.y-.303)-.015,.005))
    ton=poly(u,g.y,[(-.021,.10),(.021,.10),(.027,.28),(-.027,.28)]); up=mx(up,-mx(ton,-(leg+.004),-g.z)); up=mn(up,mx(leg+.0005,ton,-g.z))
    for k in range(6):
        yy=.198+k*.0155; up=mn(up,mx(leg-.0035,abs(g.y-yy+.06*abs(u)*(1 if k%2 else -1))-.0028,abs(u)-.029,-g.z))
    up=up+.0016*np.clip(1.3-abs(abs(abs(u)-.155*1.0)-.0)/.001,0,1)
    up=mx(up,-(leg+.02))
    def paint(P,N):
        x,y,z=P.T; c=np.tile(PALE,(len(P),1)).astype(float)*1.05; t=poly(z,y,[(.130,-.1),(.4,-.1),(.4,.2),(.118,.2),(.142,.09)]); hh=poly(z,y,[(-.2,0),(-.028,0),(-.022,.07),(-.04,.13),(-.2,.145)]); c[(t<0)|(hh<0)]=GREY; c[y>.287]=GRAPH; uu=np.arctan2((P-T.a)@T.o,(P-T.a)@T.f)*T.R; c[(z>0)&(y>.17)&(poly(uu,y,[(-.028,.10),(.028,.10),(.030,.28),(-.030,.28)])<0)]=GRAPH
        for yy in(.172,): c[np.abs(y-yy-.18*z*.35)<.0150]=GRAPH
        c[(np.abs((y-.108)-(.075-z)*.62)<.0135)&(z>0)&(z<.13)]=GRAPH; c[y<.045]=GRAPH; return c
    part('boot',g,up,paint,'fabric','footL',True,keep=1.2)
    bk=None
    for y in(.172,):
        c=np.array([fx+.0+.061,y+.002,.01]); q=box(g,c,(.006,.0125,.014),.002); q=mx(q,-box(g,c+[.006,0,0],(.002,.006,.008),.0005)); bk=q if bk is None else mn(bk,q)
    part('bootbuckle',g,bk,STEEL,'satin','footL',True)
    # sole, with deep treads
    o=poly(g.x-fx,g.z,chaikin([(-.044,-.085),(-.020,-.105),(.022,-.105),(.046,-.085),(.047,-.01),(.049,.06),(.055,.13),(.051,.18),(.034,.219),(.0,.235),(-.030,.226),(-.046,.19),(-.049,.14),(-.050,.07),(-.043,.0)]),.002)
    top=.033+.010*np.clip((g.z-.16)/.08,0,1)**2; bot=.001+.0*g.z+.018*np.clip((g.z-.19)/.06,0,1)**2
    so=cmx(cmx(o,g.y-top,.003),bot-g.y,.003); arch=mx(abs(g.z-.0)-.022,g.y-.012); so=mx(so,-arch)
    for k in range(13):
        zc=-.088+k*.0265; so=mx(so,-mx(abs(g.z-zc)-.0042,g.y-(bot+.0105),-(o+.030)))
    so=so+.0015*np.clip(1.4-abs(g.y-.024)/.001,0,1); part('sole',g,so,SOLE,'rubber','footL',True)
ALL=dict(helmet=helmet,neck=neck,chest=chest,pack=pack,belt=belt,arms=arms,legs=legs,boots=boots)
if __name__=='__main__':
    import sys
    for n in sys.argv[1:]: ALL[n]()
    pickle.dump(PARTS,open('parts_'+sys.argv[1]+'.pkl','wb'))
    for p in PARTS: print(p['name'],len(p['F']),p['V'].min(0).round(3),p['V'].max(0).round(3))
