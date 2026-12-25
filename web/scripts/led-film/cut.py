"""Cuts the real clips into the films of the LED board: python3 cut.py CLIPS OUT [id ...]
   CLIPS holds <number>.mp4 of pexels.com/video/<number> (free licence, not kept in the repository): 37317943 bowler, 36188658 and 32543231 batters."""
import subprocess,sys,os
V=sys.argv.pop(1)+'/';B='37317943';S='36188658';G='32543231'
# grade per source: bring three cameras to one warm daylight look
GR={B:'eq=contrast=1.08:brightness=0.02:saturation=1.15:gamma=1.12',S:'eq=contrast=1.14:brightness=0.03:saturation=1.18:gamma=1.10',G:'eq=contrast=1.12:brightness=0.03:gamma=1.22:saturation=1.35,colorbalance=rs=.02:gs=.00:bs=-.02:rm=-.04:bm=.07:rh=-.05:bh=.06'}
# (source, start s, length s on screen, speed, crop w:h:x:y)
C={
'face':[(B,3.6,.6,2.2,(900,506,180,790)),(S,1.0,.6,1,(480,270,860,470)),(G,.6,.6,1,(640,360,130,400)),(B,6.0,.6,2.4,(1080,608,0,800)),(S,2.4,.6,1,(640,360,540,290)),
 (B,2.2,1.1,3,(1080,608,0,790)),(B,7.6,1.2,3,(1080,608,0,740)),(S,4.85,1.9,.5,(1100,619,300,200)),(G,2.6,.6,1,(900,506,60,280)),
 (G,4.7,1.8,1,(760,428,0,360)),(B,.1,2.3,1,(1080,608,0,790)),(S,.1,2.7,1,(1400,788,120,90))],
'four':[(G,1.8,3.88,1,(1150,647,0,330))],
'six':[(S,5.05,4.0,.6,(1100,619,300,200))],
'fifty':[(G,3.2,3.8,1,(760,428,0,350))],
'wicket':[(B,3.0,.9,3,(1080,608,0,790)),(B,7.6,3.1,2.2,(1080,608,0,740))],
'wide':[(B,8.4,1.7,1.9,(1080,608,0,740))],
'nb':[(B,8.2,1.7,1.3,(760,428,200,1040))],
'fh':[(S,3.4,3.2,1,(1000,562,340,220))],
}
def make(out,id):
    a=['ffmpeg','-loglevel','error','-y'];f=[]
    for i,(s,t,d,sp,(w,h,x,y)) in enumerate(C[id]):
        a+=['-ss',f'{t}','-t',f'{d*sp+.3}','-i',V+s+'.mp4']
        mi=''
        f.append(f'[{i}:v]crop={w}:{h}:{x}:{y},{mi}setpts=(PTS-STARTPTS)/{sp},fps=25,trim=0:{d},setpts=PTS-STARTPTS,scale=1280:720:flags=lanczos,setsar=1,{GR[s]},unsharp=5:5:.5[v{i}]')
    n=len(C[id]);f.append(''.join(f'[v{i}]' for i in range(n))+f'concat=n={n}:v=1:a=0,format=yuv420p,split[p][q]')
    a+=['-filter_complex',';'.join(f)]
    a+=['-map','[p]','-c:v','libx264','-preset','slow','-crf','29','-profile:v','high','-g','50','-movflags','+faststart',f'{out}/{id}.mp4','-map','[q]','-c:v','libvpx-vp9','-crf','40','-b:v','0','-row-mt','1','-cpu-used','4','-g','50',f'{out}/{id}.webm']
    subprocess.run(a,check=True);
    if id=='face':subprocess.run(['ffmpeg','-loglevel','error','-y','-sseof','-0.1','-i',f'{out}/face.mp4','-frames:v','1','-c:v','libwebp','-quality','80',f'{out}/face-end.webp'],check=True)
    print(id,os.path.getsize(f'{out}/{id}.mp4')//1024,'KB',subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f'{out}/{id}.mp4'],capture_output=True,text=True).stdout.strip())
out=sys.argv[1]
for i in sys.argv[2:] or C:make(out,i)
