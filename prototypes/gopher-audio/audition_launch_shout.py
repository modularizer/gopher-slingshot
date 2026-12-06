"""Time the one-off Yikahooo shout to the release in a two-character sound audition."""
import argparse
import json
import math
from pathlib import Path
import subprocess

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw
from scipy.io.wavfile import read, write
from scipy.signal import resample_poly

from speech_audition import COLORS,FONT,FPS,RATE,SIZE,speak
from voice_processing import run_filter

CAST = (
    ("Jerry","am_fenrir","01-classic.png",1.27,1.26),
    ("Frank","am_michael","02-pilot.png",1.25,1.20),
)
SNAP=1.24
LENGTH=3.31


def cue_wave(out,session,vocab,packs,key,voice,speed,pitch):
    pickup=speak(session,vocab,packs,voice,key["pickupPhonemes"],speed*1.29,pitch*.89,out)
    if len(pickup)>round(.197*RATE):
        tempo=len(pickup)/RATE/.197
        pickup=run_filter(pickup,f"atempo={tempo:.5f}")[:round(.205*RATE)]
    shout=speak(session,vocab,packs,voice,key["shoutPhonemes"],.72,pitch*1.075,out)
    # One rising, falling gesture on the held vowel, not a new pitch for each syllable.
    scaled=run_filter(np.pad(shout,(0,round(.07*RATE))),
                      "rubberband=tempo=.84:pitch=1:formant=preserved:window=short:pitchq=quality")
    scaled=scaled[:round(len(shout)/.84)]
    t=np.linspace(0,1,len(scaled))
    rate=np.interp(t,[0,.14,.35,.61,1],[.89,1.27,1.24,1.04,.70])
    x=np.cumsum(rate)
    x=(x-x[0])*(len(scaled)-1)/(x[-1]-x[0])
    hoot=np.interp(x,np.arange(len(scaled)),scaled)
    envelope=np.interp(t,[0,.12,.24,.52,.84,1],[.50,1.17,1.30,1.08,.72,.38])
    hoot *= envelope
    overlap=min(round(.017*RATE),len(pickup),len(hoot))
    blend=np.linspace(0,1,overlap)
    pickup=pickup*.77
    joined=np.concatenate((pickup[:-overlap],pickup[-overlap:]*(1-blend)+hoot[:overlap]*blend,hoot[overlap:]))
    print(voice, round(len(pickup)/RATE,3), round(len(hoot)/RATE,3), flush=True)
    return .91*np.tanh(1.53*joined)


def stem(path):
    rate,y=read(path)
    assert rate==48000
    a=y.astype(np.float32)/32768
    if a.ndim==2:
        a=a.mean(axis=1)
    return resample_poly(a,1,2)


def put(mix,y,at,gain):
    pos=round(at*RATE)
    n=min(len(y),len(mix)-pos)
    if n>0:
        mix[pos:pos+n]+=gain*y[:n]


def frame(photo,who,label,t,last):
    released=t>=SNAP
    sky="#253a4e" if who=="Jerry" else "#304842"
    img=Image.new("RGBA",SIZE,sky)
    d=ImageDraw.Draw(img)
    hue=COLORS[who]
    d.rounded_rectangle((12,12,548,608),radius=23,outline="#82938c")
    d.text((30,27),"GOPHER SLINGSHOT  /  RELEASE CUE",font=FONT[14],fill="#ded7c0")
    d.line((30,55,530,55),fill="#9caaa1",width=1)
    d.text((30,76),f"{who} takes off",font=FONT[38],fill="#fff1d1")
    stretch=min(1,t/SNAP)
    dt=max(0,t-SNAP)
    damped=math.sin(dt*24)*34*math.exp(-5.1*dt)
    joint=(274,417)
    pylons=((217,330),(335,330))
    d.line((pylons[0],joint,pylons[1]),fill="#c99762",width=18,joint="curve")
    d.line((joint,(274,471)),fill="#c99762",width=21)
    pouch=(274,330+damped) if released else (274,337+60*stretch**2)
    d.line((pylons[0],pouch,pylons[1]),fill="#f3ca83",width=5,joint="curve")
    if not released:
        img.alpha_composite(photo,(218,round(pouch[1]-109)))
    elif dt<.64:
        px=round(215+155*dt)
        py=round(287-235*dt)
        img.alpha_composite(photo,(px,py))
        d=ImageDraw.Draw(img)
        d.line((px-22,py+87,px-62,py+115),fill="#fbbf64",width=4)
    d=ImageDraw.Draw(img)
    if released and t<last+.18:
        d.rounded_rectangle((110,481,450,548),radius=17,fill="#121f2a",outline=hue)
        d.text((280,513),label,font=FONT[38],fill=hue,anchor="mm")
    d.text((30,574),"THE SHOUT STARTS WITH THE SNAP",font=FONT[14],fill="#d7dfd2")
    return img.convert("RGB")


def render(args):
    args.out.mkdir(exist_ok=True,parents=True)
    key=json.loads(args.cue.read_text())
    assert key["subtitle"]=="Yikahooo!" and key["subtitleAlphabetException"] is True
    vocab=json.loads((args.models/"config.json").read_text())["vocab"]
    opts=ort.SessionOptions()
    opts.intra_op_num_threads=3
    opts.log_severity_level=3
    session=ort.InferenceSession(str(args.models/"voice.onnx"),sess_options=opts,providers=["CPUExecutionProvider"])
    packs={voice:np.fromfile(args.models/(voice+".bin"),dtype=np.float32).reshape(-1,256) for _,voice,*_ in CAST}
    band=stem(args.foley/"band.wav")
    air=stem(args.foley/"air.wav")
    sections,visual=[],[]
    for who,voice,png,speed,pitch in CAST:
        y=cue_wave(args.out,session,vocab,packs,key,voice,speed,pitch)
        mix=np.zeros(round(LENGTH*RATE))
        put(mix,band,0,.35)
        put(mix,air,SNAP,.19)
        put(mix,y,SNAP,.92)
        sections.append(np.tanh(mix*1.18))
        photo=Image.open(args.portraits/png).convert("RGBA").resize((112,112),Image.Resampling.LANCZOS)
        visual.append((photo,who,SNAP+len(y)/RATE))
    wave=args.out/"launch-shout.wav"
    write(wave,RATE,(np.concatenate(sections)*32767).astype(np.int16))
    final=args.out/"Yikahooo - takeoff yell.mp4"
    cmd=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24",
         "-video_size","560x620","-r",str(FPS),"-i","-","-i",str(wave),
         "-c:v","libx264","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",
         "-c:a","aac","-b:a","128k","-movflags","+faststart","-shortest",str(final)]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as e:
        assert e.stdin is not None
        for p,who,last in visual:
            for i in range(math.ceil(LENGTH*FPS)):
                e.stdin.write(frame(p,who,key["subtitle"],i/FPS,last).tobytes())
        e.stdin.close()
        if e.wait(): raise RuntimeError(final)
    print(final)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for arg in ("models","portraits","foley","out"):
        p.add_argument("--"+arg,type=Path,required=True)
    p.add_argument("--cue",type=Path,default=Path(__file__).with_name("launch_shout.json"))
    render(p.parse_args())
