# the films of the events, day ground. Each class is one shot; an event may use two of them one after the other
from shots import *
from shots import S,shot
AT=(-.55,1.0,0)
def hitpoint(B,kind,at=AT):q=slog(B,0.,kind,1.,at);g,Q=q['bat'];return g+Q@np.array([0,.055,-.50])
def fallen(st,bl,f,w,push=(0,-1.),mid=True,y=0.):        # w seconds after the ball meets the wicket
    w=max(0,w)
    for i,s in enumerate(st):
        x=(i-1)*.0935;k=1-math.exp(-w*14)
        if i==1 and mid:
            z=max(.02,1.9*w-4.9*w*w);s.location=(x+.25*w,y+push[1]*2.2*w,z if w else 0);s.rotation_quaternion=Quaternion((1,0,.25),-push[1]*min(w*8.5,3.6)*-1 if 0 else push[1]*min(w*8.5,4.6))
        else:s.rotation_quaternion=Quaternion((1,0,0),-push[1]*(-1)*(-.26-.05*i)*k*-1)@Quaternion((0,1,0),push[0]*.22*k+(i-1)*.10*k)
        s.keyframe_insert('location',frame=f);s.keyframe_insert('rotation_quaternion',frame=f)
    for i,b in enumerate(bl):
        sg=-1 if i==0 else 1;z=max(.008,.7175+2.6*w-4.9*w*w);b.location=(sg*(.047+.7*w)+push[0]*.6*w,y+push[1]*1.5*w,z);b.rotation_quaternion=Quaternion((0,1,0),math.pi/2)@Quaternion((.6,.3,1),sg*min(w,1.)*17)
        b.keyframe_insert('location',frame=f);b.keyframe_insert('rotation_quaternion',frame=f)
class batshot(Shot):
    kind='six';grass=((2.0,2.6),(2.0,4.2));sun=(33,68);sims=('a',);K=[(-.6,-.9),(0,-.52),(.75,0),(.86,.04),(2.6,.62)];hit=None
    def build(s):s.a=actor('a',TA,withbat=True);s.ball=ball();s.st,s.bl=stumps(0)
    def path(s,T):return s.hit+(np.array([-.05*T,-17*T,abs(T)*.9-T*T]) if T<0 else np.array([1.2*T,15*T,11*T]))
    def view(s,t):e=t/s.dur;return (2.2-.5*e,5.2-1.2*e,.42),(-.3,1.,1.12+.1*e),42
    def at(s,f,t,cam):
        if s.hit is None:s.hit=hitpoint(s.a['B'],s.kind)
        T=pw(s.K,t);p=slog(s.a['B'],T,s.kind,1.,AT);p['look']=s.path(max(T,-.5)) if T<.02 else s.path(min(T,.25));apply(s.a,p,f);loc(s.ball,s.path(T),f);spin(s.ball,f,T*50);P,Q,L=s.view(t);shoot(cam,f,P,Q,L,(-.4,1.1,1.1),2.2,.02)
@shot
class e6(batshot):dur=2.1                                     # six: from low down, straight in front
@shot
class e4(batshot):                                            # four: hit flat along the ground, the camera on the off side
    kind='four';dur=2.1;sun=(33,60)
    def path(s,T):return s.hit+(np.array([-.05*T,-17*T,abs(T)*.55]) if T<0 else np.array([6*T,17*T,max(-s.hit[2]+.035,1.0*T-7*T*T)]))
    def view(s,t):e=t/s.dur;return (3.3-.5*e,3.6-.3*e,.34),(-.25,1.05,.98),40
@shot
class ebowl(deliver):                                         # the ball leaves the hand, straight at us
    dur=.8;K=[(-.6,-.62),(0,-.27),(.45,0.),(.55,.05),(.85,.24)]
    def at(s,f,t,cam):
        super().at(f,t,cam);e=t/.8;shoot(cam,f,(-1.7+.2*e,14.2+.2*e,1.05),(-.5,18.6,1.42),38,(-.6,18.4,1.5),2.4,-.02)
class wicket(Shot):
    grass=((1.9,.6),(1.9,-1.2));sun=(33,75);sims=('a',);W=0.;kind='six'
    def build(s):s.a=actor('a',TA,withbat=True);s.ball=ball();s.st,s.bl=stumps(0)
