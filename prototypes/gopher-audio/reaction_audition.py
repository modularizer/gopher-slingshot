"""Give one-word gopher reactions contrasting deliveries; retain the approved celebration."""
import argparse
import json
import math
from pathlib import Path
import subprocess

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw
from scipy.io.wavfile import read, write

from speech_audition import FONT, FPS, RATE, SIZE, draw_frame, speak
from expressive_words import voices_and_timing

TAKES = (
    ("A", "Startled", "Frank", "Wom?!", "#594142"),
    ("B", "Deflated", "Frank", "Wooom…", "#35424e"),
    ("C", "Kept as-is", "Jerry", "Wagolacogoma! Bawoo! Palowa!", "#315242"),
)


def contour(y, lo, hi, rise):
    """Vary the attack and tail of the phoneme without replacing it with an effect."""
    scale = (np.array([.86, hi, lo, 1.04]) if rise else np.array([1.14, 1.03, lo, hi]))
    advance = np.interp(np.linspace(0,1,len(y)),[0,.19,.73,1],scale)
    x = np.cumsum(advance)
    x *= (len(y)-1)/x[-1]
    return np.interp(x,np.arange(len(y)),y)


def reactions(models,out):
    vocab=json.loads((models/"config.json").read_text())["vocab"]
    options=ort.SessionOptions()
    options.intra_op_num_threads=3
    options.log_severity_level=3
    model=ort.InferenceSession(str(models/"voice.onnx"),sess_options=options,providers=["CPUExecutionProvider"])
    voice="am_michael"
    packs={voice:np.fromfile(models/(voice+".bin"),dtype=np.float32).reshape(-1,256)}
    quick=speak(model,vocab,packs,voice,"wɑm?!",1.45,1.11,out)
    low=speak(model,vocab,packs,voice,"wɔːm…",.70,.91,out)
    return (contour(quick,.94,1.35,True)*1.08,contour(low,.81,.67,False)*.91)


def approved(models, reference, out):
    if reference:
        rate, buffer=read(reference)
        assert rate==RATE
        # The existing "One shot, big feelings" audition's fifth beat, with no remix.
        return buffer[139548:173091].astype(np.float64)/32767
    audio,cues=voices_and_timing(models,out)
    start,end,*_=next(q for q in cues if q[2]=="celebration")
    return audio[round(start*RATE):round(end*RATE)]


def render(models, portraits, out, reference):
    out.mkdir(exist_ok=True,parents=True)
    waves=(*reactions(models,out), approved(models,reference,out))
    portraits_by_name={who:Image.open(portraits/name).convert("RGBA").resize((158,158),Image.Resampling.LANCZOS)
                       for who,name in (("Jerry","01-classic.png"),("Frank","02-pilot.png"))}
    backs={}
    track=[]
    cues=[]
    elapsed=0
    for (tag,label,who,caption,fill),y in zip(TAKES,waves,strict=True):
        img=Image.new("RGBA",SIZE,fill)
        d=ImageDraw.Draw(img)
        d.rounded_rectangle((12,12,548,608),radius=23,outline="#86938b")
        d.text((30,28),"GOPHER SLINGSHOT  /  SHORT REACTIONS",font=FONT[14],fill="#ddd1b6")
        d.line((30,55,530,55),fill="#9d9c88",width=1)
        d.text((30,77),label,font=FONT[38],fill="#fff2d5")
        backs[(tag,label)]=img
        lead=.24
        trail=.58
        cues.append((tag,label,who,caption,elapsed+lead,elapsed+lead+len(y)/RATE))
        section=np.pad(y,(round(lead*RATE),round(trail*RATE)))
        track.append(section)
        elapsed+=len(section)/RATE
    wav=out/"short-reactions.wav"
    write(wav,RATE,(np.clip(np.concatenate(track),-.94,.94)*32767).astype(np.int16))
    final=out/"Gopher reactions - startled and deflated.mp4"
    cmd=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24",
         "-video_size","560x620","-r",str(FPS),"-i","-","-i",str(wav),
         "-c:v","libx264","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",
         "-c:a","aac","-b:a","128k","-movflags","+faststart","-shortest",str(final)]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as f:
        assert f.stdin is not None
        idx=0
        for frame in range(math.ceil(elapsed*FPS)):
            t=frame/FPS
            while idx+1<len(cues) and t>=cues[idx+1][4]-.24:
                idx+=1
            # The long line uses a smaller font while retaining the existing illustration.
            cue=cues[idx]
            if cue[0]=="C":
                original=FONT[30]
                FONT[30]=FONT[22]
                try:
                    image=draw_frame(backs,portraits_by_name,cue,t,elapsed)
                finally:
                    FONT[30]=original
            else:
                image=draw_frame(backs,portraits_by_name,cue,t,elapsed)
            f.stdin.write(image.tobytes())
        f.stdin.close()
        if f.wait(): raise RuntimeError(final)
    print(final)
    print([round(len(y)/RATE,3) for y in waves])


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ("models","portraits","out"):
        parser.add_argument("--"+name,type=Path,required=True)
    parser.add_argument("--reference",type=Path)
    opts=parser.parse_args()
    render(opts.models,opts.portraits,opts.out,opts.reference)
