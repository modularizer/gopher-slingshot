"""Original procedural Foley and lobby music for a Gopher Slingshot concept."""
import numpy as np
from scipy import signal
from scipy.io import wavfile
from pathlib import Path

R = 48000
RAND = np.random.default_rng(12395)
HERE = Path(__file__).parent
def seq(d): return np.arange(round(R*d))/R
def noise(d, lo, hi):
    t=seq(d)
    x=signal.sosfilt(signal.butter(2,[lo,hi], btype='bandpass',fs=R,output='sos'),RAND.normal(size=t.size))
    return x / max(.001,max(abs(x)))
def smooth(t,d=.02): return np.minimum(1,t/d)**2
def fall(t, k): return np.exp(-t*k)
def env(t,d,release=.02): return smooth(t)*np.minimum(1,np.maximum(0,d-t)/release)
def chirp(t, lo, hi, d): return np.sin(2*np.pi*(lo*t+(hi-lo)*t**2/(2*d)))
def place(dst, stem, at, gain=1, pan=0):
    i=int(at*R); n=min(len(stem),len(dst)-i)
    if dst.ndim==1: dst[i:i+n]+=stem[:n]*gain
    else: dst[i:i+n]+=stem[:n,None]*gain*np.sqrt([1-pan,1+pan])
def out(name, x, peak=.58):
    x=np.tanh(x*.75)
    x*=peak/max(np.max(np.abs(x)), .001)
    wavfile.write(HERE/(name+'.wav'),R,np.int16(x*32767))
def resonance(d,f,k=16):
    t=seq(d)
    return np.sin(2*np.pi*f*t)*fall(t,k)*smooth(t,.005)
# The release is at exactly 1.24 s.
x=np.zeros(len(seq(2.4))); t=seq(1.24)
stretch=env(t,1.24,.04)*(noise(1.24,75,650)*(.16+.31*t)+(.06+.07*t)*chirp(t,65,139,1.24)*(0.67+.33*np.sin(2*np.pi*(4*t+3*t*t))))
place(x,stretch,0)
for a,f,g in [(.17,118,.09),(.36,138,.11),(.62,170,.14),(.83,205,.17),(1.05,247,.20),(1.16,297,.22)]:
    z=seq(.10); place(x,(.65*chirp(z,f,f*.67,.10)+.35*noise(.10,110,1850))*fall(z,36)*smooth(z,.003),a,g)
z=seq(.2)
place(x,(.62*noise(.2,420,4600)+.38*chirp(z,211,61,.2))*fall(z,29)*smooth(z,.001),1.24,1.4)
z=seq(1.1)
place(x,(.7*chirp(z,91,36,1.1)+.25*chirp(z,185,113,1.1))*fall(z,4)*(0.6+.4*np.sin(2*np.pi*(13*z-4*z*z))) *smooth(z,.004),1.24,.48)
out('band',x,.76)
x=np.zeros((len(seq(1.7)),2)); t=seq(1.65)
shape=np.sin(np.pi*(t/1.65)**.71)**2
for pan in (-.48,.48):
    place(x,shape*(noise(1.65,240,1240)*.48+noise(1.65,760,3700)*(.19+.29*shape)+.06*chirp(t,171,85,1.65)),.015,.8,pan)
out('air',x,.58)
x=np.zeros((len(seq(2.08)),2))
for j,a in enumerate([.05,.20,.34,.47,.68,.79,.99,1.15,1.29,1.43,1.61,1.78]):
    d=.22; t=seq(d)
    thump=.65*resonance(d,90+j*.8,28)+.35*noise(d,100,720)*fall(t,13)
    grit=noise(d,650,5200)*fall(t,16)*(0.6+.4*np.cos(2*np.pi*(31+j*2)*t))
    place(x,(.48*thump+.47*grit)*smooth(t,.003),a,.55+.1*(j%4),(-1)**j*.30)
