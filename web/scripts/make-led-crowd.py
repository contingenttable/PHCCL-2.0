"""The crowd of the LED board: mixes real stadium recordings into the files the board plays.
   python3 scripts/make-led-crowd.py SOURCES led3d/audio
   SOURCES holds free effects of mixkit.co, named by their number there (462.mp3 ...). The recordings themselves are not in the repository:
   their licence allows them inside a finished work, not to be passed on as they are.
   462 huge crowd cheering victory, 3022 stadium joy shouting crowd, 504 rhythmic applause and cheering, 610 cheering crowd loud whistle,
   363 stadium applause, drums and chants, 438 crowd chanting at stadium, 2110 crowd yelling at stadium, 2111 crowd at the stadium."""
import subprocess,sys
SRC,OUT=sys.argv[1:3]
# name: length s, fade in, fade out from, ceiling, [(source, from, to, loudness, starts at)]
MIX={
 'roar':(6.2,.08,3.6,.8,[(462,.35,6.5,.75,0),(3022,2.4,9,1,0)]),
 'cheer':(4.5,.1,2.3,.75,[(3022,5,9.5,1.3,0),(504,.6,5.1,1.4,0)]),
 'applause':(6.6,.25,4,.7,[(504,.4,7,2.2,0),(610,.4,7,1.8,0)]),
 'ooh':(4,.1,2,.7,[(2110,.3,4.3,1.1,0)]),
 'achieve':(8,.15,5,.8,[(363,0,8,1,0),(462,.35,8,.55,0)]),
 'triumph':(11,.2,8,.8,[(363,0,11,1.1,0),(462,.35,9,.7,3.3),(438,0,11,.5,0)]),
 # the opening: drums and chants, lower while the bowler runs in, a roar at the hit (6.6 s) and at the face-off (12.6 s)
 'opening':(17.6,.12,15.6,.8,[(363,0,3,1.15,0),(363,2.4,6.9,.5,2.4),(363,6.2,17.3,.8,6.2),(2111,0,5,.8,0),(438,0,10.6,.38,7),(462,.35,6,.62,6.62),(3022,2.4,7.5,1.3,12.5)]),
}
for name,(dur,fi,fo,top,parts) in MIX.items():
    a=['ffmpeg','-loglevel','error','-y'];f=[]
    for i,(s,t0,t1,g,at) in enumerate(parts):
        n=t1-t0;a+=['-i',f'{SRC}/{s}.mp3']
        f.append(f'[{i}]atrim={t0:.2f}:{t1:.2f},asetpts=PTS-STARTPTS,afade=t=in:d=0.10,afade=t=out:st={max(0,n-.6):.2f}:d=0.6,volume={g:.2f},adelay={round(at*1000)}:all=1[a{i}]')
    f.append(''.join(f'[a{i}]' for i in range(len(parts)))+f'amix={len(parts)}:normalize=0:duration=longest,atrim=0:{dur},afade=t=in:d={fi:.2f},afade=t=out:st={fo:.2f}:d={dur-fo:.2f},alimiter=limit={top:.2f}:level=0[o]')
    subprocess.run(a+['-filter_complex',';'.join(f),'-map','[o]','-ar','44100','-ac','2','-b:a','96k','-map_metadata','-1',f'{OUT}/{name}.mp3'],check=True)
