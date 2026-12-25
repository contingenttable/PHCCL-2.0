# the movements. Every function gives the pose at second t, where 0 is the instant that matters (bat on ball, ball leaving the hand)
from rigk import *
_B={}
def bvh(n):
    if n not in _B:_B[n]=Bvh(f'/tmp/b3d/bvh/{n}.bvh')
    return _B[n]
def curve(K,t):                     # smooth (monotone-ish Catmull-Rom) through [(t,value)]
    T=[k[0] for k in K];V=[np.asarray(k[1],float) for k in K]
    if t<=T[0]:return V[0]
    if t>=T[-1]:return V[-1]
    i=max(j for j in range(len(T)) if T[j]<=t);h=T[i+1]-T[i];u=(t-T[i])/h
    def tan(j):
        if j==0 or j==len(T)-1:return V[0]*0
        return (V[j+1]-V[j-1])/(T[j+1]-T[j-1])
    a,b=tan(i),tan(i+1);return (2*u**3-3*u*u+1)*V[i]+(u**3-2*u*u+u)*h*a+(-2*u**3+3*u*u)*V[i+1]+(u**3-u*u)*h*b
def headfix(D,down=.22):            # the capture carries the head some 15 degrees high
    ax=D['head']@np.array([1,0,0.]);D['neck_01']=rot(ax,down*.5)@D['neck_01'];D['head']=rot(ax,down)@D['head']
def lookat(D,P,tgt,k=1.,lim=1.05):
    f=D['head']@np.array([0,-1.,0]);g=norm(np.asarray(tgt)-P['head']);g=norm(f*(1-k)+g*k);c=D['spine_03']@np.array([0,-1.,0]);an=math.acos(max(-1,min(1,c@g)))
    if an>lim:
        x=np.cross(c,g);g=rot(x if np.linalg.norm(x)>1e-3 else (0,0,1.),lim)@c
    S=swing(f,g);D['head']=S@D['head'];D['neck_01']=slerp(np.eye(3),S,.45)@D['neck_01']
def hold(B,D,sd,axis,out,H,wrist,hint,curl=1.45):
    """hand sd grips a shaft: axis = shaft direction from little finger to index finger, out = where the back of the hand looks. Wrist goes where the palm meets point H."""
    F,palm,ax=B.curl(sd,curl,.75);k=f'hand_{sd}';kn=B.H[f'middle_01_{sd}']-B.H[k]
    a0=norm(-ax);p0=norm(palm-(palm@a0)*a0);A0=np.stack([a0,p0,np.cross(a0,p0)],1);a1=norm(axis);p1=-np.asarray(out,float);p1=norm(p1-(p1@a1)*a1);A1=np.stack([a1,p1,np.cross(a1,p1)],1)
    Q=A1@A0.T;D[k]=Q;c=Q@(kn*1.02+palm*.030);W=np.asarray(H,float)-c;return W,F
def arm(B,D,root,sd,W,hint):
    A,P=B.fk({k:v for k,v in D.items() if not k.endswith('arm_'+sd) and k!='hand_'+sd},root);hx=B.H
    n0=norm(np.cross(hx['lowerarm_'+sd]-hx['upperarm_'+sd],hx['hand_'+sd]-hx['lowerarm_'+sd]));B.limb(D,P['upperarm_'+sd],W,hint,'upperarm','lowerarm',sd,n0)
    # share the turn of the hand with the forearm, so the wrist does not wring
    d=norm(D['lowerarm_'+sd]@B.dirr('lowerarm_'+sd));R=D['hand_'+sd]@D['lowerarm_'+sd].T;q=Matrix(R.tolist()).to_quaternion();v=np.array([q.x,q.y,q.z]);tw=2*math.atan2(v@d,q.w);tw=(tw+math.pi)%(2*math.pi)-math.pi;D['lowerarm_'+sd]=rot(d,tw*.55)@D['lowerarm_'+sd]
def leg(B,D,root,sd,ank,hint):
    A,P=B.fk({k:v for k,v in D.items() if k.split('_')[0] not in('thigh','calf') or not k.endswith(sd)},root);h=B.H
    n0=norm(np.cross(h['calf_'+sd]-h['thigh_'+sd],h['foot_'+sd]-h['calf_'+sd]));f=D['foot_'+sd];B.limb(D,P['thigh_'+sd],ank,hint,'thigh','calf',sd,n0);D['foot_'+sd]=f
def floor(B,D,root,lift=0.):         # stand on the ground: the lower of both feet touches it
    A,P=B.fk(D,root);low=min(P[f'{k}_{s}'][2]-B.H[f'{k}_{s}'][2] for k in('foot','ball') for s in 'lr');r=np.array(root,float);r[2]-=low-lift;return r
