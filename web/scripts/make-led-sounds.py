"""Makes every sound of the LED board from nothing: no recordings, no samples, so there is nothing to license.
Wood, felt and metal are sums of ringing modes; the crowd is some hundreds of separate synthetic voices with vowels; the applause is separate pairs of hands.
Run: python3 scripts/make-led-sounds.py   (needs numpy, scipy and ffmpeg). Writes led3d/audio/*.mp3. The result is the same every time."""
import numpy as np, subprocess, os, sys
from scipy.signal import lfilter, butter, sosfilt, fftconvolve
SR=44100
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','led3d','audio')
R=np.random.default_rng(1983)
n_=lambda s:int(s*SR)
t_=lambda s:np.arange(n_(s))/SR
def band(x,lo=None,hi=None,o=2):
    if lo and hi: s=butter(o,[lo,hi],'band',fs=SR,output='sos')
    elif lo: s=butter(o,lo,'high',fs=SR,output='sos')
    else: s=butter(o,hi,'low',fs=SR,output='sos')
    return sosfilt(s,x)
noise=lambda s:R.standard_normal(n_(s))
def modes(s,fs,ds,am,bend=0):
    t=t_(s);x=np.zeros_like(t)
    for f,d,a in zip(fs,ds,am): x+=a*np.sin(2*np.pi*f*(t-bend*np.exp(-t*60)/60)+R.uniform(0,.6))*np.exp(-t/d)
    return x*np.minimum(1,t/.0006)
def put(dst,src,at,g=1,pan=0):
    i=n_(at);k=min(len(src),len(dst)-i)
    if k<=0:return
    a=(pan+1)*np.pi/4
    dst[i:i+k,0]+=src[:k]*g*np.cos(a)*1.414;dst[i:i+k,1]+=src[:k]*g*np.sin(a)*1.414
def st(s): return np.zeros((n_(s),2))
def env(s,a,d,curve=1.6):
    t=t_(s);return np.minimum(1,t/a)**curve*np.where(t>s-d,np.clip((s-t)/d,0,1)**1.5,1)
def hall(x,wet=.25,rt=1.9,pre=.028,dark=4200):
    """an open ground: a short gap, a few hard echoes from the stands, then a dark tail"""
    n=n_(rt*1.1);t=np.arange(n)/SR;ir=np.zeros((n,2))
    for c in (0,1):
        q=R.standard_normal(n);low=band(q,hi=900)*2.1;mid=band(q,900,dark)
        ir[:,c]=low*np.exp(-t*6.9/rt)+mid*np.exp(-t*6.9/(rt*.62))
        for d,g in ((.031,3),(.047,2.4),(.083,1.9),(.121,1.3),(.19,.9)): ir[n_(d+R.uniform(0,.006)),c]+=g*8
    ir*=np.minimum(1,t/.004)[:,None];ir/=np.sqrt((ir**2).sum(0));p=n_(pre)
    y=np.zeros((len(x)+n+p,2));y[:len(x)]=x
    for c in (0,1): y[p:p+len(x)+n-1,c]+=wet*fftconvolve(x[:,c],ir[:,c])
    return y
def save(name,x,peak=.89,rate='112k',trim=None,fade=.12):
    if x.ndim==1:x=np.stack([x,x],1)
    if trim:x=x[:n_(trim)]
    f=n_(fade);x=x.copy();x[-f:]*=np.linspace(1,0,f)[:,None]**1.5
    x=band(x.T,28).T;x=np.tanh(x/np.abs(x).max()*1.15);x*=peak/np.abs(x).max()
    p=os.path.join(OUT,name+'.mp3')
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-c:a','libmp3lame','-b:a',rate,'-map_metadata','-1','-id3v2_version','0',p],input=x.astype('<f4').tobytes(),check=True)
    print(f'{name:10s} {len(x)/SR:5.2f}s {os.path.getsize(p)/1024:6.1f} KB  rms {20*np.log10(np.sqrt((x**2).mean())):6.1f} dB')

# ---------- bat, ball, stumps ----------
def felt(s=.05,f=1500,d=.007): t=t_(s);return band(noise(s),180,f)*np.exp(-t/d)
def bat(p=1,body=1):
    """a soft tennis ball is squashed against willow: a round, hollow knock with a short puff of felt, not the crack of leather"""
    x=st(.55);w=modes(.5,[168,322,498,815,1190,1730],[.075,.06,.042,.026,.016,.009],[.9*body,1,.72,.42*p,.24*p,.12*p],bend=.5)
    b=modes(.3,[96],[.05],[1.1*body],bend=2.5)
    put(x,w,0);put(x,b,0,.8);put(x,felt(.09,2600,.011),0,1.1*p);put(x,felt(.03,6000,.002),0,.7*p);put(x,modes(.12,[415,640],[.02,.014],[.3,.2]),.006,1,.2);return x
