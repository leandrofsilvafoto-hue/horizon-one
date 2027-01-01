import pickle,sys,numpy as np
from bake import *
from base import load,knee
from suitpaint import stamp
HIDE={'shell','visor','pod','headlamp','unit','unitscreen','buckle','buckle2','hose','wrist','wristscreen','kneebase','kneeplate'}
KEEP={'visor':.8,'kneepad':.5,'straps':.6,'thighstraps':.6,'shinstraps':.6,'core':.3,'lamp':.5,'trim':1.3,'captrim':1.5,'bracertrim':1.2,'thightrim':1.2,'shintrim':1.2,'kneetrim':1.2,'rim':1.2}
DENSE={'helmet':1.45,'visor':.4,'kneepad':.6,'straps':.5,'thighstraps':.5,'shinstraps':.5,'breast':1.15,'thigh':.9,'shin':.9,'trim':.6,'captrim':.6,'thightrim':.6,'shintrim':.6,'bracertrim':.6,'kneetrim':.6,'rim':.8,'ear':1.2}
k=sys.argv[1]; ps=pickle.load(open(f'parts_{k}.pkl','rb')); rest=[p for p in load() if p['name'] not in HIDE]; m=scene(ps+rest)
for p in ps:
    p['keep']=KEEP.get(p['name'],p['keep']); p['dense']=DENSE.get(p['name'],1.)
    if p['bone']=='knee': p['bone']=knee
    if p['name']=='cap': p['bone']={'chest':.42,'armL':.58}
    p['whole']=p['name'] in('collar','ear','ears','earglow','lamp','core','ring'); p['keep']*={'collar':1.7,'ring':2.6,'core':2}.get(p['name'],1)
    if p['name']=='helmet' : p['dense']=1.45
unhide(ps,m); ready(ps); bake(k,ps,int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),m,step=2,q=76)