@shot
class ebowled(wicket):                                        # beaten: the bat passes over the ball, middle stump goes back. The hit is .65 s in
    dur=2.0;K=[(-.6,-.62),(0,-.26),(.65,.10),(.9,.20),(2.3,.62)]
    def at(s,f,t,cam):
        T=pw(s.K,t);w=(t-.65)*(.5 if t<1.3 else .5);p=slog(s.a['B'],T,'six',1.,(-.62,1.05,0));p['look']=np.array([0,0,.5]) if t>.6 else np.array([0,3,.4]);p['lk']=min(.85,.4+max(0,t-.6));apply(s.a,p,f)
        loc(s.ball,(.0,-.05-15*w,.42-.6*w) if w<0 else (-.3*w,-1.2*w,max(.034,.42+.9*w-4.9*w*w)),f);spin(s.ball,f,w*40);fallen(s.st,s.bl,f,w);e=t/2.3;shoot(cam,f,(1.5+.1*e,-2.05-.1*e,.36),(-.22,.45,.78+.05*e),32,(0,0,.5),3.2,-.02)
def catchpose(B,t,at,up=1.95,yaw=0.):                          # running in, then both hands above the eyes; the ball arrives at 0
    i=225+min(0,t)*120;i=max(60,i);b=bvh('16_57');D,r=B.retarget(b,i,yaw);r0=B.retarget(b,225,yaw)[1];r=np.array([(r-r0)[0]*.8,(r-r0)[1]*.8,r[2]]);r=floor(B,D,r)+np.array(at,float);headfix(D,.17);k=float(np.interp(t,[-.75,-.25,0,.12,.45,.9],[0,.85,1,1,1,1]))
    for q,w in(('spine_02',.10),('spine_03',.14)):D[q]=rot((1.,0,0),-w*k)@D[q]
    r=r-np.array([0,0,.05*max(0,1-abs(t-.12)/.3)]);A,P=B.fk(D,r);H=P['head']+np.array([0,-.30-.05*max(0,min(1,(t-.12)/.5)),.16+.10*k-(.46*max(0,min(1,(t-.12)/.5)))]);ff={}
    for sd,x in(('l',.055),('r',-.055)):
        F,palm,ax=B.curl(sd,.30+.75*max(0,min(1,(t+.01)/.07)),.35);kk='hand_'+sd;hd=norm(B.H['middle_01_'+sd]-B.H[kk]);p0=norm(palm-(palm@hd)*hd);d1=norm((-.25*np.sign(x),-.25,1.));n=np.array([-.45*np.sign(x),-1.,.35]);p1=norm(n-(n@d1)*d1);D1=np.stack([d1,p1,np.cross(d1,p1)],1)@np.stack([hd,p0,np.cross(hd,p0)],1).T
        W=H+np.array([x,0,-.08]);W=W*k+P[kk]*(1-k);D[kk]=slerp(D[kk],D1,k);arm(B,D,r,sd,W,(np.sign(x)*1.,-.2,-.7));ff.update(F)
    A,P=B.fk(D,r);c=0
    for sd in 'lr':_,palm,_x=B.curl(sd,.5);c=c+(P['hand_'+sd]+A['hand_'+sd]@((B.H['middle_01_'+sd]-B.H['hand_'+sd])*1.05+palm*.045))/2
    return dict(D=D,root=r,f=ff),c
@shot
class ecatch(Shot):                                           # the hit is 1.05 s in
    dur=2.1;grass=((0,40),);sun=(36,205);sims=('b',);K=[(-.6,-1.2),(0,-.75),(1.05,0.),(1.4,.14),(2.6,.9)]
    def build(s):s.b=actor('b',TB);s.ball=ball();key((.3,37.4,.6),(0,40,1.7),20,1.2)
    def at(s,f,t,cam):
        T=pw(s.K,t);p,c=catchpose(s.b['B'],T,(0,40.,0));_,c0=catchpose(s.b['B'],0.,(0,40.,0));q=c if T>=0 else c0+np.array([-1.0*T*-1,4.*T,-7.5*T-4.9*T*T]);loc(s.ball,q,f);spin(s.ball,f,min(T,0)*20);p['look']=q if T<.3 else np.array([0,34,1.8]);p['lk']=.85;apply(s.b,p,f);e=t/2.6;shoot(cam,f,(.75-.35*e,37.25+.1*e,.75),(0,40,1.62),37,(0,39.7,1.8),2.2,.02)