save('bat',hall(bat(),.16,1.3),trim=1.5)
save('batbig',hall(bat(1.35,1.5),.3,2.2),trim=2.2)
def bounce(g=1): x=st(.3);put(x,modes(.28,[128,236,391],[.05,.034,.018],[1,.6,.25],bend=2),0,g);put(x,felt(.06,1300,.009),0,.9*g);return x
save('bounce',hall(bounce(),.1,.9),trim=.8)
def grass(s,rate):
    """many short blades brushed one after another, over a soft rolling hush"""
    x=st(s);e=env(s,.12,s*.55);put(x,band(noise(s),1700,6800)*e*(.55+.45*band(np.abs(noise(s)),hi=22)*4),0,.12)
    put(x,band(noise(s),130,520)*e,0,.16)
    for _ in range(int(rate*s)):
        a=R.uniform(0,s-.05);f=R.uniform(2200,6000);k=band(noise(.03),f*.7,f*1.3)*np.exp(-t_(.03)/R.uniform(.002,.007));put(x,k,a,R.uniform(.1,.7)*np.interp(a,[0,.1,s*.4,s],[0,1,.8,0]),R.uniform(-.6,.6))
    return x
save('grass',hall(grass(1.9,130),.08,.8),trim=2.1,peak=.7)
def stump(f,g=1,d=1): return modes(.5,[f,f*2.71,f*5.15,f*8.2],[.085*d,.042*d,.02*d,.01],[1,.62,.34,.14])*g
def wicket():
    x=st(1.9);put(x,felt(.05,2600,.006),0,1.2);put(x,modes(.2,[110],[.05],[1.2],bend=3),0)
    for i,(f,p) in enumerate(((392,-.25),(441,.1),(367,.3))): put(x,stump(f,1.1-.2*i,1.1),i*.013,1,p)
    for a,f,g in ((.05,1240,.5),(.085,1420,.45),(.17,980,.3),(.26,455,.34),(.41,1310,.3),(.55,420,.42),(.58,1500,.24),(.66,980,.2),(.74,402,.24),(.83,1360,.16),(.93,450,.12),(1.06,1290,.08)): put(x,stump(f*R.uniform(.98,1.02),g,.6),a,1,R.uniform(-.7,.7))
    put(x,felt(.05,900,.012),.56,.8);return x
save('stumps',hall(wicket(),.22,1.8),trim=2.6)
def bails():
    x=st(1.1)
    for a,f,g in ((0,905,1),(.018,1230,.8),(.06,1480,.5),(.31,1190,.4),(.38,1420,.3),(.47,1110,.2),(.6,1390,.12)): put(x,stump(f,g,.62),a,1,R.uniform(-.5,.5))
    put(x,felt(.03,2600,.005),0,.8);return x
save('bails',hall(bails(),.2,1.5),trim=1.9)
def pad(): x=st(.4);put(x,modes(.35,[88,151,243],[.075,.05,.03],[1.2,.8,.4],bend=2),0);put(x,felt(.12,850,.024),0,1.8);put(x,felt(.03,2600,.004),0,.5);return x
save('pad',hall(pad(),.16,1.2),trim=1.2)
def palms(): x=st(.35);put(x,felt(.07,2100,.013),0,2);put(x,modes(.2,[142,287],[.03,.018],[.8,.4],bend=1.5),0);put(x,felt(.05,3200,.005),.018,.9,.3);return x
save('catch',hall(palms(),.2,1.4),trim=1.2)
def step(): x=st(.6);put(x,modes(.3,[74,122],[.06,.035],[1.3,.6],bend=2),0);put(x,felt(.14,1100,.03),0,1.3);put(x,grass(.4,140)[:,0],.02,1.2);return x
save('step',hall(step(),.12,1),trim=1.1)
def coin():
    x=st(2.6);f=[3105,5240,7890,10150]
    put(x,modes(1.6,f,[.55,.3,.17,.08],[.6,.42,.2,.1]),0,.5)
    t=t_(1.55);put(x,band(noise(1.55),1800,5200)*(np.sin(2*np.pi*11*t)**8)*env(1.55,.1,.5),.08,.05)
    for a,g in ((1.7,.8),(1.83,.42),(1.93,.25),(2.0,.16),(2.05,.1),(2.09,.07)): put(x,modes(.5,f,[.12,.07,.04,.02],[.7,.45,.2,.1]),a,g*.6);put(x,felt(.03,700,.006),a,g*1.2)
    return x
