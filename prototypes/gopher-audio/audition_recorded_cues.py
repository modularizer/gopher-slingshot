"""Cut a performed launch whoop and a real bell into a preview. No text-to-speech."""
import argparse
import json
import math
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image
from scipy.io.wavfile import write

import audition_apex as apex
import audition_launch_shout as launch
from speech_audition import FPS,RATE
from recorded_source_audio import whoop, bell, tail_fade


def mix_launch(y,band,air):
    mix=np.zeros(round(launch.LENGTH*RATE))
    launch.put(mix,band,0,.44)
    launch.put(mix,air,launch.SNAP-.045,.22)
    launch.put(mix,y,launch.SNAP,.81)
    return np.tanh(1.13*mix)


def mix_apex(y,air):
    mix=np.zeros(round(apex.DURATION*RATE))
    launch.put(mix,tail_fade(air[:round(1.38*RATE)],.31),.12,.25)
    launch.put(mix,y,apex.APEX,.73)
    fall=air.copy()
    rise=min(len(fall),round(.38*RATE))
    fall[:rise]*=np.linspace(0,1,rise)**2
    launch.put(mix,fall,apex.DESCENT+.05,.19)
    return np.tanh(1.13*mix)


def render(args):
    args.out.mkdir(parents=True,exist_ok=True)
    cues=json.loads(args.cues.read_text())
    voice=whoop(args.recordings/cues["launch"]["file"])
    toll=bell(args.recordings/cues["apex"]["file"])
    air=launch.stem(args.foley/"air.wav")
    band=launch.stem(args.foley/"band.wav")
    wave=args.out/"recorded-effects.wav"
    write(wave,RATE,(np.concatenate((mix_launch(voice,band,air),mix_apex(toll,air)))*32767).astype(np.int16))
    photo=Image.open(args.portraits/"01-classic.png").convert("RGBA")
    launch_photo=photo.resize((112,112),Image.Resampling.LANCZOS)
    apex_photo=photo.resize((104,104),Image.Resampling.LANCZOS)
    final=args.out/"Gopher takeoff and apex - whoop and bell.mp4"
    cmd=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24",
         "-video_size","560x620","-r",str(FPS),"-i","-","-i",str(wave),
         "-c:v","libx264","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",
         "-c:a","aac","-b:a","128k","-movflags","+faststart","-shortest",str(final)]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as e:
        assert e.stdin is not None
        for i in range(math.ceil((launch.LENGTH+apex.DURATION)*FPS)):
            t=i/FPS
            if t<launch.LENGTH:
                f=launch.frame(launch_photo,"Jerry",cues["launch"]["subtitle"],t,launch.SNAP+len(voice)/RATE)
            else:
                f=apex.frame(apex_photo,t-launch.LENGTH,apex.APEX+len(toll)/RATE,cues["apex"]["subtitle"])
            e.stdin.write(f.tobytes())
        e.stdin.close()
        if e.wait(): raise RuntimeError(final)
    print(final)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for field in ("recordings","portraits","foley","out"):
        p.add_argument("--"+field,type=Path,required=True)
    p.add_argument("--cues",type=Path,default=Path(__file__).with_name("cue_recordings.json"))
    render(p.parse_args())