@shot
class erun(Shot):                                             # diving is not needed: a full stretch run with the bat out, a foot short. The hit is .75 s in
    dur=1.9;grass=((-1.9,1.6),(1.9,1.));sun=(33,75);sims=('a',);K=[(-.6,-.75),(0,-.42),(.75,0),(1.4,.17),(2.4,.52)]
    def build(s):s.a=actor('a',TA,withbat=True);s.ball=ball();s.st,s.bl=stumps(0)
    def at(s,f,t,cam):
        T=pw(s.K,t);B=s.a['B'];p=run(B,.62+T,(-.55,4.95,0),0,rate=1.);D,r=p['D'],p['root']
        for q,w in(('spine_01',.16),('spine_02',.2),('spine_03',.24)):D[q]=rot((1.,0,0),w)@D[q]
        A,P=B.fk(D,r);g=P['upperarm_r']+np.array([-.03,-.42,-.40]);d=norm((.05,-.92,-.62));W,F=hold(B,D,'r',-d,np.array([-.7,.2,.5]),g,None,None);p['f'].update(F);arm(B,D,r,'r',W,(-.7,.3,-.4));p['bat']=(g+d*.0,batq(d,(0,-.5,1)));p['look']=np.array([0,-.2,.5]);apply(s.a,p,f)
        w=(t-.75)*.5;loc(s.ball,(.02+14*w*-1*-1,0,.52+.2*w) if w<0 else (.5*w,-.3*w,max(.034,.5+.6*w-4.9*w*w)),f);spin(s.ball,f,w*40);fallen(s.st,s.bl,f,w,(-.9,-.5),False);e=t/2.4;shoot(cam,f,(1.25+.15*e,-2.3,.40),(-.2,1.0,.72),30,(0,.2,.5),3.2,.02)
@shot
class estump(Shot):                                           # the keeper has the bails off, the batter reaches and misses. The hit is .7 s in
    dur=1.9;grass=((1.9,.0),);sun=(33,75);sims=('a',);K=[(-.6,-.1),(0,.02),(.7,.16),(2.4,.40)]
    def build(s):s.a=actor('a',TA,withbat=True);s.b=actor('b',TB);s.ball=ball();s.st,s.bl=stumps(0)
    def at(s,f,t,cam):
        T=pw(s.K,t);p=slog(s.a['B'],T,'four',1.,(-.55,2.15,0));p['look']=np.array([0,.0,.7]) if t>.5 else np.array([0,3,.5]);p['lk']=min(.85,.3+max(0,t-.4));apply(s.a,p,f)
        B=s.b['B'];w=(t-.7)*.5;i=300;b=bvh('127_23');D,r=B.retarget(b,238+min(1.2,max(0,t))*12,math.pi);y=D['pelvis']@np.array([0,-1.,0]);D={k:rz(math.pi-math.atan2(y[0],-y[1]))@v for k,v in D.items()};r=np.array([-.05,-.92,r[2]]);r=floor(B,D,r);headfix(D,.1);A,P=B.fk(D,r)
        u=min(1,max(0,(t-.15)/.55));u=u*u*(3-2*u);H=np.array([.34,-.52,.86])*(1-u)+np.array([.06,-.13,.735])*u+np.array([-.10,.16,.05])*max(0,min(1,w*6));ff={}
        for sd,x in(('l',-.05),('r',.05)):
            F,palm,ax=B.curl(sd,.95,.5);kk='hand_'+sd;hd=norm(B.H['middle_01_'+sd]-B.H[kk]);p0=norm(palm-(palm@hd)*hd);d1=norm((-x*3,1.,.25));n=np.array([-np.sign(x),.1,.1]);p1=norm(n-(n@d1)*d1);D[kk]=np.stack([d1,p1,np.cross(d1,p1)],1)@np.stack([hd,p0,np.cross(hd,p0)],1).T;arm(B,D,r,sd,H+np.array([x,-.13,0]),(np.sign(x),-.2,-.6));ff.update(F)
        apply(s.b,dict(D=D,root=r,f=ff,look=np.array([0,.1,.75]),lk=.8),f);loc(s.ball,H+np.array([0,0,.01]) if t>.12 else H+np.array([0,(.12-t)*9,(.12-t)*.5]),f);fallen(s.st,s.bl,f,w,(.1,1.),False);e=t/2.4;shoot(cam,f,(2.35-.2*e,-1.15,.62),(-.2,.55,.80),30,(0,0,.7),3.2)
