"""Final cards and prop Foley for the three WebGL sponsor review cuts."""
from pathlib import Path
import argparse, subprocess, json, math
import numpy as np
from scipy.signal import butter,sosfilt
from scipy.io.wavfile import write
from PIL import Image,ImageDraw,ImageFont

p=argparse.ArgumentParser()
p.add_argument("clip", choices=["apex","sneakers","rescue"])
p.add_argument("--check",action="store_true")
p.add_argument("--directory",type=Path,default=Path.cwd())
p.add_argument("--beats", default=None)
opts=p.parse_args()
root=opts.directory.resolve()
bank=Path(__file__).resolve().parents[2] / "apps/web/public/audio/v1"
details={
 "apex": ("01","BURROW BAR","Now with extra wrapper.","Zero‑G Replay","#ffcd89","#361922","Burrow Bar - Zero-G Snack.mp4"),
 "sneakers": ("02","MOON LOAM","All traction sold separately.","Lobby Turntable","#d5f5a4","#193925","Moon Loam - All Traction Sold Separately.mp4"),
 "rescue": ("03","SUB AQUATIC","Delivery guaranteed. Rescue pending.","Ocean Rescue","#adf0eb","#104144","Sub Aquatic - Air-Dropped Fresh.mp4"),
}
n,title,tag,stage,accent,ink,outfile=details[opts.clip]
beats=json.loads(opts.beats) if opts.beats else {}
scene=root/(opts.clip+"-scene.mp4")
def cmd(*a):return subprocess.check_output(a)
def duration(file):return float(cmd("ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",str(file)).strip())
end=duration(scene) if scene.exists() else 9.4
R=48000
hold=1.72
total=end+hold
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
 foil(cue("tear",1.8)-.09,.61,.31)
 chime(cue("float",2.6),86,.46,.12,.34)
 chime(cue("float",2.6)+.12,91,.46,.075,.38)
 sample(cue("reach",3.8),"spotlight_out",.46,-.1,.75)
 foil(cue("bite",5.8)-.18,.72,.32)
 crunch(cue("bite",5.8),.26,.22,720)
 foil(cue("bite",5.8)+.31,.42,.16,.01)
 sample(cue("reaction",6.6),"podium_sulk",.25)
 for i,m in enumerate([75,79,83,82]):chime(end+.14*i,m,.41,.16,-.21+.14*i,.6)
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
 for i,m in enumerate([61,73,66,61]):chime(end+.11*i,m,.32,.15,.14-.11*i,.3)
else:
 bed("loop_water",0,end,.55,.34)
 sample(cue("splash",.52),"sea_hit",.72)
 helicopter(cue("rotor",.94),min(8.37,end-.4))
 sample(cue("reveal",2.85)-.46,"rescue_rope",.37,-.10,.55)
 chime(cue("reveal",2.85),79,.34,.16,-.11)
 chime(cue("reveal",2.85)+.138,83,.36,.10,.14)
 sample(cue("grab",3.57),"grip",.50,-.06)
 foil(cue("bite",4.14)-.19,.45,.16,-.08)
 crunch(cue("bite",4.14),.31,.29)
 sample(cue("reaction",4.58),"spotlight_in",.42,-.10,.72)
 sample(cue("ring",6.96),"sea_hit",.36,-.10,.68)
 sample(cue("ring",6.96)+.18,"rescue_hoist",.53,.08)
 sample(cue("lift",8.35),"rescued",.38,.06)
 for i,m in enumerate([60,67,69,74]):chime(end+.14*i,m,.38,.17,.05-.09*i,.28)
x=.89*np.tanh(x*1.28)
x[-3600:]*=np.linspace(1,0,3600)[:,None]
wave=root/(opts.clip+"-mix.wav")
write(wave,R,np.int16(32767*x))
if opts.check:raise SystemExit(0)

W,H=960,600
font="/usr/share/fonts/truetype/lato/Lato-"
def ft(s,w="Heavy"):return ImageFont.truetype(font+w+".ttf",s)
# The open is a small film slate; leave the product and stage completely readable.
badge=Image.new("RGBA",(W,H))
d=ImageDraw.Draw(badge)
d.rounded_rectangle((25,25,266,85),radius=12,fill="#1a121eec",outline=accent,width=1)
d.ellipse((39,39,61,61),fill=accent)
d.text((50,50),n,font=ft(11),anchor="mm",fill=ink)
d.text((70,35),"UNSOLICITED COMMERCIALS",font=ft(12),fill=accent)
d.text((70,54),stage,font=ft(16,"Regular"),fill="#fff7e7")
badge.save(root/(opts.clip+"-slate.png"))
# Pack card is a designed two-color title treatment, not a substitute for the hero shot.
finish=Image.new("RGBA",(W,H),ink)
d=ImageDraw.Draw(finish)
for c in range(12):
 z=124+c*29
 d.arc((480-z,300-z,480+z,300+z),13,165,fill=accent+"19",width=1)
 d.arc((480-z,300-z,480+z,300+z),193,347,fill=accent+"19",width=1)
d.rounded_rectangle((349,83,611,112),radius=15, fill=accent)
d.text((480,97),"FICTIONAL PRODUCT   /   "+n,font=ft(13),anchor="mm",fill=ink)
if opts.clip=="apex":
 for i in range(3):
  x0=454+i*20; y0=176+((-1)**i)*5
  d.rounded_rectangle((x0,y0,x0+14,y0+26),radius=4,fill=accent)
elif opts.clip=="sneakers":
 d.ellipse((452,155,508,211),fill=accent)
 d.ellipse((474,151,521,200),fill=ink)
 for j in range(3):d.line((436,185+7*j,451,185+7*j),fill=accent,width=2)
else:
 for j in range(3):
  for k in range(3): d.arc((437+k*29,171+j*10,469+k*29,185+j*10),5,175,fill=accent,width=4)
d.text((480,277),title,font=ft(100 if opts.clip!="rescue" else 89),anchor="mm",fill=accent,stroke_width=1)
d.line((341,340,619,340),fill=accent,width=2)
d.text((480,381),tag,font=ft(27,"SemiboldItalic"),anchor="mm",fill="#fff7e7")
d.text((480,531),"GOPHER SLINGSHOT    /    REVIEW CUT    /    NOT SPONSORED",font=ft(13),anchor="mm",fill=accent)
finish.save(root/(opts.clip+"-end.png"))
filter_complex=(
 "[1:v]format=rgba[title];[0:v][title]overlay=0:0:enable='lt(t,1.28)'[spot];"
 f"[2:v]trim=duration={hold},setpts=PTS-STARTPTS,format=yuv420p[end];"
 "[spot][end]concat=n=2:v=1:a=0[v]"
)
subprocess.run(["ffmpeg","-y","-loglevel","error","-i",str(scene),"-i",str(root/(opts.clip+"-slate.png")),
                "-loop","1","-framerate","24","-i",str(root/(opts.clip+"-end.png")),"-i",str(wave),
                "-filter_complex",filter_complex,"-map","[v]","-map","3:a","-c:v","libx264","-preset","medium",
                "-crf","18","-pix_fmt","yuv420p","-c:a","aac","-b:a","160k","-shortest","-movflags","+faststart",str(root/outfile)],check=True)