for _ in range(40):
    d=.049;t=seq(d)
    place(x,noise(d,210,3800)*fall(t,75)*smooth(t,.002),RAND.uniform(.08,1.98),RAND.uniform(.02,.17),RAND.uniform(-.8,.8))
out('dirt',x,.68)
x=np.zeros((len(seq(3.2)),2))
d=.65;t=seq(d)
place(x,(.63*noise(d,330,6900)+.2*noise(d,90,310)+.28*chirp(t,121,45,d))*fall(t,8)*smooth(t,.009),.02,1.0)
d=1.65;t=seq(d)
for pan in (-.63,.63):
    place(x,noise(d,130,4300)*env(t,d,.2)*fall(t,1.9),.11,.5,pan)
for _ in range(30):
    a=RAND.uniform(.25,2.45);d=RAND.uniform(.042,.15);t=seq(d);f=RAND.uniform(116,620)
    place(x,(.75*chirp(t,f,f*1.65,d)+.25*noise(d,360,2600))*fall(t,35)*smooth(t,.005),a,RAND.uniform(.015,.13),RAND.uniform(-.8,.8))
for a in [1.8,2.13,2.66,2.91]:
    d=.22;t=seq(d)
    place(x,(noise(d,200,1390)*.66+.34*chirp(t,102,69,d))*fall(t,13)*smooth(t,.008),a,.24,.21)
place(x,resonance(.26,311,18)+.2*resonance(.26,731,20),2.72,.22,-.28)
out('splash-rescue',x,.74)
# Four 4/4 bars, 120 bpm, warm marimba and ukulele-like harmonic strings.
beat=.5
D=8
x=np.zeros((len(seq(D)),2))
def hz(n): return 440*2**((n-69)/12)
def mallet(n,d=.96):
    t=seq(d); f=hz(n); v=np.zeros(len(t))
    for m,k,a in [(1,6,1),(2,11,.11),(3.98,28,.18),(9.1,56,.06)]:
        v+=a*np.sin(2*np.pi*f*m*t)*fall(t,k)
    return v*smooth(t,.006)+noise(d,550,1600)*fall(t,63)*.06
def string(n,d=.86):
    t=seq(d); f=hz(n)
    v=sum(np.sin(2*np.pi*f*k*t+0.09*k)*fall(t,4+1.3*k)/k**1.47 for k in range(1,10))
    return (v+.085*noise(d,750,4200)*fall(t,55))*smooth(t,.007)
def wrap(stem,b,g,p):
    at=int(b*beat*R)%len(x); a=min(len(x)-at,len(stem))
    place(x,stem[:a],at/R,g,p)
    if a<len(stem): place(x,stem[a:],0,g,p)
for bar,(bass,tones) in enumerate([(48,[60,64,67,74]),(45,[57,60,64,72]),(41,[57,60,65,69]),(43,[55,62,65,69])]):
    for off in (0,2,3.5):
        wrap(string(bass+(7 if off==2 else 0),.62),bar*4+off,.40 if off!=3.5 else .16,-.27)
    for off in (.5,1.5,2.75):
        for j,tone in enumerate(tones):
            wrap(string(tone,.73),bar*4+off+j*.022,.085,.16+j*.05)
melody=[(0,76),(.75,79),(1.5,81),(2.3,79),(3,76),(4.1,72),(4.75,76),(5.25,79),(6,76),(6.75,74),
        (8,77),(8.75,81),(9.5,84),(10.35,81),(11.1,77),(12.1,74),(12.75,79),(13.5,81),(14,79),(14.8,74),(15.5,72)]
for b,n in melody:
    wrap(mallet(n),b,.37,.17); wrap(mallet(n,.62),b+.26,.038,-.64)
for b in np.arange(.5,16,.5):
    t=seq(.15); wrap(noise(.15,800,7000)*smooth(t,.011)*fall(t,33),b,.065 if b%1 else .09,-.45 if b%1 else .21)
out('lobby-loop',x,.59)
