# pose toolkit: BVH retargeting + key-pose solver for the MPFB "game_engine" rig
import numpy as np, bpy, math
from mathutils import Matrix, Vector, Quaternion
def rx(a):c,s=math.cos(a),math.sin(a);return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def ry(a):c,s=math.cos(a),math.sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def rz(a):c,s=math.cos(a),math.sin(a);return np.array([[c,-s,0],[s,c,0],[0,0,1]])
D2R=math.pi/180
def norm(v):v=np.asarray(v,float);return v/(np.linalg.norm(v)+1e-12)
def swing(a,b):                       # smallest rotation taking a to b
    a,b=norm(a),norm(b);v=np.cross(a,b);c=a@b
    if c<-.99999:
        x=norm(np.cross(a,[1,0,0] if abs(a[0])<.9 else [0,1,0]));return 2*np.outer(x,x)-np.eye(3)
    K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
def frame(d,n):y=norm(d);x=norm(np.cross(n,y)) if np.linalg.norm(np.cross(n,y))>1e-6 else norm(np.cross([.3,.5,.8],y));return np.stack([x,y,np.cross(x,y)],1)
def rot(axis,a):x=norm(axis);K=np.array([[0,-x[2],x[1]],[x[2],0,-x[0]],[-x[1],x[0],0]]);return np.eye(3)+math.sin(a)*K+(1-math.cos(a))*K@K
def slerp(A,B,t):
    q=Quaternion(Matrix(A.tolist()).to_quaternion());p=Matrix(B.tolist()).to_quaternion()
    if q.dot(p)<0:p=-p
    return np.array(q.slerp(p,t).to_matrix())
Y2Z=np.array([[1,0,0],[0,0,-1],[0,1,0.]])
class Bvh:
    def __init__(s,f):
        t=open(f).read().split('MOTION');s.j=[];st=[];cur=None
        for l in t[0].splitlines():
            w=l.split()
            if not w:continue
            if w[0] in('ROOT','JOINT'):cur=dict(n=w[1],p=st[-1] if st else -1,o=None,c=[]);s.j.append(cur);st.append(len(s.j)-1);end=False
            elif w[0]=='End':st.append(-9);end=True
            elif w[0]=='OFFSET' and st[-1]!=-9:s.j[st[-1]]['o']=np.array([float(x) for x in w[1:]])
            elif w[0]=='CHANNELS':s.j[st[-1]]['c']=w[2:]
            elif w[0]=='}':st.pop()
        m=t[1].strip().splitlines();s.dt=float(m[1].split()[-1]);s.d=np.array([[float(x) for x in l.split()] for l in m[2:]]);s.ix={j['n']:i for i,j in enumerate(s.j)}
    def fk(s,i):
        r=s.d[int(np.clip(i,0,len(s.d)-1))];k=0;R=[];P=[]
        for j in s.j:
            q=np.eye(3);o=j['o'].copy()
            for c in j['c']:
                v=r[k];k+=1
                if c[1:]=='position':o['XYZ'.index(c[0])]=v if j['p']<0 else o['XYZ'.index(c[0])]
                else:q=q@{'X':rx,'Y':ry,'Z':rz}[c[0]](v*D2R)
            if j['p']<0:R.append(q);P.append(o)
            else:R.append(R[j['p']]@q);P.append(P[j['p']]+R[j['p']]@o)
        return R,P
