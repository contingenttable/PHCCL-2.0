import OpenEXR,numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter,zoom
def read(p):
    f=OpenEXR.File(p,separate_channels=True);c=f.channels();g=lambda s:next(np.asarray(v.pixels,dtype=np.float32) for k,v in c.items() if k.endswith(s))
    rgb=np.stack([g('Combined.R'),g('Combined.G'),g('Combined.B')],2);ks=list(c);m=[]
    for n in('kit_a','kit_b'):
        k=[x for x in ks if n in x];m.append(np.asarray(c[k[0]].pixels,dtype=np.float32) if k else np.zeros(rgb.shape[:2],np.float32))
    return rgb,m
def glare(a,k=1.):            # what a real lens does with floodlights: glow, wide veil, a thin streak
    h,w=a.shape[:2];b=np.clip(a-1.15,0,12);s=np.stack([b[::4,::4,i] for i in range(3)],2);o=np.zeros_like(s)
    for sg,wt in((2.,.16),(8,.09),(34,.05)):o+=np.stack([gaussian_filter(s[...,i],sg) for i in range(3)],2)*wt
    o+=np.stack([gaussian_filter(s[...,i],(.7,46)) for i in range(3)],2)*np.array([.004,.006,.012]);o=np.stack([zoom(o[...,i],(h/s.shape[0],w/s.shape[1]),order=1)[:h,:w] for i in range(3)],2);return a+o*k
def grade(a,ex=1.,seed=0,haze=.0):
    a=glare(a)*ex;a=a+haze*np.array([.05,.075,.13]);h,w=a.shape[:2]
    x=a*.88*np.array([1.03,1.,.955]);y=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);y=np.clip(y,0,1);l=y@np.array([.21,.72,.07]);y=l[...,None]+(y-l[...,None])*1.10
    y=y+np.array([-.006,.000,.014])*(1-l[...,None])**3+np.array([.012,.004,-.012])*l[...,None]
    yy,xx=np.mgrid[-1:1:h*1j,-1:1:w*1j];y*=(1-.22*np.clip((xx**2*.8+yy**2*.7),0,1.4)**1.5)[...,None]
    y=np.clip(y,0,1)**(1/2.2);r=np.random.default_rng(seed).normal(0,.006,(h,w));y+=gaussian_filter(r,.6)[...,None]*1.6
    return (np.clip(y,0,1)*255+.5).astype(np.uint8)
