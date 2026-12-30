"""All sound of the scene, synthesised with numpy. No recordings of others."""
import numpy as np, soundfile as sf, subprocess, pathlib, sys
R=pathlib.Path(__file__).resolve().parent.parent/"scene/assets"; SR=44100; rng=np.random.default_rng(3)
def fft_filt(x,fn):
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); return np.fft.irfft(X*fn(f),len(x))
lp=lambda x,c,o=4:fft_filt(x,lambda f:1/np.sqrt(1+(f/c)**(2*o))); hp=lambda x,c,o=2:fft_filt(x,lambda f:1/np.sqrt(1+(c/np.maximum(f,1))**(2*o)))
bell=lambda x,c,q,g:fft_filt(x,lambda f:1+(10**(g/20)-1)*np.exp(-((np.log2(np.maximum(f,1)/c))*q)**2))
t_=lambda s:np.arange(int(SR*s))/SR
def reverb(x,rt=1.6,wet=.25,bright=5000):
    n=int(SR*rt); out=[]
    for ch in range(2):
        ir=rng.normal(size=n)*np.exp(-6.9*np.arange(n)/n); ir=lp(ir,bright,1); ir/=np.sqrt((ir**2).sum()); y=x if x.ndim==1 else x[:,ch]; L=len(y)+n; out.append(np.concatenate([y,np.zeros(n)])+wet*np.fft.irfft(np.fft.rfft(y,L)*np.fft.rfft(ir,L),L))
    return np.stack(out,1)
def put(buf,x,at,g=1,pan=0):
    i=int(at*SR); x=x[:max(0,len(buf)-i)]; 
    if x.ndim==1: x=np.stack([x*np.cos((pan+1)*np.pi/4),x*np.sin((pan+1)*np.pi/4)],1)*1.414
    buf[i:i+len(x)]+=x*g
def saw(f,s,det=0): t=t_(s); return sum(2*((t*f*(1+d)+rng.random())%1)-1 for d in ((-det,0,det) if det else (0,)))/(3 if det else 1)
# ── answer: two glass tones
def bellt(f,s=.7): t=t_(s); return sum(a*np.sin(2*np.pi*f*k*t)*np.exp(-t*d) for k,a,d in((1,1,7),(2.01,.45,10),(3.02,.2,15),(5.4,.08,24)))
b=np.zeros((int(SR*1.3),2)); put(b,bellt(880),0,.3,-.2); put(b,bellt(1318.5),.11,.36,.2); chime=reverb(b,.9,.35)[:int(SR*1.6)]
# ── awakening: reactor assembly, blast, words made of sparks, swirl, birth of the sphere. Times come from scene/src/scene.mjs and rig.mjs
IGN,LOCK,WORDS,SWIRL,BORN=3.4,(lambda k:.55+.25*k),3.62,6.45,8.2
b=np.zeros((int(SR*11),2)); hall=np.zeros_like(b); t=t_(IGN-.09); r=t/IGN; cut=np.minimum(1,(len(t)-np.arange(len(t)))/(SR*.05))       # a short dip into silence before the blast
ph=2*np.pi*np.cumsum(33+74*r**2.6)/SR; put(b,np.tanh(2.2*(np.sin(ph)+.5*np.sin(2*ph+.3)))*r**1.5*cut,0,.42)
ph=2*np.pi*np.cumsum(180*2**(r*2.7))/SR; put(b,(np.sin(ph)+.4*np.sin(1.5*ph))*r**3*.5*(1+.3*np.sin(2*np.pi*(4+24*r)*t))*cut,0,.15)
put(b,hp(rng.normal(size=len(t)),900)*r**5*cut,0,.12)
CH=[82.41,123.47,164.81,196.0,246.94,293.66,329.63,369.99,392.0,493.88]      # each coil adds a note: the whole chord is there by the blast
for k in range(10):
    at=LOCK(k); n=t_(.5); pan=np.sin(k*2.1)*.65
    thud=np.sin(2*np.pi*np.cumsum(62+90*np.exp(-n*60))/SR)*np.exp(-n*17); ping=sum(g*np.sin(2*np.pi*f*(1+.012*k)*n+p)*np.exp(-n*d) for f,g,d,p in((743,.5,26,0),(1187,.42,34,1),(2210,.3,48,2),(3541,.2,70,.4),(5230,.12,95,1.3)))
    snap=hp(rng.normal(size=len(n)),2600)*np.exp(-n*210); pre=hp(rng.normal(size=int(SR*.05)),1800)*np.linspace(0,1,int(SR*.05))**3; put(b,pre,at-.05,.10,pan); put(hall,.95*thud+.55*ping+.6*snap,at,.26+.016*k,pan)
    m=t_(IGN-.09-at); e=(1-np.exp(-m*7))*(.35+.65*(m/m[-1])**2)*np.minimum(1,(len(m)-np.arange(len(m)))/(SR*.05)); put(b,(np.sin(2*np.pi*CH[k]*2*m)+.35*np.sin(2*np.pi*CH[k]*4.003*m)+.12*saw(CH[k]*2,len(m)/SR,.003)[:len(m)])*e,at,.028,-pan)
