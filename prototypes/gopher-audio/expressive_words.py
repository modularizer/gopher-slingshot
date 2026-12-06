"""Audition expressive gopher speech without expanding the nine-letter alphabet."""
import argparse
import json
import math
from pathlib import Path
import subprocess

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw
from scipy.io.wavfile import write

from speech_audition import COLORS, FONT, FPS, RATE, SIZE, speak

ALPHABET = set("wbalopcgm")
VOICES = {"Jerry": "am_fenrir", "Frank": "am_michael"}
# One-, two-, four- and six-syllable shapes. All each beat's alternatives have the same intent.
# Labels are direction for the actor and never appear in the subtitles.
BEATS = (
    ("hesitant", "Frank", .90, 1.00, .68, .29, (
        ("Wom?", "wɑm?"), ("Wama?", "ˈwɑmə?"),
        ("Wabalo?", "wɑˈbɑlO?"), ("Gomawola?", "ɡOməˈwOlə?"),
    )),
    ("nervous_question", "Jerry", .94, 1.02, .72, .33, (
        ("Copawa?", "kOˈpɑwə?"), ("Colamowa?", "kOləˈmOwə?"),
        ("Wabalo... copawa?", "wɑˈbɑlO… kOˈpɑwə?"),
        ("Palowamaco?", "pəlOwəˈmɑkO?"),
    )),
    ("alarm", "Frank", 1.24, 1.10, .98, .42, (
        ("Wab!", "wɑb!"), ("Pob! Wab, wab!", "pɑb! wɑb, wɑb!"),
        ("Copaw!", "kOˈpɔ!"), ("Gopawa!", "ɡOpəˈwɑ!"),
    )),
    ("bracing", "Jerry", .88, .98, .65, .42, (
        ("Gomapa...", "ɡOˈmɑpə…"), ("Palowa...", "pəˈlOwə…"),
        ("Gomapa... gomapala...", "ɡOˈmɑpə… ɡOməˈpɑlə…"),
        ("Wab... wabaloma...", "wɑb… wɑbəlOˈmɑ…"),
    )),
    ("celebration", "Jerry", 1.17, 1.12, 1.10, .46, (
        ("Bawoo!", "bɑˈwu!"), ("Palowa! Bawoo!", "pəˈlOwə! bɑˈwu!"),
        ("Wabolacogoma! Bawoo! Palowa!", "wɑbOˌlɑkOˈɡOmɑ! bɑˈwu! pəˈlOwə!"),
        ("Copagomalowa! Woma!", "kOpɑˌɡOməˈlOwə! ˈwOmə!"),
    )),
    ("dry_reply", "Frank", .91, .98, .75, .30, (
        ("Wom.", "wɑm."), ("Colamo.", "kOˈlɑmO."), ("Wom. Colamo.", "wɑm. kOˈlɑmO."),
        ("Colamopala.", "kOləmOˈpɑlə."),
    )),
)
CUT = (0, 2, 1, 2, 2, 2)


def voices_and_timing(models, out):
    vocab=json.loads((models/"config.json").read_text())["vocab"]
    opts=ort.SessionOptions()
    opts.intra_op_num_threads=3
    opts.log_severity_level=3
    session=ort.InferenceSession(str(models/"voice.onnx"),sess_options=opts,providers=["CPUExecutionProvider"])
    packs={v:np.fromfile(models/(v+".bin"),dtype=np.float32).reshape(-1,256) for v in VOICES.values()}
    cues=[]
    offset=.40
    parts=[np.zeros(round(offset*RATE))]
    for beat,take in zip(BEATS,CUT,strict=True):
        intent, who, speed, pitch, level, pause, variants=beat
        assert len(set(variants))==4
        caption,phones=variants[take]
        y=speak(session,vocab,packs,VOICES[who],phones,speed,pitch,out)
        y=np.clip(level*y,-.89,.89)
        end=offset+len(y)/RATE
        cues.append((offset,end,intent,who,caption))
        gap=round(pause*RATE)
        parts.extend((y,np.zeros(gap)))
        offset=end+gap/RATE
    return np.concatenate(parts),cues