save('coin',hall(coin(),.15,1.3),trim=3)
# ---------- air, weight, metal ----------
def swept(s,f0,f1,w,shape):
    """noise through a band that moves, in overlapping grains"""
    n=n_(s);x=np.zeros(n);h=1024;win=np.hanning(h*2);src=noise(s+.1)
    for i in range(0,n-h*2,h):
        k=i/n;f=f0*(f1/f0)**shape(k);g=src[i:i+h*2]*win;F=np.fft.rfft(g);q=np.fft.rfftfreq(h*2,1/SR)+1;F*=np.exp(-(np.log2(q/f)/w)**2);x[i:i+h*2]+=np.fft.irfft(F)
    return x
def whoosh(s,peak,f=(160,1500),w=1.1):
    x=st(s);t=t_(s)/s;e=np.where(t<peak,(t/peak)**2.4,((1-t)/(1-peak))**2.2)
    for p,k in ((-1,1),(1,1.13)):
        a=swept(s,f[0]*k,f[1]*k,w,lambda u:np.sin(min(1,u/peak/1.0)*np.pi/2) if u<peak else 1-.6*(u-peak)/(1-peak));put(x,a*e,0,1,p*.7)
    return x
save('whoosh',hall(whoosh(.75,.55),.12,1.1),trim=1.3,peak=.75)
save('rise',hall(whoosh(1.9,.9,(90,2300),1.2),.2,1.8),trim=2.8,peak=.75)
def boom(s=2.2,f=(92,41)):
    t=t_(s);ph=2*np.pi*np.cumsum(f[1]+(f[0]-f[1])*np.exp(-t*13))/SR;x=st(s);b=np.tanh(1.4*np.sin(ph)*np.exp(-t/.52))
    put(x,b*np.minimum(1,t/.004),0);put(x,band(noise(.5),40,240)*np.exp(-t_(.5)/.08),0,.9);put(x,modes(.4,[61,97],[.2,.12],[.5,.3]),0);return x
save('boom',hall(boom(),.18,2),trim=2.8)
def metal(s=2.8,base=196,soft=1):
    """a heavy plate set down and left to ring: uneven partials, a slow beat between the two sides"""
    x=st(s);r=[1,1.52,2.24,2.91,3.73,4.61,5.42,6.88,8.31]
    for p,k in ((-.8,1),(.8,1.0045)):
        put(x,modes(s,[base*k*q for q in r],[1.5/(1+i*.45) for i in range(9)],[1/(1+i*.62)*(.5 if i>4 else 1) for i in range(9)]),0,.5,p)
    put(x,felt(.08,3600,.01),0,.6*soft);put(x,band(noise(.9),4200,9000)*np.exp(-t_(.9)/.22),.0,.05);put(x,modes(.3,[74],[.1],[1],bend=2),0,.8*soft);return x
save('metal',hall(metal(),.3,2.6),trim=3.6,peak=.8)
save('clash',hall(metal(2.6,131,1.7)+np.pad(metal(2.2,233,1.6),((0,n_(.4)),(0,0)))*.6,.28,2.4),trim=3.4)
def gleam():
    x=st(2.4);t=t_(2.2)
    for i in range(26): f=R.choice([2093,2349,2794,3136,3520,4186])*R.uniform(.996,1.004);put(x,modes(1.1,[f,f*2.76],[.35,.09],[.3,.08]),R.beta(2,2.6)*1.1,R.uniform(.2,.8),R.uniform(-.9,.9))
    put(x,swept(2.2,900,5200,.7,lambda u:u)*np.sin(np.pi*np.clip(t/2.2,0,1))**2,0,.5);return x
