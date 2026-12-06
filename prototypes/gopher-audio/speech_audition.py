"""Render a dry Gopher Slingshot dialogue audition from Kokoro phonemes, not an oscillator."""
import argparse
import json
from pathlib import Path
import subprocess

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageDraw, ImageFont
from scipy.io.wavfile import write, read
from scipy.signal import butter, sosfiltfilt

LINES = (
    ("Jerry", "Tikkít? Navéra shéku?", "tɪˈkɪt? næˈvɛɹə ˈʃɛku?", .21),
    ("Frank", "Nóvrek. Dríkavu neshá.", "ˈnOvɹɛk. ˈdɹikəvu nɛˈʃɑ.", .25),
    ("Jerry", "Vrélli, vrélli. Chavík!", "ˈvɹɛli, ˈvɹɛli. ʧəˈvik!", .16),
    ("Frank", "Tikkít… nóvrek.", "tɪˈkɪt… ˈnOvɹɛk.", .22),
)
TAKES = (
    ("A", "Conversational", {"Jerry": ("am_fenrir", .98, 1.0), "Frank": ("am_michael", 1.02, 1.0)}),
    ("B", "More animated", {"Jerry": ("am_fenrir", 1.12, 1.13), "Frank": ("am_michael", 1.02, .97)}),
)
RATE = 24000
FPS = 24
SIZE = (560, 620)
DEJA = "/usr/share/fonts/truetype/dejavu/"
FONT = {n: ImageFont.truetype(DEJA+"DejaVuSans-Bold.ttf", n) for n in (14, 17, 22, 30, 38)}
COLORS = {"Jerry": "#ffe092", "Frank": "#b9e8fa"}


def soft_level(y):
    y = sosfiltfilt(butter(2, 65, fs=RATE, btype="highpass", output="sos"), y)
    # Remove neural padding, not the quiet consonants. Keep the timing the voice model built.
    indices = np.flatnonzero(np.abs(y) > .004)
    if len(indices):
        y = y[max(0, indices[0]-RATE//30): min(len(y), indices[-1]+RATE//15)]
    y = .72*y / max(.12, float(np.max(np.abs(y))))
    ramp = round(RATE * .010)
    y[:ramp] *= np.linspace(0, 1, ramp)
    y[-ramp:] *= np.linspace(1, 0, ramp)
    return y


def speak(session, vocabulary, packs, voice, phonemes, speed, pitch, output):
    absent = set(phonemes) - vocabulary.keys()
    if absent:
        raise ValueError(f"Missing phonemes: {absent}")
    ids = [vocabulary[p] for p in phonemes]
    raw = session.run(None, {
        "input_ids": np.array([[0, *ids, 0]], dtype=np.int64),
        "style": packs[voice][len(ids)-1:len(ids)],
        "speed": np.array([speed], dtype=np.float32),
    })[0].reshape(-1)
    if pitch != 1:
        dry, shifted = output / "line-dry.wav", output / "line-shift.wav"
        write(dry, RATE, raw)
        subprocess.run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(dry),
            "-af", f"rubberband=pitch={pitch}:formant=preserved", "-c:a", "pcm_f32le",
            str(shifted),
        ], check=True)
        rate, raw = read(shifted)
        assert rate == RATE
    return soft_level(raw)


def draw_frame(backs, pics, active, t, total):
    take, label, who, caption, start, end = active
    img = backs[(take, label)].copy()
    d = ImageDraw.Draw(img)
    for name, x in (("Jerry",145), ("Frank",415)):
        talking = name == who and start <= t < end
        d.ellipse((x-91, 237, x+91, 413),fill="#13232c",
                  outline=COLORS[name] if talking else "#446069",width=3 if talking else 1)
        img.alpha_composite(pics[name], (x-79,245))
        d = ImageDraw.Draw(img)
        d.text((x,437),name,font=FONT[17],fill=COLORS[name] if talking else "#b8c7c6",anchor="mt")
    if t >= start - .10:
        d.rounded_rectangle((24,474,536,544),radius=18, fill="#121f2b",outline=COLORS[who],width=1)
        d.text((280,508),caption,font=FONT[30],fill=COLORS[who],anchor="mm")
    d.line((30,579,530,579),fill="#48636b",width=2)
    d.line((30,579,30+500*t/total,579),fill="#d9c992",width=3)
    d.text((30,595),"VOICE ONLY   •   GOPHER SUBTITLES",font=FONT[14],fill="#b8c7c6")
    return img.convert("RGB")


