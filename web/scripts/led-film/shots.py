from ground import *
from acts import *
FPS=25;TA=dict(muscle=.72,weight=.45,height=.6);TB=dict(muscle=.66,weight=.40,height=.68,race=dict(asian=.3,caucasian=.45,african=.25))
ON=[1]*6
def key(p,t,e,size=1.2,col=(1.,.93,.84)):
    l=bpy.data.lights.new('key','AREA');l.energy=e;l.size=size;l.color=col;o=bpy.data.objects.new('key',l);o.location=p;o.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler();o.visible_camera=False;bpy.context.scene.collection.objects.link(o)
def warp(K,x):return float(curve([(a,[b]) for a,b in K],x)[0]) if len(K)>2 else K[0][1]+(x-K[0][0])/(K[1][0]-K[0][0])*(K[1][1]-K[0][1])
def pw(K,x):return float(np.interp(x,[k[0] for k in K],[k[1] for k in K]))
def loc(o,p,f):o.location=[float(x) for x in p];o.keyframe_insert('location',frame=f)
def spin(o,f,a,ax=(1,.3,.2)):o.rotation_quaternion=Quaternion(Vector(ax).normalized(),a);o.keyframe_insert('rotation_quaternion',frame=f)
def idle(B,t,at,yaw,i0=205,name='16_57',ballside=None,armup=0.):
    b=bvh(name);D,r=B.retarget(b,i0+30*math.sin(t*.55)+20,yaw);r0=B.retarget(b,i0+20,yaw)[1];r=np.array([(r-r0)[0]*.5,(r-r0)[1]*.5,r[2]]);r=floor(B,D,r)+np.array(at);headfix(D,.17);f={}
    for k in('spine_02','spine_03'):D[k]=rot(D[k]@np.array([1.,0,0]),.014*math.sin(t*2.1))@D[k]
    for s in 'lr':f.update(B.curl(s,.55,.35)[0])
    return dict(D=D,root=r,f=f)
class Shot:
    dur=1.;grass=((1.6,1.),);sims=();blur=.5;ex=1.;pre=14
    sun=(34,205);f2=1.6
S={}
def shot(c):S[c.__name__]=c;return c
def stance(B,t,at,lift=0.,bend=.34):         # waiting for the ball, the bat tapping the ground beside the back foot
    D,r=B.retarget(bvh('124_07'),SW-150+t*8,math.pi);r0=B.retarget(bvh('124_07'),SW,math.pi)[1];r=np.array([r[0]-r0[0],r[1]-r0[1],r[2]]);headfix(D,.2)
    for k,w in(('spine_01',.4),('spine_02',.7),('spine_03',1.),('neck_01',.6),('head',.3)):D[k]=rot((0,1.,0),bend*w)@D[k]
    r=floor(B,D,r)+np.array(at,float);A,P=B.fk(D,r);g=P['pelvis']+np.array([.36,-.02,-.10+lift*.4]);d=norm((-.10,-.30,-1.+lift));Q=batq(d,(.25,1,0));ax=-d;ff={}
    for sd,H,o in(('l',g+ax*.045,(.5,.9,0)),('r',g-ax*.05,(.6,-.8,0))):W,F=hold(B,D,sd,ax,np.array(o,float),H,None,None);ff.update(F);arm(B,D,r,sd,W,(-.2,.6 if sd=='l' else -.8,-.5))
    return dict(D=D,root=r,f=ff,bat=(g,Q),look=np.array([.2,14,1.7]),lk=.95,lim=1.6)
def grip(s,f,t,at=(0,33.4,0),yaw=0.,H=None,spinv=0.):     # the bowler holds the ball in front of him
    B=s.b['B'];p=idle(B,t,at,yaw);D,r=p['D'],p['root'];H=np.array(H if H is not None else (-.20,at[1]-.36,1.06));F,palm,ax=B.curl('r',.72,.5,.42);k='hand_r';hd=norm(B.H['middle_01_r']-B.H[k]);p0=norm(palm-(palm@hd)*hd);d1=norm((.45,-.55,.62));n=np.array([.3,.25,1.]);p1=norm(n-(n@d1)*d1);D[k]=np.stack([d1,p1,np.cross(d1,p1)],1)@np.stack([hd,p0,np.cross(hd,p0)],1).T;arm(B,D,r,'r',H,(-.6,.4,-1));p['f'].update(F);A,P=B.fk(D,r);c=P[k]+D[k]@((B.H['middle_01_r']-B.H[k])*1.18+palm*.048);loc(s.ball,c,f);spin(s.ball,f,.8+spinv*t,(1,.2,.5));return p,c
