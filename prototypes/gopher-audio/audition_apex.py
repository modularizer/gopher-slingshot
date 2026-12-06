"""Preview tonngg entering the weightless beat at the top of the gopher's arc."""
import argparse
import json
import math
from pathlib import Path
import subprocess

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw
from scipy.io.wavfile import write

from audition_launch_shout import put,stem
from speech_audition import FONT,FPS,RATE,SIZE,speak
from voice_processing import run_filter

APEX=1.63
DESCENT=2.74
DURATION=4.02


def sound(args,key):
    opts=ort.SessionOptions()
    opts.intra_op_num_threads=3
    opts.log_severity_level=3
    session=ort.InferenceSession(str(args.models/"voice.onnx"),sess_options=opts,providers=["CPUExecutionProvider"])
    vocab=json.loads((args.models/"config.json").read_text())["vocab"]
    voice="am_fenrir"
    packs={voice:np.fromfile(args.models/(voice+".bin"),dtype=np.float32).reshape(-1,256)}
    raw=speak(session,vocab,packs,voice,key["phonemes"],1.09,1.12,args.out)
    point=round(len(raw)*.47)
    stretch=run_filter(np.pad(raw[point:],(0,round(.07*RATE))),
                      "highpass=f=110,rubberband=tempo=.62:pitch=.97:formant=preserved:pitchq=quality")
    stretched=stretch[:round((len(raw)-point)/.62)]
    n=min(len(stretched),round(.026*RATE))
    blend=np.linspace(0,1,n)
    x=np.concatenate((raw[:point],raw[point:point+n]*(1-blend)+stretched[:n]*blend,stretched[n:]))
    air=stem(args.foley/"air.wav")
    before=air[:round(1.42*RATE)].copy()
    fade=min(len(before),round(.36*RATE))
    before[-fade:]*=np.linspace(1,0,fade)**2
    after=air.copy()
    after[:round(.37*RATE)]*=np.linspace(0,1,round(.37*RATE))**2
    mix=np.zeros(round(DURATION*RATE))
    put(mix,before,.12,.30)
    put(mix,x,APEX,.82)
    put(mix,after,DESCENT,.27)
    return np.tanh(mix*1.21),len(x)/RATE


def trajectory(t):
    if t<APEX:
        u=t/APEX
        return 104+164*u,416-176*(2*u-u*u)
    if t<DESCENT:
        u=(t-APEX)/(DESCENT-APEX)
        return 268+27*u,240-8*math.sin(math.pi*u)
    u=(t-DESCENT)/(DURATION-DESCENT)
    return 295+150*u,240+170*u*u


def frame(portrait,t,end,caption):
    img=Image.new("RGBA",SIZE,"#23374d")
    d=ImageDraw.Draw(img)
    d.rounded_rectangle((12,12,548,608),radius=23,outline="#82938c")
    d.text((30,27),"GOPHER SLINGSHOT  /  APEX CUE",font=FONT[14],fill="#ded7c0")
    d.line((30,55,530,55),fill="#9caaa1",width=1)
    d.text((30,77),"A moment of weightlessness",font=FONT[30],fill="#fff1d1")
    for i in range(25):
        x=49+((i*123)%463)
        y=170+((i*97)%227)
        size=2 if i%4==0 else 1
        d.ellipse((x,y,x+size,y+size),fill="#9ab0c5")
    points=[trajectory(i/80) for i in range(max(2,int(t*80)))]
    d.line(points,fill="#6fa7ae",width=3)
    x,y=trajectory(t)
    photo=portrait.rotate(-12*t,resample=Image.Resampling.BICUBIC,expand=True)
    img.alpha_composite(photo,(round(x-photo.width/2),round(y-photo.height/2)))
    d=ImageDraw.Draw(img)
    if APEX<=t<end+.26:
        d.rounded_rectangle((110,471,450,540),radius=17,fill="#121f2a",outline="#ffe092")
        d.text((280,504),caption,font=FONT[38],fill="#ffe092",anchor="mm")
    d.text((30,567),"RUSH OF AIR FADES AT THE TOP OF THE ARC",font=FONT[14],fill="#c9d5ce")
    return img.convert("RGB")


def render(args):
    args.out.mkdir(exist_ok=True,parents=True)
    key=json.loads(args.cue.read_text())
    y,duration=sound(args,key)
    wav=args.out/"apex.wav"
    write(wav,RATE,(y*32767).astype(np.int16))
    portrait=Image.open(args.portraits/"01-classic.png").convert("RGBA").resize((104,104),Image.Resampling.LANCZOS)
    movie=args.out/"tonngg - weightless apex.mp4"
    cmd=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24",
         "-video_size","560x620","-r",str(FPS),"-i","-","-i",str(wav),
         "-c:v","libx264","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",
         "-c:a","aac","-b:a","128k","-movflags","+faststart","-shortest",str(movie)]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as proc:
        assert proc.stdin is not None
        for i in range(math.ceil(DURATION*FPS)):
            proc.stdin.write(frame(portrait,i/FPS,APEX+duration,key["subtitle"]).tobytes())
        proc.stdin.close()
        if proc.wait(): raise RuntimeError(movie)
    print(movie)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for f in ("models","portraits","foley","out"):
        p.add_argument("--"+f,type=Path,required=True)
    p.add_argument("--cue",type=Path,default=Path(__file__).with_name("apex_cue.json"))
    render(p.parse_args())