n=t_(3.2); boom=np.sin(2*np.pi*np.cumsum(31+95*np.exp(-n*20))/SR)*np.exp(-n*1.7); put(b,np.tanh(boom*2.8),IGN,.80); put(hall,lp(rng.normal(size=len(n)),2600,1)*np.exp(-n*5.5),IGN,.26); put(b,hp(rng.normal(size=int(SR*.12)),1200)*np.exp(-t_(.12)*60),IGN,.4)
put(hall,sum(g*np.sin(2*np.pi*f*n)*np.exp(-n*d) for f,g,d in((329.6,1,1.5),(493.9,.7,1.7),(659.3,.7,2),(987.8,.5,2.6),(1318.5,.25,3.4))),IGN,.05)
for k in range(70):                       # shards fly past the viewer
    at=IGN+.05+1.5*rng.random()**1.6; f=1400+5200*rng.random(); n=t_(.22); put(hall,(np.sin(2*np.pi*f*n)+.6*np.sin(2*np.pi*f*1.47*n))*np.exp(-n*(24+40*rng.random())),at,.034*(1-.5*(at-IGN)/1.6)*rng.random(),rng.uniform(-1,1))
n=t_(1.15); q=n/1.15; put(b,hp(rng.normal(size=len(n)),4200)*(q**2.4)*np.minimum(1,(1-q)*14)*(.6+.4*np.sin(2*np.pi*23*n)),WORDS,.075,-.25)
for k in range(150):                      # sparks land on the letters: a glass spray from left to right
    q=rng.random(); at=WORDS+.35+1.0*q+.12*rng.random(); f=2093*2**(rng.choice([0,3,7,10,12,15,19])/12); n=t_(.16); put(hall,np.sin(2*np.pi*f*n)*np.exp(-n*42),at,.016*(.4+rng.random()),-.9+1.8*q)