def batq(d,face):                    # rotation of the bat: its toe points along d, its face looks along face
    z=-norm(d);y=np.asarray(face,float);y=norm(y-(y@z)*z);return np.stack([np.cross(y,z),y,z],1)
# ---- the big hit (124_07 is a real two-handed swing). Batter at the origin, bowler on +y, chest to +x
SW=341
def slog(B,t,kind='six',rate=1.,at=(0,0,0)):
    D,r=B.retarget(bvh('124_07'),SW+t*120*rate,math.pi);r0=B.retarget(bvh('124_07'),SW,math.pi)[1];r=np.array([r[0]-r0[0],r[1]-r0[1],r[2]]);r=floor(B,D,r)+np.array(at,float);headfix(D,.2)
    A,P=B.fk(D,r);g=(P['hand_l']+P['hand_r'])/2+ (A['hand_l']@(B.H['middle_01_l']-B.H['hand_l'])+A['hand_r']@(B.H['middle_01_r']-B.H['hand_r']))*.35;c=P['spine_03']
    u=t*rate
    # where the toe of the bat points, and where its face looks
    K={'six':[(-.75,(-.25,-.55,.8)),(-.35,(-.15,-.7,.75)),(-.2,(.1,-.95,.35)),(-.1,(.45,-.8,-.35)),(0,(.72,.12,-.62)),(.06,(.45,.85,.1)),(.13,(-.3,.75,.7)),(.25,(-.75,-.1,.75)),(.45,(-.45,-.75,.45)),(.8,(-.35,-.8,.2))],
       'four':[(-.75,(-.2,-.5,.85)),(-.35,(-.1,-.7,.75)),(-.2,(.1,-.95,.1)),(-.1,(.3,-.65,-.7)),(0,(.38,.05,-.95)),(.07,(.3,.75,-.45)),(.15,(-.05,.95,.4)),(.28,(-.6,.35,.85)),(.5,(-.6,-.5,.6)),(.8,(-.5,-.65,.5))]}[kind]
    d=norm(curve(K,u));dv=norm(curve(K,u+.012)-curve(K,u-.012)) if abs(u)<.6 else np.array([0,1,0.]);face=curve([(-.75,(0,.6,.6)),(-.35,(.2,.7,.6)),(-.12,(.6,.5,.3)),(0,(-.12,1,.28 if kind=='six' else 0)),(.08,(-.8,.5,.4)),(.2,(-.6,-.6,.5)),(.5,(-.3,-.5,.7))],u)
    # keep the hands in front of the chest
    v=g-c;L=np.linalg.norm(v);g=c+v*min(1,.62/max(L,1e-6)) if L>.62 else g
    Q=batq(d,face);ax=-d;out=norm(g-c)
    top=g+ax*.045;bot=g-ax*.050
    fing={}
    for sd,H,o in(('l',top,norm(out+Q[:,1]*.9)),('r',bot,norm(out*.5-Q[:,1]*.9))):
        W,F=hold(B,D,sd,ax,o,H,None,None);fing.update(F);S=P['upperarm_'+sd];hint=(0,0,-1.)+norm(P['lowerarm_'+sd]-(S+P['hand_'+sd])/2)*1.4;arm(B,D,r,sd,W,hint)
    A,P=B.fk(D,r);tgt=np.array([.35,.55 if u<.02 else 6,.8 if u<.02 else 3+u*6])+np.array(at) if u<.5 else np.array([1,14,9.]);
    return dict(D=D,root=r,f=fing,bat=(g,Q),look=tgt)