def draw(pics,cue,t,duration):
    start,end,intent,who,caption=cue
    celebration=intent=="celebration"
    alarm=intent=="alarm"
    img=Image.new("RGBA",SIZE,"#325045" if celebration else "#4b3b3d" if alarm else "#204149")
    d=ImageDraw.Draw(img)
    d.rounded_rectangle((12,12,548,608),radius=23,outline="#82938c")
    d.text((30,27),"GOPHER SLINGSHOT  /  LANGUAGE AUDITION",font=FONT[14],fill="#e4d8bc")
    d.line((30,55,530,55),fill="#9ca498",width=1)
    d.text((30,78),"One shot, big feelings",font=FONT[38],fill="#fff1d1")
    d.text((30,137),"Nine letters, a much bigger performance",font=FONT[17],fill="#dccdaf")
    for name,x in (("Jerry",146),("Frank",414)):
        active=who==name and start<=t<end
        if active:
            age=t-start
            bounce=(18 if celebration else 11 if alarm else 5)*abs(math.sin(11*age))*min(1,age*20)
        else:
            bounce=0
        d.ellipse((x-91,235,x+91,415),fill="#152a33",outline=COLORS[name] if active else "#698484",width=3 if active else 1)
        img.alpha_composite(pics[name],(x-80,244-round(bounce)))
        d=ImageDraw.Draw(img)
        d.text((x,433),name,font=FONT[17],fill=COLORS[name] if active else "#bec8c1",anchor="mt")
    if t>=start-.08:
        d.rounded_rectangle((26,469,534,549),radius=18,fill="#121e28",outline=COLORS[who])
        # Wide final line still fits on the phone-sized card.
        font=FONT[22] if len(caption)>27 else FONT[30]
        d.text((280,509),caption,font=font,fill=COLORS[who],anchor="mm")
    d.line((30,581,530,581),fill="#68858a",width=2)
    d.line((30,581,30+500*t/duration,581),fill="#ffe092",width=3)
    d.text((30,595),"GOPHER SUBTITLES   •   NO TRANSLATION",font=FONT[14],fill="#d0d7ce")
    return img.convert("RGB")


def render(models,portraits,out):
    out.mkdir(parents=True,exist_ok=True)
    forms=[cap for *_,variants in BEATS for cap,_ in variants]
    assert set(ch for cap in forms for ch in cap.lower() if ch.isalpha())==ALPHABET
    audio,cues=voices_and_timing(models,out)
    wave=out/"voice.wav"
    write(wave,RATE,(audio*32767).astype(np.int16))
    duration=len(audio)/RATE
    pictures={who:Image.open(portraits/file).convert("RGBA").resize((160,160),Image.Resampling.LANCZOS)
              for who,file in (("Jerry","01-classic.png"),("Frank","02-pilot.png"))}
    final=out/"Gopher language - short words big feelings.mp4"
    args=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24",
          "-video_size","560x620","-r",str(FPS),"-i","-","-i",str(wave),
          "-c:v","libx264","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",
          "-c:a","aac","-b:a","128k","-movflags","+faststart","-shortest",str(final)]
    with subprocess.Popen(args,stdin=subprocess.PIPE) as encoder:
        assert encoder.stdin is not None
        i=0
        for frame in range(math.ceil(duration*FPS)):
            t=frame/FPS
            while i+1<len(cues) and t>=cues[i+1][0]-.07: i+=1
            encoder.stdin.write(draw(pictures,cues[i],t,duration).tobytes())
        encoder.stdin.close()
        if encoder.wait(): raise RuntimeError(final)
    print(json.dumps(cues,ensure_ascii=False))
    print(final)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for field in ("models","portraits","out"):
        p.add_argument("--"+field,type=Path,required=True)
    a=p.parse_args()
    render(a.models,a.portraits,a.out)