for f,g,p in((659.3,.06,-.3),(987.8,.045,.3),(1480,.02,0)): n=t_(2.4); put(hall,np.sin(2*np.pi*f*n)*np.exp(-n*2.1),WORDS+1.05,g,p)
n=t_(BORN-SWIRL); q=n/n[-1]; w=lp(hp(rng.normal(size=len(n)),180),900,1)*q**1.6+hp(rng.normal(size=len(n)),1700)*q**3*.5; w*=.65+.35*np.sin(2*np.pi*np.cumsum(1.2+7*q**2)/SR); pn=np.sin(2*np.pi*np.cumsum(.5+3.2*q**2)/SR)*.85
put(b,np.stack([w*np.cos((pn+1)*np.pi/4),w*np.sin((pn+1)*np.pi/4)],1),SWIRL,.30); ph=2*np.pi*np.cumsum(46*2**(q*1.3))/SR; put(b,np.tanh(1.8*np.sin(ph))*q**2,SWIRL,.22)
n=t_(2.7); put(b,np.tanh(np.sin(2*np.pi*np.cumsum(41.2+50*np.exp(-n*16))/SR)*np.exp(-n*1.9)*2),BORN,.5)
for f,g,p in((164.8,.11,0),(246.9,.09,-.4),(329.6,.08,.4),(415.3,.06,-.6),(622.3,.045,.6),(830.6,.03,0)): put(hall,(np.sin(2*np.pi*f*n)+.25*np.sin(2*np.pi*f*2.003*n))*(1-np.exp(-n*9))*np.exp(-n*1.5),BORN-.04,g,p)
boot=(reverb(b,1.6,.14)[:len(b)]+reverb(hall,2.8,.42,6500)[:len(b)]); boot=np.tanh(boot*1.25); boot[-int(SR*.8):]*=np.linspace(1,0,int(SR*.8))[:,None]
# ── music: 112 bpm, E minor, 16 bars in a loop
BPM=112; B=60/BPM; BAR=4*B; NB=16; L=BAR*NB; buf=np.zeros((int(SR*(L+3)),2))
def ks(f,s,mute):                          # Karplus-Strong string
    N=int(SR*s); p=int(SR/f); y=np.zeros(N+p+1); ex=lp(rng.uniform(-1,1,p),5200,1); y[:p]=ex; d=.9925 if mute else .9985; a=.5 if not mute else .42
    for i in range(p,N,p-1):               # in blocks of one period: fast
        e=min(i+p-1,N); k=np.arange(i,e); y[k]=d*((1-a)*y[k-p]+a*y[np.maximum(k-p-1,0)])
    return y[:N]
def chord(root,s,mute):
    x=sum(ks(f,s,mute)*g for f,g in((root,1),(root*1.4983,.8),(root*2,.6))); x=np.tanh(x*9)*.7+np.tanh(x*30)*.3
    x=hp(lp(x,4300,3),95); x=bell(x,700,1.4,-4); x=bell(x,2300,1.2,4); n=len(x); env=np.ones(n)
    if mute: env=np.exp(-np.arange(n)/SR*17)
    env[-int(.02*SR):]*=np.linspace(1,0,int(.02*SR)); return x*env
E2=82.41; N_={"E":E2,"G":98.0,"A":110.0,"C":65.41*2,"D":73.42*2}
GT={}
def g(note,s,m):
    k=(note,round(s,3),m)
    if k not in GT: GT[k]=[chord(N_[note]*x,s,m) for x in(.9985,1.0015)]
    return GT[k]
riff=[("E",0,1.5,0),("E",1.5,.5,1),("E",2,.5,1),("G",2.5,.75,0),("A",3.25,.75,0)], [("E",0,.5,1),("E",.5,.5,1),("E",1,1,0),("D",2,.75,0),("C",2.75,.5,0),("D",3.25,.75,0)]
gt=np.zeros_like(buf)
for bar in range(4,NB):
    for note,at,ln,m in riff[bar%2]:
        a,c=g(note,ln*B*.98,m); put(gt,a,bar*BAR+at*B,.23,-.85); put(gt,c,bar*BAR+at*B+.011,.23,.85)
