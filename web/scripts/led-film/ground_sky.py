import sys,os;sys.path.insert(0,'/tmp/b3d')
from shots import *
setup(2560,1280,14,FPS,0.);sc=bpy.context.scene;cam=sc.camera;world((),blades=10,sun=(34,205));c=cam.data
cam.location=(0,0,1.45);cam.rotation_mode='XYZ';cam.rotation_euler=(math.pi/2,0,0);c.type='PANO'
try:c.panorama_type='EQUIRECTANGULAR'
except Exception:c.cycles.panorama_type='EQUIRECTANGULAR'
c.dof.use_dof=False;c.clip_end=5000;sc.render.use_motion_blur=False
sc.frame_set(1);sc.render.filepath='/tmp/b3d/out/pano.exr';bpy.ops.render.render(write_still=True)
from post import read,grade
from PIL import Image
a,m=read(sc.render.filepath);np.save('/tmp/b3d/out/pano.npy',a.astype('float32'));Image.fromarray(grade(a,1.,0)).save('/tmp/b3d/out/pano.png');print('OK',a.shape,flush=True);os._exit(0)