save('gleam',hall(gleam(),.4,2.4),trim=3,peak=.55)
def tick(): x=st(.7);put(x,modes(.6,[58,116],[.2,.08],[1.2,.4],bend=3),0);put(x,stump(620,.5,.7),0);put(x,felt(.03,1500,.004),0,.5);return x
save('tick',hall(tick(),.2,1.5),trim=1.4)
def heart(s=4.2):
    x=st(s);t=t_(s)
    for a in (0.05,1.05,2.05,3.05):
        for d,g in ((0,1),(.23,.7)): put(x,modes(.5,[52,78],[.12,.06],[1.2,.5],bend=3),a+d,g)
    for f,p in ((55,-.5),(55.4,.5),(82.5,0),(110.3,.3)): put(x,np.sin(2*np.pi*f*t+.5*np.sin(2*np.pi*.7*t))*env(s,1.6,1.2),0,.13,p)
    put(x,band(noise(s),200,700)*env(s,2.6,.8),0,.05);return x
save('tension',hall(heart(),.25,2.2),trim=5)
def timp(f,g=1): return (modes(1.6,[f,f*1.5,f*1.98,f*2.44,f*2.9],[.62,.4,.28,.18,.12],[1,.62,.4,.22,.12],bend=.6)+np.pad(felt(.08,700,.016),(0,n_(1.6)-n_(.08)))*.9)*g
def roll(s=2.4):
    x=st(s+1.4);a=0;i=0
    while a<s: k=a/s;put(x,timp([65.4,98][i%7==6]),a,.12+.8*k**2,R.uniform(-.3,.3));a+=.125-.055*k;i+=1
    return x
save('roll',hall(roll(),.22,2),trim=3.4)
# ---------- people ----------
VOW={'a':((760,90),(1220,110),(2600,170)),'e':((520,80),(1850,130),(2550,180)),'o':((480,80),(860,90),(2450,170)),'u':((340,70),(760,90),(2300,170))}
def reson(x,f,bw):
    r=np.exp(-np.pi*bw/SR);return lfilter([1-r],[1,-2*r*np.cos(2*np.pi*f/SR),r*r],x)
def voice(s,f0,contour,v,rough):
    t=t_(s);k=t/s;jit=np.interp(t,np.linspace(0,s,int(s*24)+2),np.cumsum(R.normal(0,.006,int(s*24)+2))*.6+R.normal(0,.008,int(s*24)+2))
    f=f0*np.interp(k,*contour)*(1+jit+.012*np.sin(2*np.pi*R.uniform(4.6,6.4)*t+R.uniform(0,6)));ph=np.cumsum(f)/SR+R.uniform();saw=2*(ph%1)-1
    src=np.diff(lfilter([.05],[1,-.95],saw+rough*R.standard_normal(len(t))),prepend=0)*14+rough*.4*R.standard_normal(len(t));y=0
    for (fr,bw),g in zip(VOW[v],(1,.75,.4)): y=y+reson(src,fr*R.uniform(.92,1.1),bw)*g
    return y/(np.sqrt((y**2).mean())+1e-9)
def crowd(s,N,vowels,contour,on,hold,f=(115,250)):
    """N people, each with their own pitch, vowel, moment and place in the stand"""
    x=st(s)
    for i in range(N):
        a=max(0,R.gamma(2,on/2));d=min(s-a-.02,R.uniform(*hold))
        if d<.35:continue
        wom=R.random()<.3;p=R.uniform(*f)*(1.75 if wom else 1);y=voice(d,p,contour,R.choice(list(vowels)),R.uniform(.25,.9))*env(d,R.uniform(.06,.22),d*R.uniform(.35,.7));far=R.uniform(0,1);y=band(y,hi=5200-3400*far);put(x,y,a,(1-.65*far)*.09,R.uniform(-1,1))
    return x
def hands(s,N,on=.4):
    x=st(s)
    for i in range(N):
        a=R.uniform(0,on)+R.random()*.2;per=R.uniform(.17,.27);end=s*R.uniform(.6,.98);f=R.uniform(700,1900);p=R.uniform(-1,1);g=R.uniform(.25,1);m=n_(.028);sh=np.exp(-np.arange(m)/SR/R.uniform(.003,.007))
        while a<end-.05:
            k=band(R.standard_normal(m),f*.7,f*1.7)*sh;put(x,k,a,g*np.interp(a,[0,on+.5,s*.55,s],[.3,1,.85,.12]),p);a+=per*R.normal(1,.06)
    return x
murmur=lambda s:np.stack([band(noise(s),220,1500)*env(s,.5,s*.6) for _ in (0,1)],1)
def roar(s,N,**k):
    c=crowd(s,N,'aaaeo',([0,.12,.45,1],[.86,1.12,1.05,.82]),k.get('on',.35),(1.4,s*.8),(130,290));w=np.stack([band(noise(s),600,3600)*env(s,.25,s*.7) for _ in (0,1)],1);return c/np.abs(c).max()+w*.05+murmur(s)*.05