n=t_(.42); kick=np.tanh(2.4*np.sin(2*np.pi*np.cumsum(44+150*np.exp(-n*38))/SR)*np.exp(-n*8.5))+.25*hp(rng.normal(size=len(n)),2500)*np.exp(-n*300)
n=t_(.34); sn=(.55*np.sin(2*np.pi*190*n)*np.exp(-n*26)+.8*hp(rng.normal(size=len(n)),1400)*np.exp(-n*15)); sn=np.tanh(sn*1.6)
n=t_(.06); hat=hp(rng.normal(size=len(n)),7500)*np.exp(-n*85)
dr=np.zeros_like(buf); bs=np.zeros_like(buf)
for bar in range(NB):
    T=bar*BAR
    for q in ((0,1.5,2.5) if bar>=2 else (0,)): put(dr,kick,T+q*B,.5)
    if bar>=4: put(dr,sn,T+B,.3); put(dr,sn,T+3*B,.32)
    if bar>=2:
        for k in range(8): put(dr,hat,T+k*B/2,.075 if k%2 else .11,.35)
    if bar%8==7:
        for k,q in enumerate((3,3.25,3.5,3.75)): put(dr,sn,T+q*B,.16+.05*k,-.3+.2*k)
    root=[41.2,41.2,49.0,55.0][(bar//2)%4] if bar>=4 else 41.2
    for k in range(16):
        s=B/4; x=saw(root*(2 if k%8==6 else 1),s*.95,.004); cut=260+900*(.5+.5*np.sin(2*np.pi*(bar*16+k)/64))*(1 if bar>=2 else .45); e=np.exp(-t_(s*.95)[:len(x)]*9); put(bs,lp(x,cut,2)*e,T+k*s,.36*(1.15 if k%4==0 else .85))
pad=np.zeros_like(buf)
for bar in range(0,NB,4):
    for f,pn in((164.8,-.6),(246.9,.6),(329.6,0),(392.0 if bar%8 else 370,.3)):
        x=lp(saw(f,BAR*4,.0035),900,2); e=np.minimum(1,np.minimum(np.arange(len(x)),np.arange(len(x))[::-1])/(SR*1.2)); put(pad,x*e,bar*BAR,.05,pn)
m=reverb(gt,.5,.12)[:len(buf)]+reverb(dr,.8,.13)[:len(buf)]+bs+reverb(pad,2,.4)[:len(buf)]
n0=int(SR*L); music=m[:n0].copy(); tail=m[n0:n0+int(SR*3)]; music[:len(tail)]+=tail*.0; music=np.tanh(music*1.15)*.8
# ── finale: chord, hit, reversed breath
b=np.zeros((int(SR*4),2)); r=t_(.7)/.7; put(b,hp(rng.normal(size=len(r)),600)*r**3,0,.22)
for f,p in((.9985,-.8),(1.0015,.8)): put(b,chord(E2*f,2.6,0)*np.exp(-t_(2.6)*1.1),.7,.42,p)
n=t_(1.8); put(b,np.tanh(np.sin(2*np.pi*np.cumsum(32+90*np.exp(-n*20))/SR)*np.exp(-n*2.6)*2.4),.7,.7); put(b,sn,.7,.3); final=reverb(b,2,.28)[:int(SR*4.5)]
# ── a panel appears
b=np.zeros((int(SR*.6),2)); n=t_(.22); put(b,hp(rng.normal(size=len(n)),1800)*np.sin(np.pi*n/.22)**2,0,.05); put(b,np.sin(2*np.pi*2093*t_(.12))*np.exp(-t_(.12)*50),.12,.1,.3); put(b,np.sin(2*np.pi*2637*t_(.12))*np.exp(-t_(.12)*50),.19,.08,-.3); panel=reverb(b,.5,.25)[:int(SR*.9)]
for name,x,lufs in(z for z in(("chime",chime,-20),("boot",boot,-17),("music",music,-17),("final",final,-15),("panel",panel,-26)) if len(sys.argv)<2 or z[0] in sys.argv[1:]):
    x=x/np.abs(x).max()*.89; f=R/f"{name}.wav"; sf.write(f,x,SR,subtype="PCM_16")
    print(name,round(len(x)/SR,2),"s, peak",round(float(np.abs(x).max()),2),"rms dB",round(20*np.log10(np.sqrt((x**2).mean())),1))
    if name!="chime": subprocess.run(["ffmpeg","-v","error","-y","-i",str(f),"-c:a","libvorbis","-q:a","5",str(R/f"{name}.ogg")],check=True); f.unlink()
