# Human body in the game's space: metres, sole of the boot at 0, arms straight and 30 degrees out.
import numpy as np, pickle
from human import human
B15=['hips','waist','chest','head','armL','elbowL','handL','armR','elbowR','handR','legL','kneeL','footL','legR','kneeR','footR','gripL','tipL','gripR','tipR']
def rot(a,b):
    a=a/np.linalg.norm(a);b=b/np.linalg.norm(b);v=np.cross(a,b);c=a@b
    K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
def axis(ax,t):
    ax=ax/np.linalg.norm(ax);K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]);return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
def make():
    V,F,J,W=human(.5,tg=[('macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions',.45)])
    g=J['ground'][1]; s=.106; LIFT=.028
    f=lambda p:(p-[0,g,0])*s*[1,1,1]+[0,LIFT,0]
    V=f(V); J={k:f(v) for k,v in J.items()}
    n=len(V); w={k:np.zeros(n) for k in W}
    for k,l in W.items():
        for i,x in l: w[k][int(i)]=x
    tot=sum(w.values()); tot[tot==0]=1
    # pose each side
    for s_,k in (('l',1),('r',-1)):
        up=J[s_+'-shoulder'];el=J[s_+'-elbow'];ha=J[s_+'-hand']
        R1=rot(el-up,np.array([k*.5,-.866,-.02]))
        fore0=R1@(ha-el); R2=rot(fore0,np.array([k*.5,-.866,.1]))@R1
        el2=up+R1@(el-up); ha2=el2+R2@(ha-el)
        mv={f'upperarm_{s_}':(R1,up,up),f'lowerarm_{s_}':(R2,el,el2)}
        # hand follows the forearm, straightened a little; thumb forward, palm to the thigh
        f0=R2@(J[f'{s_}-finger-3-1']-ha); R3=rot(f0,np.array([k*.47,-.866,.12]))@R2
        th=R3@(J[f'{s_}-finger-2-1']-J[f'{s_}-finger-5-1']); ax=np.array([k*.5,-.866,.1]);ax/=np.linalg.norm(ax)
        th-=ax*(th@ax); want=np.array([0,0,1.])+np.array([-k*.25,0,0]); want-=ax*(want@ax)
        ang=np.arctan2(np.cross(th,want)@ax,th@want); print(s_,'twist',np.degrees(ang))
        R3=axis(ax,ang)@R3
        half=axis(ax,ang*.5)@R2; mv[f'lowerarm_{s_}']=(half,el,el2)
        mv[f'hand_{s_}']=(R3,ha,ha2)
        out=V.copy(); acc=np.zeros_like(V); arm=sum(w[b] for b in w if b in mv or (b.endswith('_'+s_) and b.split('_')[0] in('thumb','index','middle','ring','pinky')))
        fing={}
        for d,fi in enumerate(('thumb','index','middle','ring','pinky'),1):
            T=(R3,ha,ha2)
            A=T; names=[f'{fi}_0{q}_{s_}' for q in(1,2,3)]
            # curl about an axis across the palm
            across=R3@(J[f'{s_}-finger-2-1']-J[f'{s_}-finger-5-1']); across/=np.linalg.norm(across)
            R,p0,p1=A
            for q,nm in enumerate(names):
                j=J[f'{s_}-finger-{d}-{q+1}']; jp=p1+R@(j-p0)
                c=0 if fi=='thumb' else np.radians([8,16,10][q]+ (d-2)*2.5)
                R=axis(across,-c*k if True else c)@R; p0,p1=j,jp; fing[nm]=(R,p0,p1)
        for d_,nm in((2,'index'),(3,'middle'),(5,'pinky')):
            for q in(1,2): J[f'{s_}-{nm}{q}']=fing[f'{nm}_0{q}_{s_}'][2]
        mv.update(fing)
        for b,(R,a,c) in mv.items(): acc+=w[b][:,None]*(c+(V-a)@R.T)
        rest=tot-arm
        V=(acc+V*rest[:,None])/tot[:,None]
        for key in list(J):
            pass
        J[s_+'-elbow']=el2;J[s_+'-hand']=ha2;J[s_+'-knuckle']=ha2+R3@(J[f'{s_}-finger-3-1']-ha);J[s_+'-tip']=fing[f'middle_03_{s_}'][2]
        J[s_+'-tipend']=fing[f'middle_03_{s_}'][2]+fing[f'middle_03_{s_}'][0]@(J[f'{s_}-finger-3-4']-fing[f'middle_03_{s_}'][1])
    for s_,k in (('l',1),('r',-1)):
        hip=J[s_+'-upper-leg']; an=J[s_+'-ankle']; kn=J[s_+'-knee']
        want=hip+[k*.022,an[1]-hip[1],an[2]-hip[2]]; R=rot(an-hip,want-hip); a2=hip+R@(an-hip)
        # toes a little outwards only
        Rf=axis(np.array([0,1.,0]),-k*np.radians(0))
        out=np.zeros_like(V); wl=w['thigh_'+s_]+w['calf_'+s_]; wf=w['foot_'+s_]+w['ball_'+s_]
        V=V*((tot-wl-wf)/tot)[:,None]+(hip+(V-hip)@R.T)*(wl/tot)[:,None]+(a2+(V-an)@Rf.T)*(wf/tot)[:,None]
        for q in('-knee',): J[s_+q]=hip+R@(J[s_+q]-hip)
        J[s_+'-foot-2']=a2+J[s_+'-foot-2']-an; J[s_+'-foot-1']=a2+J[s_+'-foot-1']-an; J[s_+'-ankle']=a2
    w15=np.zeros((n,20)); idx={b:i for i,b in enumerate(B15)}
    for b,x in w.items():
        S='L' if b.endswith('_l') else 'R'; h=b.split('_')[0]
        t={'pelvis':'hips','Root':'hips','spine':'waist' if b!='spine_03' else 'chest','neck':'chest','head':'head','clavicle':'chest','upperarm':'arm'+S,'lowerarm':'elbow'+S,'hand':'hand'+S,'thigh':'leg'+S,'calf':'knee'+S,'foot':'foot'+S,'ball':'foot'+S}.get(h,'hand'+S)
        if h in('index','middle','ring','pinky'): t=('grip' if '_01' in b else 'tip')+S
        w15[:,idx[t]]+=x
    w15/=np.maximum(w15.sum(1,keepdims=True),1e-9)
    used=np.zeros(n,bool)
    for f_ in F: used[f_]=True
    mp=np.cumsum(used)-1
    return V[used],[[mp[i] for i in f_] for f_ in F],J,w15[used]
if __name__=='__main__':
    V,F,J,w=make(); pickle.dump((V,F,J,w),open('body.pkl','wb'))
    print(V.min(0),V.max(0))
    print('grip',(J['l-index1']*.5+J['l-pinky1']*.5).round(3),'tip',(J['l-index2']*.5+J['l-pinky2']*.5).round(3),'across',((J['l-index1']-J['l-pinky1'])/np.linalg.norm(J['l-index1']-J['l-pinky1'])).round(3))
    for k in ('pelvis','spine-1','spine-2','spine-3','spine-4','neck','head','head-2','l-eye','l-shoulder','l-elbow','l-hand','l-knuckle','l-tipend','l-upper-leg','l-knee','l-ankle','l-foot-2'): print(k,J[k].round(3))