@shot
class c1(Shot):                       # 0 - .6 fingers round the ball
    dur=.6;grass=();sun=(35,235);pre=3
    def build(s):s.b=actor('b',TB);s.ball=ball()
    def at(s,f,t,cam):p,c=grip(s,f,t,spinv=3.);p['look']=c;apply(s.b,p,f);e=t/.6;shoot(cam,f,c+np.array([-.10+.05*e,-.62+.05*e,.10]),c+np.array([-.005,0,.0]),62,c,2.4)
@shot
class c2(Shot):                       # .6 - 1.2 shoes: the first steps
    dur=.6;grass=((0,29.2),(0,27.5));sun=(28,240);pre=3
    def build(s):s.b=actor('b',TB)
    def at(s,f,t,cam):p=run(s.b['B'],.12+t,(0,31.,0),0,rate=.75);apply(s.b,p,f);r=p['root'];shoot(cam,f,(-.95,r[1]-1.9,.13),(0,r[1]+.05,.26),42,(0,r[1],.2),2.2,.05)
@shot
class c3(Shot):                       # 1.2 - 1.8 the bat taps the crease
    dur=.6;grass=((1.9,1.),);sun=(33,70);pre=3
    def build(s):s.a=actor('a',TA,withbat=True);s.st=stumps(0)
    def at(s,f,t,cam):
        k=abs(math.sin(min(1,t/.45)*math.pi*1.0));p=stance(s.a['B'],t,(-.55,1.0,0),lift=.10*k);apply(s.a,p,f);shoot(cam,f,(1.25-.1*t,2.5,.22),(-.22,.85,.34),44,(-.1,.9,.3),2.4,-.04)
@shot
class c4(Shot):                       # 1.8 - 2.4 the bowler's eyes
    dur=.6;grass=();sun=(38,232);pre=3
    def build(s):s.b=actor('b',TB);s.ball=ball();key((-.1,31.7,.9),(0,33.3,1.75),14,.9)
    def at(s,f,t,cam):
        p,c=grip(s,f,t);p['look']=np.array([.1,18,1.55]);p['lk']=.97;apply(s.b,p,f);B=s.b['B'];A,P=B.fk(p['D'],p['root']);h=P['head']+np.array([0,-.09,.035]);e=t/.6;shoot(cam,f,h+np.array([-.22+.05*e,-.92+.10*e,-.05]),h+np.array([.015,0,-.005]),62,h,2.4)
@shot
class c5(Shot):                       # 2.4 - 3.0 the batter's eyes
    dur=.6;grass=();sun=(38,60);pre=3
    def build(s):s.a=actor('a',TA,withbat=True);s.st=stumps(0);key((.4,2.6,.8),(-.4,1.1,1.5),13,.9)
    def at(s,f,t,cam):
        p=stance(s.a['B'],t+.3,(-.55,1.0,0),bend=.13);apply(s.a,p,f);B=s.a['B'];D=p['D'];A,P=B.fk(D,p['root']);h=P['head']+D['head']@np.array([0,-.09,.035]);e=t/.6;shoot(cam,f,h+np.array([.24-.05*e,.96-.10*e,-.13]),h+np.array([0,0,-.005]),58,h,2.4)
@shot
class runup(Shot):                    # 3.0 - 4.1
    sun=(30,215);dur=1.1;grass=((-1.8,25),(-1.8,28));sims=('b',)
    def build(s):s.b=actor('b',TB);s.ball=ball();stumps(20.12)
    def at(s,f,t,cam):
        B=s.b['B'];p=run(B,t,(0,31.,0),0,rate=.92);p['look']=np.array([0,0,1.2]);p['lk']=.7;apply(s.b,p,f);A,P=B.fk(p['D'],p['root']);F,palm,ax=B.curl('r',.9);loc(s.ball,P['hand_r']+A['hand_r']@((B.H['middle_01_r']-B.H['hand_r'])*1.1+palm*.05),f);r=p['root']
        shoot(cam,f,(-2.1+.3*t,r[1]-4.3+.5*t,.62),(0,r[1]+.1,1.10),46,(0,r[1],1.2),2.2,.03)
