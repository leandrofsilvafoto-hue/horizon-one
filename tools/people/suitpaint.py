# Colours, seams and stitching on the fabric. P: places on the smooth suit.
import numpy as np
from cover import fore,upper,thigh,shin,J
from sdf import poly,line
from kit import WHITE,PALE,GRAPH,GREY,ORANGE
from PIL import Image,ImageDraw,ImageFont
import functools
class G:
    def __init__(s,P): s.x,s.y,s.z=np.abs(P[:,0]),P[:,1],P[:,2]
@functools.lru_cache(None)
def word(t,size=90,track=10):
    f=ImageFont.truetype('mich.ttf',size); w=sum(f.getlength(c)+track for c in t); im=Image.new('L',(int(w)+20,int(size*1.3)),0); d=ImageDraw.Draw(im); x=10
    for c in t: d.text((x,0),c,255,font=f); x+=f.getlength(c)+track
    a=np.array(im)/255.; ys=np.nonzero(a.max(1))[0]; xs=np.nonzero(a.max(0))[0]; return a[ys[0]:ys[-1]+1,xs[0]:xs[-1]+1]
def stamp(u,v,t,cx,cy,w):
    """How much ink of a word lies here. u to the reader's right, v up."""
    a=word(t); h=w*a.shape[0]/a.shape[1]; X=(u-cx+w/2)/w*(a.shape[1]-1);Y=(h/2-(v-cy))/h*(a.shape[0]-1); ok=(X>=0)&(Y>=0)&(X<=a.shape[1]-1)&(Y<=a.shape[0]-1); o=np.zeros(len(u)); o[ok]=a[np.rint(Y[ok]).astype(int),np.rint(X[ok]).astype(int)]; return o
def fabric(P):
    """Returns colour, and height in metres."""
    g=G(P); n=len(P); c=np.tile(WHITE,(n,1)).astype(float); H=np.zeros(n); right=P[:,0]<0
    arm=np.clip((g.x-.215)/.01,0,1)*(g.y<1.5)>0.5; au,av,_=upper(g); fu,fv,_=fore(g); tu,tv,_=thigh(g); su,sv,_=shin(g)
    arm=arm&(av>.045); leg=(g.y<1.03)&~(g.x>.25); tor=~arm&~leg
    th=np.degrees(np.arctan2(g.x,P[:,2]-.03)); tx=np.where(np.abs(P[:,0])>0,0,0)
    BIG=9.
    def region(d,where,col,rib=0,coord=None,seam=True):
        nonlocal H
        d=np.where(where,d,BIG); m=d<0; c[m]=col
        if rib: H[m]+=.0011*np.cos(coord[m]/rib*2*np.pi)*np.clip(-d[m]/.004,0,1)
        if seam: stitch(d)
    def stitch(d,coord=None):
        nonlocal H
        H-=.0011*np.clip(1.5-np.abs(d)/.0011,0,1); H+=.0007*np.clip(1-np.abs(np.abs(d)-.005)/.0022,0,1)
    # yoke over the shoulders
    yo=np.where(g.y>1.3,1.475+.03*np.clip((g.x-.1)/.1,0,1)-g.y,BIG); region(yo,tor|(arm&(av<.10)),PALE)
    # sides of the chest
    region(poly(th*.0026,g.y,[(.187,1.12),(.281,1.12),(.265,1.30),(.26,1.44),(.215,1.44),(.20,1.30)]),tor&(g.y>1.1),GRAPH,.0095,g.y)
    # inside of the elbow, and a patch on its point
    ev=np.where(fv>0,fv,av-upper.L); eu=np.where(fv>0,fu,au)
    region(poly(np.abs(eu-.05),ev,[(-.1,-.055),(.036,-.055),(.052,0),(.036,.055),(-.1,.055)]),arm,GRAPH,.0095,ev)
    bu=np.where(eu>0,eu-np.pi*.07,eu+np.pi*.07)+.045; region(poly(bu,ev,[(-.036,-.065),(.036,-.065),(.044,0),(.036,.07),(-.036,.07),(-.044,0)]),arm,PALE)
    stitch(np.where(arm&(ev<.14),np.where(np.abs(ev)>.07,bu+.0,BIG),BIG))
    # ring round the upper arm
    k=np.abs(av-.172)-.0085; c[arm&(k<0)]=ORANGE; stitch(np.where(arm,k-.002,BIG)); k=np.abs(av-.190)-.0032; c[arm&(k<0)]=GRAPH
    # thigh: ring, inner panel, outer seam
    k=np.abs(tv-.345)-.0085; lg=leg&(tv<thigh.L-.02); c[lg&(k<0)]=ORANGE; k=np.abs(tv-.363)-.0032; c[lg&(k<0)]=GRAPH
    region(poly(tu-.10,tv,[(-.045,-.2),(.06,-.2),(.04,.10),(.022,.28),(-.022,.28),(-.035,.10)]),leg&(tv<.3),GREY)
    stitch(np.where(lg&(tv>.0),tu+.115,BIG)); stitch(np.where(leg&(tv>thigh.L+.08),su+.115,BIG))
    # back of the knee
    kv=tv-thigh.L; bk=np.where(tu>0,tu-np.pi*.07,tu+np.pi*.07)
    region(poly(np.abs(bk),kv,[(-.1,-.07),(.045,-.07),(.065,0),(.045,.075),(-.1,.075)]),leg,GRAPH,.011,kv)
    region(poly(np.abs(tu),kv,[(-.1,-.12),(.060,-.12),(.072,0),(.052,.13),(-.1,.13)]),leg,PALE)
    # down the front, and round the waist
    stitch(np.where(tor&(P[:,2]>0)&(g.y<1.5),np.abs(P[:,0])-.0045,BIG)); stitch(np.where(tor&(g.y<1.5),g.y-1.155,BIG)); stitch(np.where(tor&(P[:,2]<0),g.y-1.43,BIG))
    # name on the chest, badge on the shoulder
    f=tor&(P[:,2]>.05); t=stamp(P[:,0],P[:,1],'HELIX',.158,1.43,.072)*f; c=c*(1-t[:,None])+np.array(GRAPH)*t[:,None]
    o=arm&right; d=np.hypot(au+.075,(av-.115))-.026; d=np.where(arm,d,BIG); m=d<0; c[m]=GRAPH; c[np.abs(d+.0015)<.0012]=ORANGE; H+=.0008*np.clip(-d/.0015,0,1)
    s_=np.where(right,1,-1)*(au+.075); t=stamp(s_,-(av-.115),'H',0,0,.024)*m; c=c*(1-t[:,None])+np.array(WHITE)*t[:,None]
    return np.clip(c,0,1),H
