"""Cuts the rendered shots into the films of the LED board and packs picture and masks into one frame.
   python edit.py FRAMES OUT [id ...]     FRAMES/<shot>/c0000.png colour, m0000.png masks (batting side left, fielding side right).
   A film frame is 960 x 810: the picture, and under it both masks at half size. Every film comes as H.264 (all TVs) and VP9 (browsers without H.264)."""
import os,subprocess,sys
from PIL import Image
FPS=25;W,H=960,540
OPEN=[('c1',.6),('c2',.6),('c3',.6),('c4',.6),('c5',.6),('runup',1.1),('deliver',1.2),('swing',1.9),('soar',.6),('heroa',1.8),('herob',2.3),('faceoff',2.7)]
FILM={ # (shot, from, to) in seconds
 'face':[(s,0,d) for s,d in OPEN],
 'four':[('e4',0,2.08),('heroa',0,1.8)],'six':[('e6',0,2.08),('efifty',.08,2.0)],
 'bowled':[('ebowl',0,.8),('ebowled',0,2.0),('eroar',0,1.4)],
 'caught':[('e6',.72,1.44),('ecatch',0,2.08),('eroar',0,1.4)],
 'lbw':[('ebowl',.16,.8),('elbw',0,1.36),('eappeal',0,1.6)],
 'run_out':[('e4',.72,1.44),('erun',0,1.88),('eroar',0,1.4)],
 'stumped':[('ebowl',.16,.8),('estump',0,1.88),('eroar',0,1.4)],
 'hit_wicket':[('ebowl',.24,.8),('ehw',0,1.88),('eroar',0,1.4)],
 'other':[('eroar',0,1.4)],
 'hattrick':[('ebowled',0,.88),('ehw',.48,.96),('estump',.44,1.04),('eroar',0,1.4)],
 'fifty':[('efifty',0,2.0),('heroa',0,1.8)],'wide':[('ewide',0,1.68)],'nb':[('enb',0,1.6)],'fh':[('efh',0,1.36),('e6',0,1.84)]}
def frames(cut):
    for s,a,b in cut:
        for i in range(round(a*FPS),round(b*FPS)):yield s,i
def pack(src,s,i):
    c=Image.open(f'{src}/{s}/c{i:04d}.png').convert('RGB').resize((W,H),Image.LANCZOS);m=Image.open(f'{src}/{s}/m{i:04d}.png').convert('L');f=Image.new('RGB',(W,H*3//2));f.paste(c,(0,0))
    w=m.width//2
    for k in(0,1):f.paste(m.crop((k*w,0,(k+1)*w,m.height)).resize((W//2,H//2),Image.LANCZOS).convert('RGB'),(k*W//2,H))
    return f
def make(src,out,id):
    L=list(frames(FILM[id]));lack=sorted({s for s,i in L if not os.path.exists(f'{src}/{s}/m{i:04d}.png')})
    if lack:print(id,'waits for',*lack);return
    n=f'{W}x{H*3//2}';raw=['-f','rawvideo','-pix_fmt','rgb24','-s',n,'-r',str(FPS),'-i','-'];col=['-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-an']
    p=subprocess.Popen(['ffmpeg','-loglevel','error','-y',*raw,*col,'-c:v','libx264','-preset','slow','-crf','25','-profile:v','high','-level','3.1','-g','50','-movflags','+faststart',f'{out}/{id}.mp4',*col,'-c:v','libvpx-vp9','-crf','35','-b:v','0','-row-mt','1','-cpu-used','2','-g','50',f'{out}/{id}.webm'],stdin=subprocess.PIPE)
    for s,i in L:f=pack(src,s,i);p.stdin.write(f.tobytes())
    p.stdin.close()
    if p.wait():raise SystemExit(f'{id}: ffmpeg failed')
    if id=='face':f.save(f'{out}/face-end.webp',quality=82)
    print(id,f'{len(L)/FPS:.2f} s',*(f'{os.path.getsize(f"{out}/{id}.{x}")//1024} KB' for x in('mp4','webm')),flush=True)
if __name__=='__main__':
    src,out=sys.argv[1:3]
    for id in sys.argv[3:] or FILM:make(src,out,id)