save('roar',hall(roar(5.4,300),.35,2.2),trim=6.2,rate='128k',fade=1.2)
save('cheer',hall(roar(3.6,150,on=.3),.3,2),trim=4.4,fade=1)
o=crowd(2.6,190,'oou',([0,.2,1],[1.12,1.02,.7]),.16,(1.1,2.1),(110,220));save('ooh',hall(o/np.abs(o).max()+murmur(2.6)*.04,.35,2),trim=3.6,fade=.8)
a=hands(5.2,150);save('applause',hall(a/np.abs(a).max()+murmur(5.2)*.012,.2,1.4),trim=5.8,rate='128k',peak=.7,fade=1.2)
# ---------- achievement: strings, low brass-like body, a wordless choir and timpani. The tune is ours. ----------
mid=lambda n:440*2**((n-69)/12)
def strings(notes,s,bright=1700,a=.25):
    x=st(s);t=t_(s)
    for n in notes:
        for v in range(7):
            f=mid(n)*2**(R.normal(0,5)/1200);ph=np.cumsum(f*(1+.0035*np.sin(2*np.pi*R.uniform(4.8,6)*t+R.uniform(0,6))))/SR+R.uniform();put(x,band(2*(ph%1)-1,hi=bright*(1+.25*v/7),o=1)*env(s,a*R.uniform(.7,1.4),min(1.4,s*.45),1),0,.05,R.uniform(-.8,.8))
    return x
def choir(notes,s):
    x=st(s)
    for n in notes:
        for v in range(5): put(x,voice(s,mid(n)*2**(R.normal(0,7)/1200),([0,1],[1,1]),R.choice(['a','o']),.12)*env(s,.5,min(1.6,s*.4),1),0,.022,R.uniform(-.7,.7))
    return x
def score(parts,s,hits):
    x=st(s)
    for at,d,ns,br in parts:
        i=n_(at)
        for y in (strings(ns,d,br),choir([n for n in ns if 55<=n<=74],d)): k=min(len(y),len(x)-i);x[i:i+k]+=y[:k]
    for at,f,g in hits: put(x,timp(f),at,.55*g)
    return x
save('achieve',hall(score([(0,1.1,[43,50,55,59,62],1100),(.85,1.2,[48,55,60,64,67],1500),(1.75,3.2,[43,50,55,62,67,71,74],2300)],5.2,((0,98,.7),(.85,65.4,.7),(1.62,98,.4),(1.75,98,1))),.32,2.6),trim=6.2,rate='128k',peak=.8,fade=1.2)
save('triumph',hall(score([(0,1.3,[41,48,53,57,60],1300),(1.1,1.3,[43,50,55,59,62],1500),(2.2,1.3,[45,52,57,60,64],1700),(3.2,1.2,[41,53,57,60,65],2000),(4.2,4.6,[36,48,55,60,64,67,72,76],2700)],9.4,((0,87.3,.7),(1.1,98,.7),(2.2,110,.7),(3.2,87.3,.6),(3.7,98,.4),(3.95,98,.5),(4.2,65.4,1.2),(6.2,65.4,.4))),.34,2.8),trim=10,rate='128k',peak=.82,fade=1.6)
save('duel',hall(score([(0,2.4,[38,45,50],700),(2.1,2.4,[36,43,51,55],900)],5,((0,73.4,1),(1.05,73.4,.5),(1.4,73.4,.6),(2.1,65.4,1),(3.1,65.4,.4))),.3,2.4),trim=5.4,peak=.78,fade=1)
# ---------- the match opening: 17.6 s on a beat of .6 s. War drums, a low engine of strings and brass, air pulled in before each blow. ----------
def lamp():
    """a big switch thrown far up a mast, and the hum that follows"""
    x=st(1.5);put(x,modes(.6,[71,143,388,911],[.16,.1,.05,.02],[1.2,.8,.5,.35],bend=2),0);put(x,felt(.07,3200,.008),0,1.6);t=t_(1.3);h=np.tanh(3*np.sin(2*np.pi*100*t))*np.exp(-t/.4);put(x,band(h,90,2400),.02,.16);return x
