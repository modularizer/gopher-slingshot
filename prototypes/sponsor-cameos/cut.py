"""Mix Foley into unbroken WebGL cameo captures. No intro title or end card."""
from pathlib import Path
import argparse, subprocess, json, math
import numpy as np
from scipy.signal import butter,sosfilt
from scipy.io.wavfile import write

p=argparse.ArgumentParser()
p.add_argument("clip", choices=["apex","fizz","sneakers","rain","rescue","rind","mint"])
p.add_argument("--check",action="store_true")
p.add_argument("--directory",type=Path,default=Path.cwd())
p.add_argument("--beats", default=None)
opts=p.parse_args()
root=opts.directory.resolve()
bank=Path(__file__).resolve().parents[2] / "apps/web/public/audio/v1"
titles={
 "apex":"Burrow Bar",
 "fizz":"Acorn Fizz",
 "sneakers":"Moon Loam",
 "rain":"Dry Dirt",
 "rescue":"Sub Aquatic",
 "rind":"Rind Ride",
 "mint":"Dirt Mints",
}
outfile=titles[opts.clip]+" - In-scene gag.mp4"
beats=json.loads(opts.beats) if opts.beats else {}
scene=root/(opts.clip+"-scene.mp4")
def cmd(*a):return subprocess.check_output(a)
def duration(file):return float(cmd("ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",str(file)).strip())
end=duration(scene) if scene.exists() else 9.4
R=48000
total=end
x=np.zeros((round(R*total),2))
rng=np.random.default_rng(2047)
def time(d):return np.arange(round(R*d))/R
def fil(sig,lo,hi):return sosfilt(butter(2,[lo,hi],btype="bandpass",fs=R,output="sos"),sig)
def noise(sec,lo,hi):
 a=fil(rng.standard_normal(round(sec*R)),lo,hi);return a/max(1e-6,a.std())
def mix(at,data,g=.35,pan=0):
 s=round(R*at); count=min(len(data),len(x)-s)
 if count>0:
  if data.ndim==1:data=data[:,None]*np.sqrt([1-pan,1+pan])
  x[s:s+count]+=data[:count]*g
def pcm(id):
 return np.frombuffer(cmd("ffmpeg","-v","error","-i",str(bank/(id+".mp3")),"-ac","1","-ar",str(R),"-f","f32le","pipe:1"),dtype="<f4").copy()
def bed(id,start,stop,level,fade=.52):
 a=pcm(id); q=round((stop-start)*R); a=np.tile(a,math.ceil(q/len(a)))[:q]
 t=np.arange(q)/R; e=np.minimum(1,np.minimum(t,stop-start-t)/fade)
 mix(start,a*e,level)
def chime(at,midi,d=.34,g=.22,pan=0,wood=0.0):
 t=time(d)
 f=440*2**((midi-69)/12)
 a=np.sin(2*np.pi*f*t) + .3*np.sin(2*np.pi*f*(2.01+wood)*t)*np.exp(-t*15) + .16*np.sin(2*np.pi*f*(3.02+wood)*t)*np.exp(-t*32)
 mix(at,a*(1-np.exp(-t*270))*np.exp(-t*10.5)*np.minimum(1,(d-t)*70),g,pan)
def foil(at,d=.54,g=.13,pan=0.1):
 t=time(d); burst=np.zeros(len(t))
 for z in rng.uniform(.013,d-.018,24):
  u=t-z
  burst+=np.exp(-np.square(u/(rng.uniform(.0017,.018))))*rng.uniform(.12,.8)
 a=(noise(d,860,4900)*.54+noise(d,2700,9400)*.41)*burst
 mix(at,.71*np.tanh(a)*(np.sin(np.pi*t/d)**.5),g,pan)
def crunch(at,d=.27,g=.24,low=390):
 t=time(d)
 a=noise(d,low,4300)*np.exp(-t*25)*(1-np.exp(-t*350))
 a+=noise(d,4000,10200)*np.exp(-((t-.072)/.022)**2)*.48
 a+=noise(d,880,5800)*np.exp(-((t-.147)/.028)**2)*.32
 mix(at,np.tanh(a),g,.06)
def glide(at,d=.25,g=.12,sharp=False):
 t=time(d)
 f=(1080 if sharp else 610)+(940 if sharp else 570)*(t/d)**1.6
 ang=np.cumsum(2*np.pi*f/R)
 mask=np.sin(np.pi*t/d)**1.5
 y=(np.sin(ang)+.32*np.sin(2.02*ang+.24*np.sin(t*102))+noise(d,800,4900)*.36)*mask
 mix(at,y,g,-.23+(at%1)*.46)
def wob(at,d=.38):
 t=time(d); phase=np.cumsum(2*np.pi*(392.-240*t/d+33*np.sin(25*t))/R)
 mix(at,(np.sin(phase)+.25*np.sin(phase*2))*np.sin(np.pi*t/d)**2,.135,.22)
def sample(at,id,g=.32,pan=0,max_d=None):
 a=pcm(id)
 if max_d is not None:
  a=a[:round(max_d*R)];a[-min(len(a),450):]*=np.linspace(1,0,min(len(a),450))
 mix(at,a,g,pan)
