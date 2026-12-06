"""Perform the same 45 gopher expressions faster and higher without replacing the dry pack."""
import argparse
import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image

from audition_language_pack import VOICES, export, load_pack, samples
from reaction_audition import approved, reactions
from speech_audition import RATE
from voice_processing import run_filter, fixed_length

REELS = (
    ("Lobby", "01 Charged lobby", "#284644"),
    ("Launch and dig", "02 Faster launch", "#4f3d37"),
    ("Landing and results", "03 Bigger finish", "#3b3c51"),
)
# Pitch ratio, tempo ratio, formant (vowel resonance) ratio, emphasis on the attack.
DEFAULT = (1.21, 1.23, 1.06, .12)
DIRECTION = {
    "greet": (1.25, 1.22, 1.07, .13),
    "playful_protest": (1.23, 1.28, 1.06, .21),
    "challenge": (1.22, 1.23, 1.06, .14),
    "ready": (1.19, 1.25, 1.05, .14),
    "rematch": (1.26, 1.28, 1.07, .17),
    "draw_effort": (1.20, 1.23, 1.05, .15),
    "release": (1.29, 1.29, 1.08, .21),
    "airborne_alarm": (1.32, 1.28, 1.07, .19),
    "start_digging": (1.20, 1.27, 1.06, .16),
    "landing_jolt": (1.24, 1.24, 1.05, .21),
    "rescue_call": (1.23, 1.24, 1.06, .12),
    "reassure": (1.15, 1.17, 1.04, .06),
    "relief": (1.17, 1.18, 1.04, .08),
    "near_miss": (1.18, 1.20, 1.05, .10),
    "victory": (1.33, 1.26, 1.09, .20),
}


def charged(dry, direction):
    pitch, tempo, size, accent = direction
    # Move pitch and vowel shape separately; retain each character's articulation.
    pipe = (f"asetrate={round(RATE*size)},aresample={RATE},"
            f"rubberband=tempo={tempo/size}:pitch={pitch/size}:"
            "formant=preserved:transients=crisp:window=short:pitchq=quality,"
            "equalizer=f=2200:t=q:w=1:g=1.0")
    wanted = round(len(dry)/tempo)
    y = fixed_length(run_filter(np.pad(dry,(0,round(.062*RATE))),pipe),wanted)
    time = np.arange(wanted)/RATE
    attack = np.exp(-.5*((time-.094)/.065)**2)
    goal = np.sqrt(np.mean(dry**2))
    current = np.sqrt(np.mean(y**2))
    y *= (1 + accent*attack)*min(1.45,1.04*goal/max(.003,current))
    # Quiet saturation catches big yelps without clipping or flattening the whole take.
    return .91*np.tanh(y/.91*1.08)


def repace(audio, cues, groups):
    start=.30
    parts=[np.zeros(round(start*RATE))]
    elapsed=len(parts[0])/RATE
    result=[]
    for old_start,old_end,who,subtitle,number,take in cues:
        orig=audio[round(old_start*RATE):round(old_end*RATE)]
        y=charged(orig,DIRECTION.get(groups[number-1]["id"],DEFAULT))
        end=elapsed+len(y)/RATE
        result.append((elapsed,end,who,subtitle,number,take))
        gap=.21 if take!=3 else .39
        parts.extend((y,np.zeros(round(gap*RATE))))
        elapsed=end+round(gap*RATE)/RATE
    return np.concatenate(parts),result


def main(args):
    args.out.mkdir(parents=True,exist_ok=True)
    vocab=json.loads((args.models/"config.json").read_text())["vocab"]
    groups=load_pack(args.pack,vocab)
    opts=ort.SessionOptions()
    opts.intra_op_num_threads=3
    opts.log_severity_level=3
    session=ort.InferenceSession(str(args.models/"voice.onnx"),sess_options=opts,providers=["CPUExecutionProvider"])
    packs={v:np.fromfile(args.models/(v+".bin"),dtype=np.float32).reshape(-1,256) for v in VOICES.values()}
    pics={who:Image.open(args.portraits/path).convert("RGBA").resize((190,190),Image.Resampling.LANCZOS)
          for who,path in (("Jerry","01-classic.png"),("Frank","02-pilot.png"))}
    yelp,groan=reactions(args.models,args.out)
    specials={"Wom?!":yelp,"Wooom…":groan,"celebration":approved(args.models,args.reference,args.out)}
    for scene,title,color in REELS:
        chosen=[g for g in groups if g["scene"]==scene]
        audio,cues=samples(chosen,session,vocab,packs,specials,args.out)
        new_audio,new_cues=repace(audio,cues,chosen)
        assert len(new_cues)==15
        assert [c[3] for c in new_cues]==[c[3] for c in cues]
        assert all((new[1]-new[0])<(old[1]-old[0]) for old,new in zip(cues,new_cues,strict=True))
        print(title, f"{len(audio)/RATE:.2f} to {len(new_audio)/RATE:.2f}s",flush=True)
        export(title,color,new_audio,new_cues,pics,args.out)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for field in ("models","portraits","out"):
        p.add_argument("--"+field,type=Path,required=True)
    p.add_argument("--pack",type=Path,default=Path(__file__).with_name("language_pack.json"))
    p.add_argument("--reference",type=Path)
    main(p.parse_args())