@shot
class elbw(Shot):                                             # full on the shin, no bat on it. The hit is .5 s in
    dur=1.35;grass=((1.9,1.6),);sun=(33,68);sims=('a',);K=[(-.6,-.55),(0,-.30),(.5,.0),(1.35,.22)]
    def build(s):s.a=actor('a',TA,withbat=True);s.ball=ball();s.st,s.bl=stumps(0);s.leg=None
    def at(s,f,t,cam):
        T=pw(s.K,t);p=slog(s.a['B'],T,'six',1.,(-.02,1.0,0));p['look']=np.array([0,1.8,.3]);B=s.a['B']
        if s.leg is None:q=slog(B,0.,'six',1.,(-.02,1.0,0));A,P=B.fk(q['D'],q['root']);s.leg=(P['calf_l']+P['foot_l'])/2+np.array([.0,.095,.02])
        g,Q=p['bat'];p['f']=p['f'];apply(s.a,p,f);w=(t-.5)*.5;loc(s.ball,s.leg+(np.array([0,-15*w,.6*w*-1*-1]) if w<0 else np.array([.5*w,1.5*w,.5*w-3*w*w])),f);spin(s.ball,f,w*40);e=t/1.35;shoot(cam,f,(1.45-.1*e,3.0-.1*e,.36),(-.05,.9,.62),36,s.leg,2.6,.02)
def shout(B,t,at,yaw=0.,both=True):                            # arms up, asking the umpire or roaring at a wicket
    p=idle(B,t,at,yaw);D,r=p['D'],p['root'];k=float(np.interp(t,[0,.28],[0,1]));k=k*k*(3-2*k);R=rz(yaw)
    for q,w in(('spine_02',.12),('spine_03',.16),('head',.12)):D[q]=rot(R@np.array([1.,0,0]),-w*k)@D[q]
    A,P=B.fk(D,r)
    for sd,x in(('l',1),('r',-1)):
        if both or sd=='r':
            F,palm,ax=B.curl(sd,.25 if both else 1.5,.3 if both else .9);p['f'].update(F);S=P['upperarm_'+sd];W=S+R@np.array([x*(.20 if both else .08),-.16,.50+.015*math.sin(t*9)]);W=W*k+P['hand_'+sd]*(1-k);hd=norm(B.H['middle_01_'+sd]-B.H['hand_'+sd]);p0=norm(palm-(palm@hd)*hd);d1=R@norm((x*.12,-.10,1.));n=R@np.array([-x*.5,-1.,0]);p1=norm(n-(n@d1)*d1);D1=np.stack([d1,p1,np.cross(d1,p1)],1)@np.stack([hd,p0,np.cross(hd,p0)],1).T;D['hand_'+sd]=slerp(D['hand_'+sd],D1,k);arm(B,D,r,sd,W,R@np.array([x*1.,-.1,-.2]))
    return p
@shot
class eappeal(Shot):
    dur=1.6;grass=((1.6,16.4),);sun=(36,222);sims=('b',);both=True
    def build(s):s.b=actor('b',TB);key((.3,14.,.7),(0,16.8,1.6),26,1.2)
    def at(s,f,t,cam):p=shout(s.b['B'],t+.05,(0,17.,0),0.,s.both);p['look']=np.array([.5,12,1.75]);p['lk']=.9;apply(s.b,p,f);e=t/1.8;shoot(cam,f,(.65-.3*e,14.0+.25*e,.95),(0,17,1.52),34,(0,16.9,1.6),2.2,.02)
@shot
class eroar(eappeal):both=False;dur=1.4
@shot
class ehw(wicket):                                            # so deep in the crease that the bat takes the stumps. The hit is .75 s in
    dur=1.9;K=[(-.6,-.1),(0,.05),(.75,.255),(1.5,.36),(2.4,.52)]
    def at(s,f,t,cam):
        T=pw(s.K,t);p=slog(s.a['B'],T,'four',1.,(-.10,.72,0));w=(t-.75)*.5
        if s.W==0.:q=slog(s.a['B'],.255,'four',1.,(-.10,.72,0));g,Q=q['bat'];s.W=1.;s.tip=g+Q@np.array([0,0,-.6])
        g,Q=p['bat'];k=float(np.interp(T,[.05,.255,.36,.5],[0,1,.8,.3]));tgt=np.array([-.06,-.02,.66]);d=norm(norm(tgt-g)*k+(-Q[:,2])*(1-k));B=s.a['B'];D,r=p['D'],p['root'];Q=batq(d,Q[:,1]);ax=-d
        for sd,H,o in(('l',g+ax*.045,Q[:,1]),('r',g-ax*.05,-Q[:,1])):Wr,F=hold(B,D,sd,ax,norm(o),H,None,None);p['f'].update(F);A,P=B.fk(D,r);arm(B,D,r,sd,Wr,norm(P['lowerarm_'+sd]-(P['upperarm_'+sd]+P['hand_'+sd])/2)+np.array([0,0,-.4]))
        p['bat']=(g,Q);p['look']=np.array([0,0,.6]) if t>.8 else np.array([1,6,.8]);p['lk']=min(.8,.3+max(0,t-.8));apply(s.a,p,f);loc(s.ball,(1.3+3*t,6+9*t,.4),f);fallen(s.st,s.bl,f,w,(.2,-1.),False);e=t/2.4;shoot(cam,f,(2.0,-1.85,.45),(-.12,.5,.82),31,(0,0,.6),3.2)