MAP={'pelvis':('Hips','Spine'),'spine_01':('LowerBack','Spine'),'spine_02':('Spine','Spine1'),'spine_03':('Spine1','Neck'),'neck_01':('Neck','Neck1'),'head':('Head',None)}
for S,s in(('Left','l'),('Right','r')):MAP.update({f'clavicle_{s}':(S+'Shoulder',S+'Arm'),f'upperarm_{s}':(S+'Arm',S+'ForeArm'),f'lowerarm_{s}':(S+'ForeArm',S+'Hand'),f'hand_{s}':(S+'Hand',None),f'thigh_{s}':(S+'UpLeg',S+'Leg'),f'calf_{s}':(S+'Leg',S+'Foot'),f'foot_{s}':(S+'Foot',S+'ToeBase'),f'ball_{s}':(S+'ToeBase',None)})
class Body:
    def __init__(s,rig):
        s.rig=rig;b=rig.data.bones;s.order=[x.name for x in b];s.par={x.name:x.parent.name if x.parent else None for x in b}
        W=np.array(rig.matrix_world);s.R={x.name:np.array(x.matrix_local.to_3x3()) for x in b};s.H={x.name:np.array(x.head_local) for x in b};s.T={x.name:np.array(x.tail_local) for x in b}
        s.len={k:np.linalg.norm(s.T[k]-s.H[k]) for k in s.H}
        for sd in 'lr':
            s.len['ua'+sd]=np.linalg.norm(s.H['lowerarm_'+sd]-s.H['upperarm_'+sd]);s.len['la'+sd]=np.linalg.norm(s.H['hand_'+sd]-s.H['lowerarm_'+sd]);s.len['th'+sd]=np.linalg.norm(s.H['calf_'+sd]-s.H['thigh_'+sd]);s.len['ca'+sd]=np.linalg.norm(s.H['foot_'+sd]-s.H['calf_'+sd])
        s.child={'pelvis':'spine_01','spine_01':'spine_02','spine_02':'spine_03','spine_03':'neck_01','neck_01':'head'}
        for sd in 'lr':s.child.update({f'clavicle_{sd}':f'upperarm_{sd}',f'upperarm_{sd}':f'lowerarm_{sd}',f'lowerarm_{sd}':f'hand_{sd}',f'thigh_{sd}':f'calf_{sd}',f'calf_{sd}':f'foot_{sd}',f'foot_{sd}':f'ball_{sd}'})
        for x in rig.pose.bones:x.rotation_mode='QUATERNION'
        s.fing=[k for k in s.order if k.split('_')[0] in('index','middle','ring','pinky','thumb')]
    def dirr(s,k):return norm(s.H[s.child[k]]-s.H[k]) if k in s.child else norm(s.T[k]-s.H[k])
    def fk(s,D,root):           # D: delta rotations (world, from rest) for some bones -> joint positions
        A={};P={}
        for k in s.order:
            p=s.par[k];A[k]=D[k] if k in D else (A[p] if p else np.eye(3));P[k]=np.asarray(root,float) if k=='pelvis' else (P[p]+A[p]@(s.H[k]-s.H[p]) if p else s.H[k]*0)
        return A,P
    def put(s,D,root,f,fing=None):
        A,P=s.fk(D,root)
        for k in s.order:
            if k=='Root':continue
            pb=s.rig.pose.bones[k];p=s.par[k];Ap=A[p] if p!='Root' else np.eye(3)
            q=A[k]
            if fing and k in fing:q=A[p]@fing[k] if k not in D else q
            if k=='pelvis':
                M=s.R[k].T@q@s.R[k];pb.location=(s.R[k].T@(P[k]-s.H[k])).tolist();pb.keyframe_insert('location',frame=f)
            else:M=s.R[k].T@Ap.T@q@s.R[k]
            if fing and k in fing and k not in D:A[k]=q
            pb.rotation_quaternion=Matrix(M.tolist()).to_quaternion();pb.keyframe_insert('rotation_quaternion',frame=f)
        return A,P
    def curl(s,sd,a=1.2,thumb=.5,first=None):       # finger curl about the knuckle axis, given in the rest pose
        F={};h=s.H;ax=norm(h[f'pinky_01_{sd}']-h[f'index_01_{sd}']);n=norm(np.cross(h[f'middle_01_{sd}']-h[f'hand_{sd}'],ax))
        t=h[f'thumb_01_{sd}'];palm=n if (t-h[f'hand_{sd}'])@n>0 else -n
        d=norm(h[f'middle_02_{sd}']-h[f'middle_01_{sd}']);sg=1 if np.cross(ax,d)@palm>0 else -1
        for i,x in enumerate(('index','middle','ring','pinky')):
            for j in(1,2,3):F[f'{x}_0{j}_{sd}']=rot(ax,sg*(a if first is None or i>1 else first)*(.75 if j==1 else 1.0 if j==2 else .6))
        td=norm(h[f'thumb_02_{sd}']-h[f'thumb_01_{sd}']);tx=norm(np.cross(td,norm(h[f'middle_01_{sd}']-t)+palm*.6))
        for j in(1,2,3):F[f'thumb_0{j}_{sd}']=rot(tx,thumb*(.5 if j==1 else .7))
        return F,palm,ax
    def retarget(s,bv,i,yaw=0,scale=None):
        if not hasattr(bv,'T'):
            bv.T=bv.fk(0);leg=lambda P:np.linalg.norm(P[bv.ix['LeftUpLeg']]-P[bv.ix['LeftLeg']])+np.linalg.norm(P[bv.ix['LeftLeg']]-P[bv.ix['LeftFoot']]);bv.k=(s.len['thl']+s.len['cal'])/leg(bv.T[1])
            bv.A={}
            for k,(a,c) in MAP.items():
                if c and k not in('pelvis','spine_01','spine_02','spine_03','neck_01','foot_l','foot_r'):
                    if 'clavicle' in k:continue
                    d=Y2Z@(bv.T[1][bv.ix[c]]-bv.T[1][bv.ix[a]]);bv.A[k]=swing(s.dirr(k),d)
            for sd in 'lr':bv.A[f'hand_{sd}']=bv.A[f'lowerarm_{sd}']
        R,P=bv.fk(i);D={};Z=rz(yaw)
        for k,(a,c) in MAP.items():
            q=Y2Z@R[bv.ix[a]]@bv.T[0][bv.ix[a]].T@Y2Z.T;D[k]=Z@q@bv.A.get(k,np.eye(3))
        root=Z@(Y2Z@P[0])*bv.k
        return D,root
    # two-bone limb from joint positions
    def limb(s,D,P0,tgt,hint,up,lo,sd,rest_n):
        a,b=s.len[('ua' if up[0]=='u' else 'th')+sd],s.len[('la' if up[0]=='u' else 'ca')+sd];v=np.asarray(tgt,float)-P0;d=min(np.linalg.norm(v),(a+b)*.9995);u=norm(v)
        x=(a*a-b*b+d*d)/(2*d);h=math.sqrt(max(0,a*a-x*x));hp=np.asarray(hint,float);hp=norm(hp-(hp@u)*u);J=P0+u*x+hp*h;E=P0+u*d
        n=norm(np.cross(J-P0,E-J)) if h>1e-3 else norm(np.cross(hp,u));n=norm(np.cross(hp,u))
        ku,kl=f'{up}_{sd}',f'{lo}_{sd}'
        D[ku]=frame(J-P0,n)@frame(s.dirr(ku),rest_n).T;D[kl]=frame(E-J,n)@frame(s.dirr(kl),rest_n).T
        return J,E