def helicopter(at,d):
 t=time(d)
 pulse=(np.maximum(0,np.sin(t*2*np.pi*(11.9+.2*t)))**5+.30*np.maximum(0,np.sin(t*2*np.pi*(22+.11*t)+.4))**4)
 air=noise(d,50,218)*pulse*.36+.15*noise(d,190,610)
 mechanical=.28*(np.sin(2*np.pi*(56*t+4*np.sin(t*.6)))+.12*np.sin(2*np.pi*112*t))
 e=np.clip(t/.9,0,1)*np.clip((d-t)/1.3,0,1)
 mix(at,(mechanical+air)*e,.28,.30)
def cue(k,default):return float(beats.get(k,default))
if opts.clip=="apex":
 sample(.06,"weightless_bell",.49)
 bed("loop_air",0,.86,.11,.43)
 chime(.97,81,.28,.070,-.12)
 foil(cue("tear",.99)-.09,.61,.31)
 chime(cue("float",1.21),86,.46,.12,.34)
 chime(cue("float",1.21)+.12,91,.46,.075,.38)
 sample(cue("reach",1.83),"spotlight_out",.46,-.1,.75)
 foil(cue("bite",2.45)-.18,.72,.32)
 crunch(cue("bite",2.45),.26,.22,720)
 foil(cue("bite",2.45)+.31,.42,.16,.01)
 sample(cue("reaction",2.95),"podium_sulk",.25)
elif opts.clip=="sneakers":
 bed("music_poppa",0,min(3.18,end),.36,.35)
 sample(cue("pride",2.25),"spotlight_in",.36)
 slide=cue("slide",3.45)
 glide(slide-.27,.25,.15)
 for i in range(5):
  z=slide+i*.46
  glide(z,.26,.102+.012*i)
  chime(z+.03,39+(i%2)*5,.23,.065,0.16,.45)
 glide(cue("trip",5.8),.28,.29,True)
 sample(cue("trip",5.8)+.12,"podium_bumped",.50)
 sample(cue("trip",5.8)+.29,"podium_thud",.35)
 wob(cue("hang",6.2)+.07,.44)
 sample(cue("hang",6.2)+.72,"spotlight_out",.28,.1,.69)
elif opts.clip in ["rescue","rind"]:
 bed("loop_water",0,end,.55,.34)
 sample(cue("splash",.52),"sea_hit",.72)
 helicopter(cue("rotor",.94),min(8.37,end-.4))
 sample(cue("reveal",2.85)-.46,"rescue_rope",.37,-.10,.55)
 chime(cue("reveal",2.85),79,.34,.16,-.11)
 chime(cue("reveal",2.85)+.138,83,.36,.10,.14)
 if opts.clip=="rind":
  squeeze=cue("squeeze",3.61)
  sample(squeeze,"podium_bumped",.40,.05)
  glide(squeeze+.04,.45,.24,True)
  t=time(1.10)
  mix(squeeze+.04,noise(1.10,500,4150)*np.sin(np.pi*t/1.10)**.8,.11,.25)
 else:
  sample(cue("grab",3.57),"grip",.50,-.06)
  foil(cue("bite",4.14)-.19,.45,.16,-.08)
  crunch(cue("bite",4.14),.31,.29)
  sample(cue("reaction",4.58),"spotlight_in",.42,-.10,.72)
 ring=cue("ring",6.13 if opts.clip=="rind" else 6.96)
 sample(ring,"sea_hit",.36,-.10,.68)
 sample(ring+.18,"rescue_hoist",.53,.08)
 sample(cue("lift",8.35),"rescued",.38,.06)
elif opts.clip=="fizz":
 sample(.13,"weightless_bell",.43)
 sample(cue("tab",1.00),"grip",.37)
 crunch(cue("tab",1.00),.13,.14,1850)
 t=time(1.75)
 burst=noise(1.75,900,7300)*np.sin(np.pi*t/1.75)**.7*(.75+.25*np.sin(t*44))
 mix(cue("foam",1.13),np.tanh(burst),.19,.12)
 sample(cue("recoil",1.29),"tumble_gasp",.57,-.23)
 glide(cue("foam",1.13)+.74,.31,.12)
elif opts.clip=="rain":
 sample(cue("opens",1.3)-.12,"shuffle_lever",.35)
 foil(cue("opens",1.3),.38,.25)
 sample(cue("lifts",2.42),"trick_jump",.55,-.1)
 sample(cue("inverts",3.33),"tumble_gasp",.49,.17)
 foil(cue("inverts",3.33),.40,.21)
 sample(cue("lands",4.25),"podium_thud",.44)
 sample(cue("lands",4.25)+.30,"wobble_jolt",.36)
elif opts.clip=="mint":
 sample(cue("emerge",.53),"soil_pop",.53)
 chime(2.21,72,.21,.15,.14,.6)
 chime(3.94,64,.16,.09,.11,.7)
 foil(cue("snap",2.36),.22,.16)
 crunch(cue("knock",2.95),.23,.26,1350)
 sample(cue("knock",2.95),"podium_bumped",.43)
x=.89*np.tanh(x*1.28)
x[-3600:]*=np.linspace(1,0,3600)[:,None]
wave=root/(opts.clip+"-mix.wav")
write(wave,R,np.int16(32767*x))
if opts.check:raise SystemExit(0)

subprocess.run(["ffmpeg","-y","-loglevel","error","-i",str(scene),"-i",str(wave),
                "-map","0:v","-map","1:a","-c:v","copy","-c:a","aac","-b:a","128k",
                "-shortest","-movflags","+faststart",str(root/outfile)],check=True)
