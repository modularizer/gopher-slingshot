"""Audition a one-beat Walo and a longer Walowalo on a visibly wobbling stage."""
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
from reaction_audition import contour
from speech_audition import COLORS,FONT,FPS,RATE,SIZE,speak

ACTORS=(
    ("Jerry","am_fenrir","01-classic.png",1.34,1.24),
    ("Frank","am_michael","02-pilot.png",1.23,1.17),
)
START=.62
TIME=2.52


def picture(photo,who,line,t,last,extended):
    bg="#344649" if extended else "#213e46"
    img=Image.new("RGBA",SIZE,bg)
    d=ImageDraw.Draw(img)
    hue=COLORS[who]
    d.rounded_rectangle((12,12,548,608),radius=23,outline="#82938c")
    d.text((30,27),"GOPHER SLINGSHOT  /  STAGE REACTION",font=FONT[14],fill="#ded7c0")
    d.line((30,55,530,55),fill="#9caaa1",width=1)
    d.text((30,75),"Longer wobble" if extended else "Quick jolt",font=FONT[38],fill="#fff1d1")
    d.text((30,137),"Welcome stage and room lobby",font=FONT[17],fill="#c8d9d2")
    dt=max(0,t-START)
    swing=math.sin(dt*(19 if extended else 22))*math.exp(-dt*(2.2 if extended else 5.5))
    angle=(24 if extended else 17)*swing
    d.ellipse((145+19*swing,406,415+19*swing,454),fill="#13262e",outline="#a0b6a2",width=2)
    moving=photo.rotate(angle,resample=Image.Resampling.BICUBIC,expand=True)
    img.alpha_composite(moving,(round(280+37*swing-moving.width/2),round(313-moving.height/2)))
    d=ImageDraw.Draw(img)
    d.text((280,457),who,font=FONT[17],fill="#c8d9d2",anchor="mt")
    if START<=t<last+.35:
        d.rounded_rectangle((105,488,455,550),radius=17,fill="#121f2a",outline=hue)
        d.text((280,518),line,font=FONT[38],fill=hue,anchor="mm")
    d.text((30,579),"ONE REACTION PER WOBBLE",font=FONT[14],fill="#d7dfd2")
    return img.convert("RGB")


def render(args):
    args.out.mkdir(exist_ok=True,parents=True)
    rows=json.loads(args.cue.read_text())["variants"]
    assert [r["subtitle"] for r in rows]==["Walo!","Walowalo!"]
    vocab=json.loads((args.models/"config.json").read_text())["vocab"]
    options=ort.SessionOptions()
    options.intra_op_num_threads=3
    options.log_severity_level=3
    session=ort.InferenceSession(str(args.models/"voice.onnx"),sess_options=options,providers=["CPUExecutionProvider"])
    packs={vo:np.fromfile(args.models/(vo+".bin"),dtype=np.float32).reshape(-1,256) for _,vo,*_ in ACTORS}
    bump=stem(args.foley/"dirt.wav")[:round(.20*RATE)]
    audio=[]
    visuals=[]
    for row, (who,vo,png,speed,pitch) in zip(rows,ACTORS,strict=True):
        y=speak(session,vocab,packs,vo,row["phonemes"],speed,pitch,args.out)
        y=contour(y,.95,1.15,True)
        mix=np.zeros(round(TIME*RATE))
        put(mix,bump,START,.30)
        put(mix,y,START+.055,.94)
        audio.append(np.tanh(1.13*mix))
        photo=Image.open(args.portraits/png).convert("RGBA").resize((202,202),Image.Resampling.LANCZOS)
        visuals.append((photo,who,row["subtitle"],START+.055+len(y)/RATE))
    wav=args.out/"wobble.wav"
    write(wav,RATE,np.asarray(np.concatenate(audio)*32767,np.int16))
    movie=args.out/"Walo and Walowalo - wobble cues.mp4"
    cmd=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24",
         "-video_size","560x620","-r",str(FPS),"-i","-","-i",str(wav),
         "-c:v","libx264","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",
         "-c:a","aac","-b:a","128k","-movflags","+faststart","-shortest",str(movie)]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as e:
        assert e.stdin is not None
        for j,(p,who,line,last) in enumerate(visuals):
            for i in range(math.ceil(TIME*FPS)):
                e.stdin.write(picture(p,who,line,i/FPS,last,j==1).tobytes())
        e.stdin.close()
        if e.wait(): raise RuntimeError(movie)
    print(movie)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for field in ("models","portraits","foley","out"):
        p.add_argument("--"+field,type=Path,required=True)
    p.add_argument("--cue",type=Path,default=Path(__file__).with_name("wobble_cues.json"))
    render(p.parse_args())
