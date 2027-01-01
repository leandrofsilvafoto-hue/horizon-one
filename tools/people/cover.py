# What is strapped over the fabric. Shared by the cloth, which is pressed flat under it, and the shapes.
import numpy as np, pickle
from sdf import Limb
V,F,J,w=pickle.load(open('body.pkl','rb'))
fore=Limb(J['l-elbow'],J['l-hand']); upper=Limb(J['l-shoulder'],J['l-elbow']); thigh=Limb(J['l-upper-leg'],J['l-knee']); shin=Limb(J['l-knee'],J['l-ankle'])
class G:
    def __init__(s,P): s.x,s.y,s.z=np.abs(P[:,0]),P[:,1],P[:,2]
def flat(P):
    """1 where something presses the cloth against the body."""
    g=G(P); out=np.zeros(len(P)); arm=(g.x>.22)&(g.y<1.5); leg=g.y<.98
    st=lambda d,soft=.012:np.clip(1-d/soft,0,1)
    u,v,r=fore(g); out=np.maximum(out,st(.150-v)*arm)            # glove cuff
    u,v,r=upper(g); 
    u,v,r=shin(g); L=shin.L; out=np.maximum(out,st((L-.235)-v)*leg)  # boot
    u,v,r=thigh(g); kn=np.maximum(abs(v-(thigh.L+.005))-.06,abs(u)-.065); out=np.maximum(out,st(kn)*leg); 
    for q in(-.045,.05): out=np.maximum(out,st(abs(v-thigh.L-q)-.011)*leg)
    out=np.maximum(out,st(abs(g.y-1.085)-.028)*(g.x<.25))         # belt
    c=(g.y>1.28)&(g.x<.17); out=np.maximum(out,st(np.maximum(abs(g.x-(.088+.0*(g.y-1.4)))-.026,1.27-g.y))*(g.y>1.2)) # straps
    out=np.maximum(out,st(np.maximum(np.maximum(g.x-.13,abs(g.y-1.37)-.07),-g.z))) # chest unit
    out=np.maximum(out,st(np.maximum(np.maximum(g.x-.16,abs(g.y-1.38)-.2),g.z+.02))) # pack
    return out