# ---- the bowler: runs to -y, lets go at 0. Legs and hips from a real pitcher's stride (124_01), the arms are a bowler's
PT=445
def bowl(B,t,at=(0,0,0),speed=4.2):
    b=bvh('124_01');i=PT+min(t*1.0,.9)*120;D,r=B.retarget(b,i);r0=B.retarget(b,PT)[1];r=np.array([r[0]-r0[0],r[1]-r0[1],r[2]]);headfix(D,.12)
    A,P=B.fk(D,r)
    up=np.eye(3)
    for k,w in(('spine_01',.25),('spine_02',.35),('spine_03',.42)):                # a bowler stays tall and leans away to the off side
        y=D[k]@np.array([0,-1.,0]);Y=math.atan2(y[0],-y[1]);U=ry(-.30*math.exp(-(t/.16)**2))@rz(Y);D[k]=slerp(D[k],U@rx(.22+.5*max(0,min(1,(t-.02)/.25))),w+.2)
    D['neck_01']=slerp(D['neck_01'],D['spine_03'],.4)
    # shorter, taller stride than a pitcher
    an={}
    for s in 'lr':
        a=P[f'foot_{s}']-r;a=np.array([a[0],a[1]*.80,a[2]]);an[s]=a
    lift=.075;r2=r+np.array([0,0,lift])
    fl=min((an[s]+r)[2]-B.H['foot_'+s][2] for s in 'lr')
    for s in 'lr':
        h=np.array([0,-1.,.15]);leg(B,D,r2,s,an[s]+r-np.array([0,0,fl if fl<.12 else 0]),h)
    air=.16*max(0,1-((t+.52)/.17)**2);r2=r2+np.array([0,0,air])
    A,P=B.fk(D,r2)
    fw=np.array([0,-1.,0]);uz=np.array([0,0,1.]);rt=np.array([-1.,0,0])             # bowler's right is -x when he runs to -y
    th=curve([(-.75,[-60.]),(-.45,[-75.]),(-.30,[-110.]),(-.17,[-190.]),(-.07,[-243.]),(0,[-277.]),(.06,[-335.]),(.13,[-395.]),(.24,[-440.]),(.45,[-462.]),(.8,[-445.])],t)[0]*D2R
    sd=curve([(-.75,[.15]),(-.3,[.15]),(-.1,[.2]),(0,[.12]),(.13,[-.25]),(.25,[-.75]),(.5,[-.7]),(.8,[-.2])],t)[0];d=norm(fw*math.cos(th)+uz*math.sin(th)+rt*sd)
    ext=curve([(-.75,[.62]),(-.45,[.55]),(-.3,[.85]),(-.15,[.995]),(.12,[.995]),(.3,[.88]),(.8,[.75])],t)[0];S=P['upperarm_r'];LA=B.len['uar']+B.len['lar'];W=S+d*LA*ext
    F,palm,ax=B.curl('r',1.05,.55,.45);k='hand_r';hd=norm(B.H['middle_01_r']-B.H[k]);snap=curve([(-.3,[-.2]),(-.06,[-.5]),(.03,[.55]),(.2,[.3]),(.8,[0.])],t)[0]
    tan=norm(np.cross(rt,d));hdv=norm(d-tan*snap*-1 if False else d+norm(-math.sin(th)*fw*-1+0*uz)*0+(-fw*math.sin(th)+uz*math.cos(th))*-snap);p0=norm(palm-(palm@hd)*hd);tn=(fw*math.sin(th)-uz*math.cos(th));p1=norm(tn-(tn@hdv)*hdv)
    D[k]=np.stack([hdv,p1,np.cross(hdv,p1)],1)@np.stack([hd,p0,np.cross(hd,p0)],1).T;arm(B,D,r2,'r',W,rt*.8-uz*.3+fw*-.3)
    fing=dict(F)
    # the front arm: reaches high at the target, then pulls down into the ribs
    tl=curve([(-.75,[-20.]),(-.45,[35.]),(-.27,[78.]),(-.16,[55.]),(-.07,[5.]),(0,[-55.]),(.1,[-115.]),(.3,[-150.]),(.8,[-120.])],t)[0]*D2R;el=curve([(-.75,[.6]),(-.27,[.95]),(-.12,[.93]),(0,[.62]),(.2,[.6]),(.8,[.7])],t)[0]
    d=norm(fw*math.cos(tl)+uz*math.sin(tl)-rt*.12);FL,pl,axl=B.curl('l',.55,.3);fing.update(FL);D.pop('hand_l',None);A,P=B.fk(D,r2);S=P['upperarm_l'];W=S+d*LA*el;D['hand_l']=np.eye(3);arm(B,D,r2,'l',W,-rt*.7-uz*.6);D['hand_l']=D['lowerarm_l']
    r3=np.array(r2)+np.array(at);A,P=B.fk(D,r3)
    hb=P['hand_r']+D['hand_r']@((B.H['middle_01_r']-B.H['hand_r'])*1.35+palm*.045)
    return dict(D=D,root=r3,f=fing,ballhand=hb,look=np.array([at[0]-.3,at[1]-18,.6]))
RUN=[('09_01',8,140)]
def run(B,t,at=(0,0,0),yaw=0,name='09_01',i0=4,rate=1.):
    b=bvh(name);D,r=B.retarget(b,i0+t*120*rate,yaw);r0=B.retarget(b,i0,yaw)[1];r=np.array([r[0]-r0[0],r[1]-r0[1],r[2]])+np.array(at);headfix(D,.2);f={}
    for s in 'lr':f.update(B.curl(s,.9,.5)[0])
    return dict(D=D,root=r,f=f)
def apply(o,p,f,ballo=None):
    B=o['B'];D=p['D']
    if p.get('look') is not None:
        A,P=B.fk(D,p['root']);lookat(D,P,p['look'],p.get('lk',.85),p.get('lim',1.05))
    B.put(D,p['root'],f,p['f'])
    if 'bat' in p and 'bat' in o:
        g,Q=p['bat'];o['bat'].location=g;o['bat'].rotation_quaternion=Matrix(Q.tolist()).to_quaternion();o['bat'].keyframe_insert('location',frame=f);o['bat'].keyframe_insert('rotation_quaternion',frame=f)