def layout():
    backs = {}
    for take, label, _ in TAKES:
        img = Image.new("RGBA",SIZE,"#204149" if take=="A" else "#433a40")
        d = ImageDraw.Draw(img)
        d.rounded_rectangle((12,12,548,608),radius=23,outline="#697f79",width=1)
        d.text((30,28),"GOPHER SLINGSHOT  /  VOICE AUDITION",font=FONT[14],fill="#d7d2bc")
        d.line((30,55,530,55),fill="#70817d",width=1)
        d.text((30,75),"At the slingshot",font=FONT[38],fill="#fff2d5")
        d.text((30,135),f"TAKE {take}  /  {label.upper()}",font=FONT[17],fill="#e3ce9e")
        backs[(take,label)] = img
    return backs


def render(models, portraits, out):
    out.mkdir(parents=True,exist_ok=True)
    vocabulary=json.loads((models/"config.json").read_text())["vocab"]
    opts=ort.SessionOptions()
    opts.intra_op_num_threads=3
    opts.log_severity_level=3
    session=ort.InferenceSession(str(models/"voice.onnx"),sess_options=opts,providers=["CPUExecutionProvider"])
    packs={v: np.fromfile(models/(v+".bin"),dtype=np.float32).reshape(-1,256)
           for _,_,voices in TAKES for v,_,_ in voices.values()}
    pics={who:Image.open(portraits/name).convert("RGBA").resize((158,158),Image.Resampling.LANCZOS)
          for who,name in (("Jerry","01-classic.png"),("Frank","02-pilot.png"))}
    timeline=[]
    track = [np.zeros(round(RATE*.42))]
    elapsed = len(track[0])/RATE
    for take,label,voices in TAKES:
        for who,caption,phones,pause in LINES:
            y=speak(session,vocabulary,packs,*voices[who][:1],phones,*voices[who][1:],out)
            timeline.append((take,label,who,caption,elapsed,elapsed+len(y)/RATE))
            print(take, who, len(y)/RATE, flush=True)
            track.extend((y,np.zeros(round(pause*RATE))))
            elapsed += (len(y)+round(pause*RATE))/RATE
        gap = .83 if take == "A" else .25
        track.append(np.zeros(round(gap*RATE)))
        elapsed += gap
    wave=out/"dialogue.wav"
    write(wave,RATE,np.asarray(np.concatenate(track)*32767,np.int16))
    movie=out/"Gopher voice audition - two takes.mp4"
    command=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24",
             "-video_size","560x620","-r",str(FPS),"-i","-","-i",str(wave),
             "-c:v","libx264","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",
             "-c:a","aac","-b:a","128k","-movflags","+faststart","-shortest",str(movie)]
    backs=layout()
    with subprocess.Popen(command,stdin=subprocess.PIPE) as encoder:
        assert encoder.stdin is not None
        i = 0
        for frame in range(int(np.ceil(elapsed*FPS))):
            t = frame/FPS
            while i+1 < len(timeline) and t >= timeline[i+1][4] - .08:
                i += 1
            encoder.stdin.write(draw_frame(backs,pics,timeline[i],t,elapsed).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError(movie)
    (out/"timing.json").write_text(json.dumps(timeline,ensure_ascii=False,indent=2))
    print(movie,flush=True)


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--models",type=Path,required=True)
    cli.add_argument("--portraits",type=Path,required=True)
    cli.add_argument("--out",type=Path,required=True)
    args=cli.parse_args()
    render(args.models,args.portraits,args.out)
