"""Validate and render three review reels for the nine-letter gopher dialogue pack."""
import argparse
import json
import math
from pathlib import Path
import re
import subprocess

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw
from scipy.io.wavfile import write

from reaction_audition import approved, reactions
from speech_audition import COLORS, FONT, FPS, RATE, SIZE, speak

REELS = (
    ("Lobby", "01 Lobby chatter", "#203e43"),
    ("Launch and dig", "02 Launch and dig", "#4b3930"),
    ("Landing and results", "03 Landing and results", "#344448"),
)
VOICES = {"Jerry": "am_fenrir", "Frank": "am_michael"}


def load_pack(path, vocab):
    pack = json.loads(path.read_text(encoding="utf-8"))
    allowed = set(pack["alphabet"])
    groups = pack["situations"]
    assert allowed == set("wbalopcgm")
    assert len(groups) == len({g["id"] for g in groups}) == 15
    spellings, ids = set(), set()
    for group in groups:
        assert group["scene"] in {r[0] for r in REELS}
        assert len(group["expressions"]) == 3
        for expression in group["expressions"]:
            word = re.sub(r"[^a-z]", "", expression["subtitle"].lower())
            assert word and set(word) <= allowed and word not in spellings
            assert expression["id"] not in ids
            assert set(expression["phonemes"]) <= vocab.keys(), expression
            ids.add(expression["id"])
            spellings.add(word)
    return groups


def samples(groups, session, vocab, packs, specials, out):
    track = [np.zeros(round(.38*RATE))]
    at = len(track[0])/RATE
    cues = []
    for number, group in enumerate(groups,1):
        who = group["previewVoice"]
        for j, expression in enumerate(group["expressions"],1):
            subtitle = expression["subtitle"]
            if expression.get("reference")=="kept_celebration":
                y = specials["celebration"]
            elif subtitle in ("Wom?!","Wooom…"):
                y = specials[subtitle]
            else:
                y = speak(session,vocab,packs,VOICES[who],expression["phonemes"],
                          group["speed"]*(1+.028*(j-2)),group["pitch"],out)*group["gain"]
            assert len(y)>RATE*.16 and np.max(np.abs(y))>.06
            end = at+len(y)/RATE
            cues.append((at,end,who,subtitle,number,j))
            gap = max(0,round((.29 if j!=3 else .54)*RATE))
            at = end+gap/RATE
            track.extend((y,np.zeros(gap)))
    return np.clip(np.concatenate(track),-.93,.93),cues


def cover(title,color):
    img = Image.new("RGBA",SIZE,color)
    d=ImageDraw.Draw(img)
    d.rounded_rectangle((12,12,548,608),radius=23,outline="#82938c",width=1)
    d.text((30,27),"GOPHER SLINGSHOT  /  LANGUAGE PACK",font=FONT[14],fill="#e0d8bd")
    d.line((30,55,530,55),fill="#89a59b",width=1)
    d.text((30,76),title[3:],font=FONT[38],fill="#fff1d1")
    d.text((30,136),"Five situations, three expressions each",font=FONT[17],fill="#d5dfd7")
    return img


def frame(bg, portraits, cue, t, duration):
    start,end,who,subtitle,number,take=cue
    img=bg.copy()
    d=ImageDraw.Draw(img)
    color=COLORS[who]
    d.ellipse((169,204,391,421),fill="#12262d",outline=color if start<=t<=end else "#64857c",width=2)
    bob=6*abs(math.sin((t-start)*12)) if start<=t<=end else 0
    img.alpha_composite(portraits[who],(185,220-round(bob)))
    d=ImageDraw.Draw(img)
    d.text((280,443),f"{who}   /   GROUP {number} OF 5   /   {take} OF 3",
           font=FONT[17],fill="#d4dfd7",anchor="mm")
    if t>=start-.1:
        font=FONT[30] if d.textlength(subtitle,font=FONT[30])<466 else FONT[22]
        d.rounded_rectangle((26,470,534,544),radius=18,fill="#13212b",outline=color,width=1)
        d.text((280,506),subtitle,font=font,fill=color,anchor="mm")
    d.line((30,579,530,579),fill="#668483",width=2)
    d.line((30,579,30+500*min(1,t/duration),579),fill=color,width=3)
    d.text((30,595),"GOPHER SUBTITLES   •   NO TRANSLATION",font=FONT[14],fill="#c9d5ce")
    return img.convert("RGB")


def export(title,color,audio,cues,portraits,out):
    wave=out/(title+".wav")
    final=out/(title+".mp4")
    write(wave,RATE,(audio*32767).astype(np.int16))
    bg=cover(title,color)
    args=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24",
          "-video_size","560x620","-r",str(FPS),"-i","-","-i",str(wave),
          "-c:v","libx264","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",
          "-c:a","aac","-b:a","128k","-movflags","+faststart","-shortest",str(final)]
    duration=len(audio)/RATE
    with subprocess.Popen(args,stdin=subprocess.PIPE) as encoder:
        assert encoder.stdin is not None
        i=0
        for f in range(math.ceil(duration*FPS)):
            t=f/FPS
            while i+1<len(cues) and t>=cues[i+1][0]-.15:
                i+=1
            encoder.stdin.write(frame(bg,portraits,cues[i],t,duration).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError(final)
    wave.unlink()
    print(final,len(cues),round(duration,2),flush=True)


def main(args):
    args.out.mkdir(parents=True,exist_ok=True)
    vocab=json.loads((args.models/"config.json").read_text())["vocab"]
    groups=load_pack(args.pack,vocab)
    opts=ort.SessionOptions()
    opts.intra_op_num_threads=3
    opts.log_severity_level=3
    session=ort.InferenceSession(str(args.models/"voice.onnx"),sess_options=opts,providers=["CPUExecutionProvider"])
    packs={v:np.fromfile(args.models/(v+".bin"),dtype=np.float32).reshape(-1,256) for v in VOICES.values()}
    pictures={who:Image.open(args.portraits/name).convert("RGBA").resize((190,190),Image.Resampling.LANCZOS)
              for who,name in (("Jerry","01-classic.png"),("Frank","02-pilot.png"))}
    yelp,groan=reactions(args.models,args.out)
    specials={"Wom?!":yelp,"Wooom…":groan,
              "celebration":approved(args.models,args.reference,args.out)}
    for scene,title,color in REELS:
        chosen=[group for group in groups if group["scene"]==scene]
        assert len(chosen)==5
        audio,cues=samples(chosen,session,vocab,packs,specials,args.out)
        assert len(cues)==15
        export(title,color,audio,cues,pictures,args.out)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ("models","portraits","out"):
        parser.add_argument("--"+name,type=Path,required=True)
    parser.add_argument("--reference",type=Path,help="Optional PCM WAV of the earlier expressive audition")
    parser.add_argument("--pack",type=Path,default=Path(__file__).with_name("language_pack.json"))
    main(parser.parse_args())