save('lamp',hall(lamp(),.45,2.6),trim=2.4)
def flame():
    s=1.7;x=st(s);t=t_(s);e=np.minimum(1,t/.035)*np.where(t<.7,1,np.exp(-(t-.7)/.2))
    for p in (-.6,.6): put(x,(band(noise(s),45,420)*1.5+band(noise(s),420,2600)*.4*(1+.5*band(noise(s),hi=18)*6))*e,0,.6,p)
    return x
save('flame',hall(flame(),.2,1.5),trim=2.4,peak=.8)
def drum(f=62,g=1):
    x=np.zeros(n_(1.3));a=modes(1.2,[f,f*1.59,f*2.14,f*2.65],[.34,.2,.13,.09],[1.5,.7,.42,.25],bend=2.5);x[:len(a)]+=a;b=felt(.12,1500,.02);x[:len(b)]+=b*1.5;return x*g
def braam(ns,s):
    """low brass that opens its bell: many detuned saws through a filter that rises and closes"""
    x=st(s);t=t_(s);cut=(lambda k:k)(np.minimum(1,t/.12)*np.exp(-t/(s*.55)))
    for n in ns:
        for v in range(6):
            f=mid(n)*2**(R.normal(0,8)/1200);saw=2*((f*t+R.uniform())%1)-1;lo=band(saw,hi=260);hi=band(saw,260,2100);put(x,np.tanh((lo+hi*cut*1.5)*1.2)*env(s,.03,s*.6,1),0,.09,R.uniform(-.8,.8))
    return x
def opening():
    B=.6;s=17.6;x=st(s+1.6)
    def add(y,at,g=1):
        i=n_(at);k=min(len(y),len(x)-i);x[i:i+k]+=y[:k]*g
    hit=lambda at,g=1:(put(x,drum(55),at,g,-.15),put(x,drum(73),at+.012,g*.7,.25),add(boom(1.6),at,g*.5))
    # dark: a drone and a pulse under the lamps
    t=t_(3);d=st(3)
    for f,p in ((36.7,0),(55,-.5),(55.3,.5),(73.4,.2)): put(d,np.tanh(2*np.sin(2*np.pi*f*t))*env(3,1.4,.25)*.2,0,1,p)
    add(d,0)
    for i in (1,2,3): put(x,drum(49),i*B,.55+.12*i)
    # engine from 3.0 to 11.4: sixteenths of low strings, war drums on the beat with a push before every second bar
    for b in range(5,19):
        at=b*B;put(x,drum(58 if b%2 else 49),at,.8,-.1)
        for q,g in ((.25,.22),(.5,.4),(.75,.3)): put(x,drum(98,g),at+q*B,1,.45 if q==.5 else -.45)
    root=lambda at:38 if at<7.7 else 34 if at<9.5 else 36
    a=3.0
    while a<11.35:
        i=round((a-3)/(B/4));n=root(a)+(12 if i%4==2 else 0);put(x,strings([n,n+7],.17,1500+110*(i%8),.006)[:,0]*(1.25 if i%4==0 else .8),a,1.5,-.35 if i%2 else .35);a+=B/4
    for at,ns in ((3.0,[26,38,45]),(4.8,[26,38,45,50]),(6.6,[29,41,48]),(7.8,[22,34,41,46]),(9.6,[24,36,43,48])): add(braam(ns,1.7),at,1.1);hit(at,1)
    # everything stops for a breath, a roll runs up, then they meet
    r=roll(1.1);add(r[:n_(1.2)]*np.linspace(1,.4,n_(1.2))[:,None],11.45,.8);w=whoosh(1.2,.96,(90,2600),1.2);add(w,11.4,.9)
    hit(12.6,1.5);add(braam([26,38,45,50,57],4.6),12.6,1.5);add(metal(3,131,1.4),12.6,.5)
    for at,ns,br in ((12.65,[38,45,50,57,62],2100),(14.4,[34,46,53,58,65],2100),(15.6,[36,48,55,60,67],2300)): add(strings(ns,2.4 if at<15 else 2.8,br,.08),at,1.2);add(choir([n for n in ns if n>=50],2.2),at,1)
    for at,g in ((13.8,.7),(14.1,.45),(14.4,1),(15.0,.5),(15.3,.5),(15.6,1),(16.2,1.1)): put(x,drum(55),at,g);put(x,timp(73.4),at,.4*g)
    return x
save('opening',hall(opening(),.16,1.9),trim=18.6,rate='128k',peak=.86,fade=1.6)
