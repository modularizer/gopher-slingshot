"""A/B/C test of pitch, vocal-tract warp and tone on the same dry gopher dialogue."""
import argparse
import json
import math
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image, ImageDraw
from scipy.io.wavfile import read, write

from speech_audition import FPS, FONT, RATE, SIZE, draw_frame

# Pitch and resonance are independent ratios; time warp is a bounded index perturbation.
PROFILES = (
    ("A", "Dry reference", "#204149", {}),
    ("B", "Light creature warp", "#354743", {
        "Jerry": (1.21, 1.12, .0018, .00),
        "Frank": (.90, .95, .0014, .00),
    }),
    ("C", "Bigger character warp", "#443741", {
        "Jerry": (1.37, 1.23, .0048, .00),
        "Frank": (.80, .88, .0029, .13),
    }),
)


def run_filter(samples, filters):
    call = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-f", "f32le", "-ar", str(RATE),
            "-ac", "1", "-i", "pipe:0", "-af", filters,
            "-ac", "1", "-ar", str(RATE), "-f", "f32le", "pipe:1"]
    return np.frombuffer(subprocess.run(call, input=np.asarray(samples, np.float32).tobytes(),
                                       check=True, capture_output=True).stdout, np.float32)


def stretch(samples, pitch, formant, who):
    # Resampling moves vocal resonances; Rubber Band restores duration and adjusts pitch separately.
    ff = (f"asetrate={round(RATE*formant)},aresample={RATE},"
          f"rubberband=tempo={1/formant}:pitch={pitch/formant}:formant=preserved:"
          "transients=crisp:window=short:pitchq=quality,")
    tone = ("equalizer=f=1350:t=q:w=1:g=1.4,equalizer=f=4600:t=q:w=1.2:g=-1.5" if who == "Jerry"
            else "equalizer=f=320:t=q:w=.8:g=1.4,equalizer=f=2300:t=q:w=.8:g=1")
    return run_filter(samples, ff + "highpass=f=85," + tone)


def fixed_length(y, count):
    y = np.pad(y[:count], (0, max(0, count-len(y))))
    fade = min(180, count//2)
    y[:fade] *= np.linspace(0,1,fade)
    y[-fade:] *= np.linspace(1,0,fade)
    return y


def process(dry, who, profile):
    pitch, formant, warp, blend = profile
    x = np.arange(len(dry))
    phase = x / (len(dry)-1)
    # Pause and consonant timing stay intact at both ends; the middle gets a slight elastic bend.
    displaced = x + warp*len(dry)*np.sin(4*np.pi*phase)*np.sin(np.pi*phase)**2
    source = np.interp(displaced,x,dry)
    y = fixed_length(stretch(source,pitch,formant,who),len(dry))
    if blend:
        grit = fixed_length(stretch(source,pitch*.78,formant*.90,who),len(dry))
        y = .94*y + blend*np.tanh(1.7*grit)
    # Match average loudness across takes so the effects can't win just by being louder.
    target = np.sqrt(np.mean(dry**2))
    rms = np.sqrt(np.mean(y**2))
    y *= min(2.0,target/max(.0001,rms))
    return np.clip(y,-.90,.90)


def layout():
    backs = {}
    for tag, label, color, _ in PROFILES:
        img = Image.new("RGBA",SIZE,color)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((12,12,548,608),radius=23,outline="#86938b",width=1)
        d.text((30,28),"GOPHER SLINGSHOT  /  VOICE PROCESSING",font=FONT[14],fill="#ddd1b6")
        d.line((30,55,530,55),fill="#9d9c88",width=1)
        d.text((30,77),"At the slingshot",font=FONT[38],fill="#fff2d5")
        d.text((30,137),f"{tag}   /   {label.upper()}",font=FONT[22],fill="#e3ce9e")
        d.text((30,177),"Same words, timing and loudness",font=FONT[17],fill="#d4dfd5")
        backs[(tag,label)] = img
    return backs


def render(source_path, timing_path, portraits, out):
    out.mkdir(exist_ok=True,parents=True)
    rate, pcm = read(source_path)
    if rate != RATE or pcm.ndim != 1 or pcm.dtype != np.int16:
        raise ValueError("Use the dry audition's 24 kHz mono dialogue WAV")
    rows = [item for item in json.loads(timing_path.read_text()) if item[0] == "A"]
    if not rows:
        raise ValueError("No dry comparison take")
    period = round((rows[-1][-1]+.66)*RATE)
    dry = pcm[:period].astype(np.float32)/32768
    audio = []
    timeline = []
    for i, (tag,label,_,profiles) in enumerate(PROFILES):
        segment = dry.copy()
        for _,_,who,caption,start,end in rows:
            a,b = round(start*RATE),round(end*RATE)
            if who in profiles:
                segment[a:b] = process(dry[a:b], who, profiles[who])
            timeline.append((tag,label,who,caption,start+i*period/RATE,end+i*period/RATE))
        audio.append(segment)
    whole = np.concatenate(audio)
    wave=out/"comparison.wav"
    write(wave,RATE,(whole*32767).astype(np.int16))
    pics={who:Image.open(portraits/name).convert("RGBA").resize((158,158),Image.Resampling.LANCZOS)
          for who,name in (("Jerry","01-classic.png"),("Frank","02-pilot.png"))}
    movie=out/"Gopher voices - dry and two warps.mp4"
    command=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24",
             "-video_size","560x620","-r",str(FPS),"-i","-","-i",str(wave),
             "-c:v","libx264","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",
             "-c:a","aac","-b:a","128k","-movflags","+faststart","-shortest",str(movie)]
    backs=layout()
    duration=len(whole)/RATE
    with subprocess.Popen(command,stdin=subprocess.PIPE) as encoder:
        assert encoder.stdin is not None
        cue = 0
        for frame in range(math.ceil(duration*FPS)):
            t=frame/FPS
            while cue+1 < len(timeline) and t >= timeline[cue+1][4]-.08:
                cue += 1
            # Display the next take heading immediately during its lead-in.
            active=timeline[cue]
            take=min(2, int(t*RATE/period))
            tag, label, _, _=PROFILES[take]
            if active[0] != tag:
                active=next(row for row in timeline if row[0] == tag)
            encoder.stdin.write(draw_frame(backs,pics,active,t,duration).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError(movie)
    print(movie,flush=True)


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    for name in ("source","timing","portraits","out"):
        cli.add_argument("--"+name,type=Path,required=True)
    args=cli.parse_args()
    render(args.source,args.timing,args.portraits,args.out)