@shot
class deliver(Shot):                  # 4.1 - 5.3, the ball goes at 4.8
    sun=(33,222);dur=1.2;grass=((-1.9,18.6),);sims=('b',);K=[(-.5,-.62),(0,-.36),(.45,-.06),(.7,0.),(.8,.03),(1.25,.24)]
    def build(s):s.b=actor('b',TB);s.ball=ball();s.st=stumps(20.12);s.rel=None
    def at(s,f,t,cam):
        T=pw(s.K,t);p=bowl(s.b['B'],T,(-.62,18.55,0));apply(s.b,p,f)
        if T<=0:s.rel=p['ballhand'];loc(s.ball,s.rel,f)
        else:loc(s.ball,s.rel+np.array([.25*T,-19*T,-1.4*T]),f)
        spin(s.ball,f,T*40);e=t/1.2;shoot(cam,f,(-2.75+.35*e,14.9+.25*e,.62),(-.45,18.6,1.42),31,(-.6,18.5,1.4),2.4,-.03)
@shot
class swing(Shot):                    # 5.3 - 7.2, bat meets ball at 6.6
    sun=(33,68);dur=1.9;grass=((2.0,2.6),(2.0,4.2));sims=('a',);K=[(-.5,-.95),(0,-.66),(.85,-.24),(1.3,0.),(1.42,.04),(1.9,.30)]
    def build(s):s.a=actor('a',TA,withbat=True);s.ball=ball();s.st=stumps(0)
    hit=None
    def path(s,T):
        h=s.hit;return h+np.array([-.05*T,-T*17.,.45*T*0+abs(T)*.9-T*T*1.]) if T<0 else h+np.array([1.2*T,15*T,11*T])
    def at(s,f,t,cam):
        if s.hit is None:
            q=slog(s.a['B'],0.,'six',1.,(-.55,1.0,0));g,Q=q['bat'];s.hit=g+Q@np.array([0,.055,-.50])
        T=pw(s.K,t);p=slog(s.a['B'],T,'six',1.,(-.55,1.0,0));p['look']=s.path(max(T,-.55)) if T<.02 else s.path(min(T,.2)*1.);apply(s.a,p,f);loc(s.ball,s.path(T),f);spin(s.ball,f,T*50);e=t/1.9
        shoot(cam,f,(2.6-.5*e,4.5-.7*e,.62),(-.3,.95,1.06),41,(-.4,1.1,1.1),2.4,.02)
@shot
class soar(Shot):                     # 7.2 - 7.8, over the batter's shoulder into the lights
    sun=(28,250);dur=.6;grass=((-1.9,.2),);sims=('a',)
    def build(s):s.a=actor('a',TA,withbat=True);s.ball=ball();s.st=stumps(0)
    def at(s,f,t,cam):
        T=.16+t*.5;p=slog(s.a['B'],T,'six',1.,(-.55,1.0,0));p['look']=np.array([4,30,16]);apply(s.a,p,f);loc(s.ball,(-.35+3.0*T,1.4+9*T,1.2+6.2*T),f);spin(s.ball,f,T*50);shoot(cam,f,(-1.75,-2.4,.75+.15*t),(.35,5,2.75+.7*t),26,(-.5,1,1.2),4)
class hero(Shot):
    sun=(36,222);grass=((1.7,8),);blur=.35;ex=1.05;sims=('p',)
@shot
class herob(hero):                    # the bowler, 9.6 - 11.9
    dur=2.3
    def build(s):s.p=s.b=actor('b',TB);s.ball=ball();key((.5,5.6,.7),(0,8,1.6),40)
    def at(s,f,t,cam):
        B=s.b['B'];p=idle(B,t,(0,8.,0),.38);D,r=p['D'],p['root'];A,P=B.fk(D,r);H=np.array([-.24,7.60,1.22+.02*math.sin(t*2)]);F,palm,ax=B.curl('r',.75,.55,.5);k='hand_r';hd=norm(B.H['middle_01_r']-B.H[k]);p0=norm(palm-(palm@hd)*hd);d1=norm((.35,-.75,.25));p1=norm(np.array([.1,-.1,1.])-(np.array([.1,-.1,1.])@d1)*d1);D[k]=np.stack([d1,p1,np.cross(d1,p1)],1)@np.stack([hd,p0,np.cross(hd,p0)],1).T;arm(B,D,r,'r',H,(-.6,.4,-1));p['f'].update(F);A,P=B.fk(D,r)
        c=P[k]+D[k]@((B.H['middle_01_r']-B.H[k])*1.15+palm*.055);u=((t+.35)%1.15)/.62;z=max(0,1.5*u*(1-u)) if u<1 else 0;loc(s.ball,c+np.array([0,0,z]),f);spin(s.ball,f,t*9);p['look']=np.array([-.1,4,1.62]);p['lk']=.95;apply(s.b,p,f);e=t/2.3
        shoot(cam,f,(.62-.22*e,5.25+.12*e,1.30),(.40-.05*e,8.,1.42),42,(0,7.85,1.62),2.)
