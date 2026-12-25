import sys,time,os;sys.path.insert(0,'/tmp/b3d')
from shots import *
import evs
name=sys.argv[1];spp=int(sys.argv[2]);W=int(sys.argv[3]);sel=sys.argv[4]          # sel: s:<t,t,..> stills | a:<k>/<n> every n-th frame from k
c=S[name];s=c();setup(W,W*9//16,spp,FPS,c.blur);cam=bpy.context.scene.camera;world(c.grass,blades=26000,sun=getattr(c,'sun',None));s.build();PRE=c.pre;N=int(round(c.dur*FPS))
for f in range(1,N+PRE+2):
    t=(f-1-PRE)/FPS;s.at(f,t,cam)
sc=bpy.context.scene;sc.frame_start=1;sc.frame_end=N+PRE+1
if 'nosim' not in sys.argv:
    for k in c.sims:drape(getattr(s,k),1,N+PRE+1)
if sel[0]=='s':F=[int(round(float(t)*FPS))+1+PRE for t in sel[2:].split(',')]
else:k,n=map(int,sel[2:].split('/'));F=[PRE+1+i for i in range(N) if i%n==k]
print('READY',flush=True);d=f'/tmp/b3d/fr/{name}';os.makedirs(d,exist_ok=True);cur=0;t0=time.time()
from post import read,grade
from PIL import Image
T=[]
for f in F:
    if c.sims and 'nosim' not in sys.argv:
        for g in range(cur+1,f):sc.frame_set(g)
        cur=f
    sc.frame_set(f);t1=time.time();sc.render.filepath=f'{d}/x{f-PRE-1:04d}.exr';bpy.ops.render.render(write_still=True);T.append(time.time()-t1)
    a,m=read(sc.render.filepath);i=f-PRE-1;Image.fromarray(grade(a,c.ex,i)).save(f'{d}/c{i:04d}.png');M=np.concatenate([np.clip(x,0,1)[::2,::2] for x in m],1);Image.fromarray((M*255).astype('uint8')).save(f'{d}/m{i:04d}.png');os.remove(sc.render.filepath)
    if len(T)==1 or len(T)%10==0:print('FR',name,i,'sec',round(T[-1],2),'total',round(time.time()-t0),flush=True)

print('DONE',name,round(time.time()-t0),flush=True);os._exit(0)
