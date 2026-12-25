import sys;sys.path.insert(0,'/tmp/b3d')
import numpy as np;from post import grade;from PIL import Image
import post;post.glare=lambda a,k=1.:a
def g(a):
    h,w=a.shape[:2];x=np.clip(a,0,None)*.88*np.array([1.03,1.,.955]);y=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);y=np.clip(y,0,1);l=y@np.array([.21,.72,.07]);y=l[...,None]+(y-l[...,None])*1.10
    return np.clip(y,0,1)**(1/2.2)
P=g(np.load('out/pano.npy'));S=g(np.load('out/strip.npy'));print(P.shape,S.shape)
W,H=4096,896;o=np.zeros((H,W,3),np.float32)
from scipy.ndimage import map_coordinates
v=(np.arange(H)+.5)/H;e=v**2*96-6;xs=(np.arange(W)+.5)/W
def smp(I,rows):
    yy,xx=np.meshgrid(rows,xs*I.shape[1]-.5,indexing='ij');return np.stack([map_coordinates(I[...,c],[yy,xx],order=1,mode='grid-wrap') for c in range(3)],2)
rp=np.clip((90-e)/180*P.shape[0]-.5,0,P.shape[0]-1);rs=np.clip((22-e)/30*S.shape[0]-.5,0,S.shape[0]-1)
k=np.clip((20-e)/4,0,1)[:,None,None];o=smp(P,rp)*(1-k)+smp(S,rs)*k
Image.fromarray((np.clip(o[::-1],0,1)*255+.5).astype('uint8')).save('out/ground.webp',quality=80,method=6)
