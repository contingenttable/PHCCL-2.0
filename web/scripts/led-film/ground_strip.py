import sys,os;sys.path.insert(0,'/tmp/b3d')
from shots import *
setup(5120,2560,16,FPS,0.);sc=bpy.context.scene;cam=sc.camera;world((),blades=10,sun=(34,205));c=cam.data
cam.location=(0,0,1.45);cam.rotation_mode='XYZ';cam.rotation_euler=(math.pi/2,0,0);c.type='PANO'
try:c.panorama_type='EQUIRECTANGULAR'
except Exception:c.cycles.panorama_type='EQUIRECTANGULAR'
c.dof.use_dof=False;c.clip_end=5000;sc.render.use_motion_blur=False
r=sc.render;r.use_border=True;r.use_crop_to_border=True;r.border_min_x=0;r.border_max_x=1;r.border_min_y=.5-8/180;r.border_max_y=.5+22/180;sc.frame_set(1);sc.render.filepath='/tmp/b3d/out/strip.exr';bpy.ops.render.render(write_still=True)
from post import read,grade
from PIL import Image
a,m=read(sc.render.filepath);np.save('/tmp/b3d/out/strip.npy',a.astype('float32'));Image.fromarray(grade(a,1.,0)).save('/tmp/b3d/out/strip.png');print('OK',a.shape,flush=True);os._exit(0)
