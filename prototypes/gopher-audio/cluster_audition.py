"""Pronunciation check: keep Vrélli at two syllables by linking the V and R onsets."""
import argparse
import json
import math
from pathlib import Path
import subprocess

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw
from scipy.io.wavfile import read, write
from scipy.signal import butter, sosfilt

from speech_audition import FPS, FONT, RATE, SIZE, speak
from voice_processing import process


def join(a, b, ms):
    n = min(len(a),len(b),round(ms*RATE/1000))
    p = np.linspace(0,1,n)
    return np.concatenate((a[:-n], a[-n:]*(1-p)+b[:n]*p, b[n:]))


def de_burr(value):
    # Keep only the short growl of the model's voiced V, not the following vowel.
    grit = value[:round(.041*RATE)]
    grit = sosfilt(butter(2,[250,2800],fs=RATE,btype="bandpass",output="sos"),grit)
    grit *= np.sin(np.linspace(0,np.pi*.8,len(grit)))**.8
    return .11*grit/max(.04,np.max(np.abs(grit)))


def background(tag, label, picture):
    img = Image.new("RGBA",SIZE,"#294449" if tag!="A" else "#3c3941")
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((12,12,548,608),radius=23,outline="#86938b",width=1)
    d.text((30,28),"GOPHER SLINGSHOT  /  PRONUNCIATION",font=FONT[14],fill="#ddd1b6")
    d.line((30,55,530,55),fill="#9d9c88",width=1)
    d.text((30,75),label,font=FONT[38],fill="#fff2d5")
    d.ellipse((172,205,388,420),fill="#13232c",outline="#ffe092",width=2)
    img.alpha_composite(picture,(183,214))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((24,474,536,544),radius=18,fill="#121f2b",outline="#ffe092",width=1)
    d.text((280,508),"Vrélli, vrélli, chavík.",font=FONT[30],fill="#ffe092",anchor="mm")
    d.text((30,575),"GOPHER SUBTITLES   •   NO TRANSLATION",font=FONT[14],fill="#c9d4d1")
    return img.convert("RGB")


def render(root, out):
    out.mkdir(exist_ok=True,parents=True)
    vocab = json.loads((root/"config.json").read_text())["vocab"]
    opts = ort.SessionOptions()
    opts.intra_op_num_threads=3
    opts.log_severity_level=3
    session=ort.InferenceSession(str(root/"voice.onnx"),sess_options=opts,providers=["CPUExecutionProvider"])
    voice="am_fenrir"
    packs={voice:np.fromfile(root/(voice+".bin"),dtype=np.float32).reshape(-1,256)}
    def utter(phones,speed):
        return speak(session,vocab,packs,voice,phones,speed,1,out)
    v = de_burr(utter("vɛ",1.12))
    first = join(v,utter("ˈɹɛli",1.13),30)
    again = join(v,utter("ɹɛli",1.20),30)
    end = utter("ʧəˈvik.",1.08)
    smooth = join(join(first,.86*again,13),end,10)
    rate, pcm=read(root/"out"/"dialogue.wav")
    assert rate==RATE
    _,_,_,_,start,stop = json.loads((root/"out"/"timing.json").read_text())[2]
    original=pcm[round(start*RATE):round(stop*RATE)].astype(np.float64)/32768
    altered=process(smooth,"Jerry",(1.17,1.09,.0013,0))
    stages=(("A","Before",original),("B","Joined V and R",smooth),("C","Joined + light warp",altered))
    pad=round(RATE*.24)
    slot=math.ceil((max(map(lambda s:len(s[2]),stages))/RATE+.56)*FPS)
    audio=[]
    for _,_,line in stages:
        audio.append(np.pad(line,(pad,round(slot/FPS*RATE)-len(line)-pad)))
    write(out/"phrase.wav",RATE,(np.clip(np.concatenate(audio),-.92,.92)*32767).astype(np.int16))
    picture=Image.open(root/"01-classic.png").convert("RGBA").resize((194,194),Image.Resampling.LANCZOS)
    movie=out/"Vrelli - smoother pronunciation.mp4"
    cmd=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24",
         "-video_size","560x620","-r",str(FPS),"-i","-","-i",str(out/"phrase.wav"),
         "-c:v","libx264","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",
         "-c:a","aac","-b:a","128k","-movflags","+faststart","-shortest",str(movie)]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as f:
        assert f.stdin is not None
        for tag,label,_ in stages:
            f.stdin.write(background(tag,label,picture).tobytes()*slot)
        f.stdin.close()
        if f.wait(): raise RuntimeError(movie)
    print(movie)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--root",required=True,type=Path)
    p.add_argument("--out",required=True,type=Path)
    a=p.parse_args()
    render(a.root,a.out)