@shot
class heroa(hero):                    # the batter, 7.8 - 9.6
    dur=1.8
    def build(s):s.p=s.a=actor('a',TA,withbat=True);key((-.5,5.6,.7),(0,8,1.6),40)
    def at(s,f,t,cam):
        B=s.a['B'];p=idle(B,t+1,(0,8.,0),-.38);D,r=p['D'],p['root'];d=norm((-.18,.62,.75));A,P=B.fk(D,r);g=np.array([-.12,7.70,1.30+.008*math.sin(t*2)]);Q=batq(d,(0,.5,-1));ax=-d;ff={}
        for sd,H,o in(('l',g+ax*.045,(.5,-1,.1)),('r',g-ax*.05,(-.5,-.8,-.4))):W,F=hold(B,D,sd,ax,np.array(o),H,None,None);ff.update(F);arm(B,D,r,sd,W,((.9 if sd=='l' else -.9),.0,-.9))
        p['f'].update(ff);p['bat']=(g,Q);p['look']=np.array([.1,4,1.62]);p['lk']=.95;apply(s.a,p,f);e=t/1.8;shoot(cam,f,(-.62+.22*e,5.25+.12*e,1.30),(-.40+.05*e,8.,1.42),42,(0,7.85,1.62),2.)
@shot
class faceoff(Shot):                  # 11.9 - 17.6
    sun=(35,200);dur=2.8;sims=('a','b');grass=((-1.8,8.),(1.8,8.));blur=.4
    def build(s):s.a=actor('a',TA,withbat=True);s.b=actor('b',TB);s.ball=ball();key((0,5.2,.8),(0,8,1.6),34,2.)
    def at(s,f,t,cam):
        w=min(1,max(0,t/.95));go=.55*(1-w)**2
        for o,x,yaw in((s.a,-.46,math.pi/2),(s.b,.46,-math.pi/2)):
            B=o['B'];sg=1 if x>0 else -1;i=88+t*95;b=bvh('16_57')
            if i<225:
                D,r=B.retarget(b,i,yaw);r1=B.retarget(b,225,yaw)[1];q=np.array([(r-r1)[0]*.7+x,8+(r-r1)[1]*.4,r[2]]);r=floor(B,D,q);headfix(D,.17);ff={}
                for k in 'lr':ff.update(B.curl(k,.7,.4)[0])
                p=dict(D=D,root=r,f=ff)
            else:p=idle(B,(i-225)/95,(x,8,0),yaw,205)
            D,r=p['D'],p['root'];p['look']=np.array([-x*1.0,8,1.66]);p['lk']=.9
            if o is s.a:
                H=r+np.array([.02,-.34,-.10]);d=norm((-.30,-.16,-1.));W,F=hold(B,D,'r',-d,np.array([-.2,-1.,0]),H,None,None);p['f'].update(F);arm(B,D,r,'r',W,(-.6,-.4,-.4));Q=batq(d,(0,-1,0));p['bat']=(H-(-d)*.0,Q)
            else:
                F,palm,ax=B.curl('l',.95,.55,.5);p['f'].update(F);A,P=B.fk(D,r);loc(s.ball,P['hand_l']+A['hand_l']@((B.H['middle_01_l']-B.H['hand_l'])*1.2+palm*.05),f)
            apply(o,p,f)
        e=min(1,t/2.8);z=1-(1-min(1,t/.9))**3;shoot(cam,f,(0,4.75+.45*z-.4*e,1.46),(0,8,1.47),37,(0,7.95,1.6),2.2)
