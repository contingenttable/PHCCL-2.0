from PIL import Image,ImageDraw,ImageFont,ImageFilter
import numpy as np
D='/tmp/b3d/deb/usr/share/makehuman/data/';N=2048
def kit(num,out):
    ao=np.array(Image.open(D+'clothes/male_casualsuit02/male_casualsuit02_ao.png').convert('L')).astype(float)/255
    col=Image.new('RGB',(N,N),(205,205,207));msk=Image.new('L',(N,N),255);d=ImageDraw.Draw(col);m=ImageDraw.Draw(msk)
    navy=(17,23,42);gold=(190,150,84);white=(240,240,240)
    def poly(p,c,t=0):d.polygon(p,fill=c);m.polygon(p,fill=t)
    rect=lambda x0,y0,x1,y1,c:poly([(x0,y0),(x1,y0),(x1,y1),(x0,y1)],c)
    for x0,x1 in((0,690),(840,1460)):
        for k in range(9):
            y=520+k*40;w=24-k*2.2;c=(152+k*5,)*3
            d.polygon([(x0,y+130),((x0+x1)//2,y),(x1,y+130),(x1,y+130+w),((x0+x1)//2,y+w),(x0,y+130+w)],fill=c)
        w=92;s=26
        poly([(x0,335),(x0+w,335),(x0+w-s,850),(x0,850)],navy);poly([(x1,335),(x1-w,335),(x1-w+s,850),(x1,850)],navy)
        poly([(x0+w,335),(x0+w+7,335),(x0+w-s+7,850),(x0+w-s,850)],gold);poly([(x1-w,335),(x1-w-7,335),(x1-w+s-7,850),(x1-w+s,850)],gold)
    for y0,y1 in((150,810),(1250,1910)):
        c=y0+(y1-y0)*.62;rect(1465,c,N,y1+30,navy);rect(1465,c-9,N,c-2,gold)
    rect(0,846,1475,N,navy)
    f=lambda s:ImageFont.truetype('/tmp/b3d/led-barlow-condensed.ttf',s)
    def text(cx,y,t,s,c,sp=0):
        ft=f(s);x=cx-(sum(ft.getlength(q)+sp for q in t)-sp)/2
        for q in t:
            for dr,fl in((d,c),(m,0)):dr.text((x,y),q,font=ft,fill=fl,stroke_width=1,stroke_fill=fl)
            x+=ft.getlength(q)+sp
    text(1148,250,'PHCCL',128,white,9);text(1148,372,str(num),84,white);text(340,150,str(num),420,white)
    a=np.array(col).astype(float)*(.4+.6*ao)[...,None]
    Image.fromarray(np.clip(a,0,255).astype('uint8')).save(out+'_c.png');msk.save(out+'_m.png')
kit(11,'/tmp/b3d/kit_a');kit(23,'/tmp/b3d/kit_b')
s=np.array(Image.open('/tmp/b3d/shoe.png')).astype(float);g=s.mean(2,keepdims=True);sat=s.max(2)-s.min(2);k=np.clip((sat-8)/14,0,1)[...,None];Image.fromarray(np.clip(s*(1-k)+g*k*np.array([.5,.6,.95]),0,255).astype('uint8')).save('/tmp/b3d/shoe.png')