@shot
class enb(deliver):                                           # no ball: the front foot comes down over the line, .85 s in
    dur=1.6;grass=((-1.9,18.6),(-1.9,17.));sims=();K=[(-.6,-.50),(0,-.30),(.85,-.115),(1.2,-.06),(2.4,.05)]
    def at(s,f,t,cam):
        T=pw(s.K,t);p=bowl(s.b['B'],T,(-.62,18.02,0));apply(s.b,p,f);loc(s.ball,p['ballhand'] if T<0 else p['ballhand']+np.array([0,-19*T,0]),f);e=t/2.4;shoot(cam,f,(-2.6,17.75,.30),(-.45,18.55,.44),30,(-.6,18.4,.2),3.2)
@shot
class ewide(batshot):                                         # wide: a stretch, and it is still out of reach
    dur=1.7;kind='four';sims=();K=[(-.6,-.5),(0,-.24),(.9,.02),(2.6,.22)]
    def at(s,f,t,cam):
        T=pw(s.K,t);p=slog(s.a['B'],T,'four',1.,(-.75,1.0,0));w=(t-.9)*.32;q=np.array([.92,1.2-15*w,.62-.5*w]);p['look']=q if w<.06 else np.array([.95,.2,.6]);apply(s.a,p,f);loc(s.ball,q,f);spin(s.ball,f,w*50);shoot(cam,f,(2.3,4.4-.1*t,.95),(.05,.9,.92),40,(-.2,1.,1.),2.6)
@shot
class efh(batshot):                                           # free hit: waiting, tapping, then looking up
    dur=1.6;sims=()
    def at(s,f,t,cam):p=stance(s.a['B'],t,AT,lift=.12*abs(math.sin(t*4.2)),bend=.22);apply(s.a,p,f);loc(s.ball,(0,-5,.03),f);shoot(cam,f,(1.5-.1*t,3.9-.15*t,1.25),(-.3,1.,1.38),46,(-.4,1,1.5),2.2)
@shot
class efifty(Shot):                                           # the bat goes up to the pavilion
    dur=2.0;grass=((1.7,8),);sun=(36,222);sims=('a',)
    def build(s):s.a=actor('a',TA,withbat=True);key((-.5,5.4,.7),(0,8,1.6),40,1.2)
    def at(s,f,t,cam):
        B=s.a['B'];p=idle(B,t+1,(0,8.,0),-.2);D,r=p['D'],p['root'];k=float(np.interp(t,[.1,.75],[0,1]));k=k*k*(3-2*k);A,P=B.fk(D,r);S=P['upperarm_r'];g=(S+np.array([-.10,-.34,-.38]))*(1-k)+(S+np.array([-.16,-.10,.60+.02*math.sin(t*5)]))*k;d=norm(np.array([-.12,-.25,-1.])*(1-k)+np.array([-.22+.05*math.sin(t*4),-.10,1.])*k+np.array([-1.,0,0])*4*k*(1-k)*.6);W,F=hold(B,D,'r',-d if k<.5 else -d,np.array([-1.,-.4,.1]),g,None,None);p['f'].update(F);arm(B,D,r,'r',W,(-.8,.1,-.5));p['bat']=(g,batq(d,(0,-1,.2)));p['look']=np.array([.3,3,2.1]);p['lk']=.9;apply(s.a,p,f);e=t/2.6;shoot(cam,f,(.45-.35*e,4.9+.15*e,.85),(-.08,8,1.72),32,(0,7.9,1.7),2.2)
