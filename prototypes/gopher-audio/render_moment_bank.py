"""Render the complete draft gopher audio cue bank and a short review reel."""
import argparse
from collections import defaultdict
import json
import math
from pathlib import Path
import subprocess
import zipfile

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.io.wavfile import read, write
from scipy.signal import butter, sosfilt, resample_poly

from recorded_source_audio import whoop, bell

RATE=24000
FPS=24
WIDTH,HEIGHT=640,640
ROOT=Path("/usr/share/fonts/truetype/dejavu")
FONT={n:ImageFont.truetype(str(ROOT/"DejaVuSans-Bold.ttf"),n) for n in (13,17,23,29,34,42)}
RNG=np.random.default_rng(26817)
COLORS={
    "Welcome & wardrobe": ("#254449","#ffdb80"), "Room & menus":("#283d44","#abdeff"),
    "Aiming":("#4b3a34","#ffe0aa"), "Flight & digging":("#26364e","#c2defa"),
    "Landing & rescue":("#2b4548","#a4eee6"), "Scoring & podium":("#413b4d","#fbd4ac"),
}


def times(sec):
    return np.arange(round(sec*RATE))/RATE


def taper(x,attack=.005,release=.08):
    x=x.copy()
    a,b=(min(len(x)//2,round(n*RATE)) for n in (attack,release))
    if a: x[:a]*=np.linspace(0,1,a)**1.5
    if b: x[-b:]*=np.linspace(1,0,b)**1.5
    return x


def noise(dur,low,high):
    return sosfilt(butter(2,[low,high],fs=RATE,btype="bandpass",output="sos"),
                   RNG.normal(0,1,round(dur*RATE)))


def norm(x):
    return x/max(.06,float(np.max(np.abs(x))))


def wav(path):
    rate,x=read(path)
    if np.issubdtype(x.dtype,np.integer):
        x=x.astype(np.float64)/np.iinfo(x.dtype).max
    if x.ndim==2:
        x=x.mean(axis=1)
    if rate!=RATE:
        d=math.gcd(rate,RATE)
        x=resample_poly(x,RATE//d,rate//d)
    return x


def note(freq,dur,decay):
    t=times(dur)
    y=(np.sin(2*np.pi*freq*t)+.17*np.sin(2*np.pi*freq*2.96*t)*np.exp(-t*18))*np.exp(-t*decay)
    return taper(y,.008,min(.11,.25*dur))


def layer(dest,y,start,gain):
    i=round(start*RATE)
    dest[i:i+len(y)] += gain*y


def chord(chimes,dur,decay):
    x=np.zeros(round(dur*RATE))
    for f,at,gain in chimes:
        n=min(dur-at,.55)
        layer(x,note(f,n,decay),at,gain)
    return norm(x)


def percussive(base,dur,decay,scatter=0):
    t=times(dur)
    y=.6*np.sin(2*np.pi*(base*t-20*t*t))+.40*norm(noise(dur,125,2100))
    y*=np.exp(-decay*t)
    if scatter:
        y += .28*noise(dur,300,4900)*(.4+.6*np.sin(2*np.pi*scatter*t)**4)*np.exp(-decay*t*.73)
    return norm(taper(y,.004,.05))


def sweep(dur,f1,f2):
    t=times(dur)
    swirl=np.sin(2*np.pi*(f1*t+.5*(f2-f1)*t*t/dur))*np.sin(np.pi*t/dur)**1.15
    airy=norm(noise(dur,280,3200))*np.sin(np.pi*t/dur)**2
    return norm(taper(airy*.59+swirl*.30,.02,.075))


def motor(dur,freq,pulse,end_hz):
    t=times(dur)
    y=.56*np.sin(2*np.pi*(freq*t+(end_hz-freq)*t*t/(2*dur)))+.44*norm(noise(dur,70,480))
    return norm(taper(y*(.25+.75*np.sin(np.pi*pulse*t)**6),.12,.12))


def grain_loop(dur,low,high,softness):
    t=times(dur)
    y=norm(noise(dur,low,high))
    y *= .65+.35*np.sin(4*np.pi*t/dur)**2
    return y*softness


def palette(args):
    snd={}
    for id_,f in (("chirrup","pleased-chirrup.wav"),("huff","sulk-huff.wav"),
                  ("shove","shove-grunt.wav"),("gasp","tumble-gasp.wav"),("exhale","muddy-exhale.wav")):
        snd[id_]=norm(wav(args.reactions/f))
    band=wav(args.foley/"band.wav")
    air=wav(args.foley/"air.wav")
    dust=wav(args.foley/"dirt.wav")
    sea=wav(args.foley/"splash-rescue.wav")
    snd.update({
        "whoop":whoop(args.recordings/"recorded-whoop.mp3"),
        "bell":bell(args.recordings/"recorded-bell.ogg"),
        "creak":norm(taper(band[:round(1.13*RATE)],.04,.14)),
        "snap":norm(taper(band[round(1.20*RATE):round(2.24*RATE)],.006,.09)),
        "wind":norm(taper(air[:round(1.35*RATE)],.07,.18)),
        "scrape":norm(taper(dust[round(.23*RATE):round(1.20*RATE)],.05,.11)),
        "clod":norm(taper(dust[:round(.66*RATE)],.008,.12)),
        "bubbles":norm(taper(sea[round(.68*RATE):round(1.66*RATE)],.03,.11)),
        "splash":norm(taper(sea[:round(1.38*RATE)],.005,.19)),
        "rope":norm(taper(sea[round(2.65*RATE):],.013,.10)),
        "music":wav(args.foley/"lobby-loop.wav"),
        "tick":percussive(780,.12,31),
        "click":percussive(514,.23,18,68),
        "lock":chord([(440,0,1),(660,.047,.46)],.24,15),
        "softstep":percussive(162,.24,16),
        "bump":percussive(122,.27,15,23),
        "impact":percussive(99,.44,10,39),
        "rattle":percussive(365,.48,9,23),
        "thunder":percussive(57,1.28,2.9,9),
        "cloth":norm(taper(noise(.37,240,1900),.039,.17)),
        "flutter":sweep(.72,1600,750)*(.4+.6*np.sin(2*np.pi*8*times(.72))**2),
        "trace":sweep(.82,260,890),
        "spark":chord([(466,0,.69),(698,.066,.42),(932,.12,.27)],.45,9),
        "dull":chord([(277,0,.59),(185,.087,.41)],.39,9),
        "start":chord([(392,0,.60),(494,.077,.51),(587,.16,.45)],.62,8),
        "award":chord([(392,0,.66),(523,.10,.62),(659,.22,.55),(784,.34,.52)],.92,7.3),
        "engine":motor(1.1,78,9,103),
        "rotor":motor(1.35,49,6.6,69),
        "drawloop":grain_loop(1.6,90,780,.47),
        "airloop":grain_loop(2.4,230,2800,.54),
        "digloop":grain_loop(1.6,245,2200,.48),
        "waterloop":grain_loop(2.1,145,1000,.42),
        "rotorloop":motor(2.4,54,7.5,54),
    })
    return snd


def respeed(y,rate):
    if rate==1:
        return y
    n=round(len(y)/rate)
    return np.interp(np.linspace(0,len(y)-1,n),np.arange(len(y)),y)


def loop_join(x,seconds=.075):
    n=min(len(x)//4,round(seconds*RATE))
    p=np.linspace(0,1,n,endpoint=False)
    return np.concatenate((x[n:-n],x[-n:]*(1-p)+x[:n]*p))


def cue_wave(cue,palette):
    parts=[(respeed(palette[row["sample"]],row["pitch"]),row["at"],row["gain"])
           for row in cue["layers"]]
    out=np.zeros(max(round(at*RATE)+len(y) for y,at,_ in parts))
    for y,at,gain in parts:
        layer(out,y,at,gain)
    if cue["delivery"]=="loop":
        out=loop_join(out)
    else:
        out=taper(out,.004,.037)
    return np.tanh(.86*out)*.92


def docs(pack):
    sections=defaultdict(list)
    for item in pack["cues"]:
        sections[item["scene"]].append(item)
    lines=[
        "# Gopher Slingshot: game sound map","",
        f"**{len(pack['cues'])} draft cues.** Each row has its own WAV in the review bank. These cues are not wired into gameplay yet.","",
        "The in-game subtitle column is reserved for stylized gopher sounds. The English descriptions are production notes, not translations.","",
        "## Deliberate silence","",*[f"- {note}" for note in pack["silent"]],"",
        "## Playback rules","",
        "- Play an event at the moment it happens, not whenever a frame redraws. Give each round, animation or replay an event ledger.",
        "- Pair the podium shove grunt and the displaced actor’s reaction once. Give first place a cheer; lower places get smaller reactions.",
        "- Keep a real recorded whoop for launch and a struck bell for zero gravity. Walo/Walowalo in this sampler are captions over wordless wobble reactions, not final spoken readings.",
        "- No old audio should catch up when the app returns to focus. Apply Music, Effects and Voice sliders separately. Fade loops out on phase changes.",
        "- Cue-sheet references are integration anchors, not claims that the callbacks already exist.","",
    ]
    for section,cues in sections.items():
        lines.extend([f"## {section}","","| Cue | WAV file | Trigger / source anchor |","|---|---|---|"])
        for c in cues:
            title=c["moment"]+(f" — {c['subtitle']}" if "subtitle" in c else "")
            lines.append(f"| {title} | `{c['id']}.wav` | {c['trigger']} |")
        lines.append("")
    lines.extend(["## Recording sources","",
                  "- [Recorded whoop by melisandepope (CC0)](https://freesound.org/people/melisandepope/sounds/557125/).",
                  "- [PDSounds bell recording, short edit by Ocaasi (CC0)](https://commons.wikimedia.org/wiki/File:Gong_or_bell_vibrant_(short).ogg).",
                  "- All other cues use original synthesized nonverbal airflow models and procedural Foley. Neither is a speech-model reading.",
                  ""])
    return "\n".join(lines)


def showcase(pack, rendered, portraits, out):
    cues=[c for c in pack["cues"] if c.get("featured")]
    slots=[max(.91,len(rendered[c["id"]])/RATE+.24) for c in cues]
    parts=[]
    timeline=[]
    t=0
    for cue,sec in zip(cues,slots,strict=True):
        y=rendered[cue["id"]]
        a=np.zeros(round(sec*RATE))
        layer(a,y,.075,1.12)
        parts.append(a)
        timeline.append((t,t+len(a)/RATE,cue))
        t+=len(a)/RATE
    mp4=out/"Gopher Slingshot - sound cue sampler.mp4"
    sound=out/"review.wav"
    write(sound,RATE,(np.clip(np.concatenate(parts),-.93,.93)*32767).astype(np.int16))
    jerry=Image.open(portraits/"01-classic.png").convert("RGBA").resize((206,206),Image.Resampling.LANCZOS)
    frank=Image.open(portraits/"02-pilot.png").convert("RGBA").resize((206,206),Image.Resampling.LANCZOS)
    args=["ffmpeg","-hide_banner","-loglevel","error","-y","-f","rawvideo","-pix_fmt","rgb24",
          "-video_size","640x640","-r",str(FPS),"-i","-","-i",str(sound),
          "-c:v","libx264","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",
          "-c:a","aac","-b:a","128k","-movflags","+faststart","-shortest",str(mp4)]
    with subprocess.Popen(args,stdin=subprocess.PIPE) as ff:
        assert ff.stdin is not None
        i=0
        for f in range(math.ceil(t*FPS)):
            sec=f/FPS
            while i+1<len(timeline) and sec>=timeline[i][1]: i+=1
            start,end,c=timeline[i]
            bg,hue=COLORS[c["scene"]]
            img=Image.new("RGBA",(WIDTH,HEIGHT),bg)
            d=ImageDraw.Draw(img)
            d.rounded_rectangle((15,15,625,625),radius=25,outline="#b6bfa0")
            d.text((35,28),"GOPHER SLINGSHOT  /  SOUND CUE SAMPLER",font=FONT[17],fill="#e2e8dc")
            d.line((35,63,605,63),fill="#8caaa0",width=1)
            d.text((35,94),c["scene"].upper(),font=FONT[17],fill=hue)
            title=c["moment"]
            font=FONT[42] if d.textlength(title,font=FONT[42])<565 else FONT[34]
            if d.textlength(title,font=font)>565:
                words=title.split()
                middle=len(words)//2
                d.multiline_text((35,131)," ".join(words[:middle])+"\n"+" ".join(words[middle:]),
                                 font=FONT[34],fill="#fff4da",spacing=1)
            else:
                d.text((35,131),title,font=font,fill="#fff4da")
            age=max(0,sec-start-.075)
            bend=math.sin(age*18)*math.exp(-4.4*age)
            actor=(frank if c["id"] in ("podium_bumped","podium_sulk","spotlight_out","wobble_sustain") else jerry)
            lean=(17 if c["id"] in ("podium_bumped","wobble_sustain","tumble_gasp") else 7)*bend
            rotated=actor.rotate(lean,resample=Image.Resampling.BICUBIC,expand=True)
            d.ellipse((205,437,435,474),outline="#b5c8bb",fill="#15272f",width=2)
            img.alpha_composite(rotated,(round(320-rotated.width/2),round(351-rotated.height/2-14*abs(bend))))
            d=ImageDraw.Draw(img)
            if "subtitle" in c:
                d.rounded_rectangle((116,510,524,567),radius=16,fill="#14232b",outline=hue)
                d.text((320,538),c["subtitle"],font=FONT[29],fill=hue,anchor="mm")
            d.line((35,582,605,582),fill="#748b87",width=2)
            d.line((35,582,35+570*sec/t,582),fill=hue,width=3)
            d.text((35,596),"DESIGN AUDITION, NOT GAMEPLAY",font=FONT[13],fill="#d6dfd9")
            d.text((605,596),f"{i+1:02d} / {len(cues):02d}",font=FONT[13],fill="#d6dfd9",anchor="ra")
            ff.stdin.write(img.convert("RGB").tobytes())
        ff.stdin.close()
        if ff.wait(): raise RuntimeError(mp4)
    sound.unlink()
    print(mp4,round(t,2),flush=True)


def main(args):
    out=args.out
    out.mkdir(parents=True,exist_ok=True)
    pack=json.loads(args.map.read_text())
    assert len(pack["cues"])==len({c["id"] for c in pack["cues"]})
    sounds=palette(args)
    rendered={c["id"]:cue_wave(c,sounds) for c in pack["cues"]}
    assert all(np.max(np.abs(y))>.075 and np.all(np.isfinite(y)) for y in rendered.values())
    assert len({y.tobytes() for y in rendered.values()})==len(rendered), "duplicate cues"
    w=out/"cue-wav"
    w.mkdir(exist_ok=True)
    for key,y in rendered.items():
        write(w/(key+".wav"),RATE,(y*32767).astype(np.int16))
    sheet=out/"Gopher sound cue map.md"
    sheet.write_text(docs(pack),encoding="utf-8")
    bundle=out/"Gopher Slingshot - full sound cue bank.zip"
    with zipfile.ZipFile(bundle,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=5) as archive:
        archive.write(sheet,"Sound cue map.md")
        archive.write(args.map,"moment_cue_map.json")
        for path in sorted(w.glob("*.wav")):
            archive.write(path,"cues/"+path.name)
    print(bundle,len(rendered),flush=True)
    showcase(pack,rendered,args.portraits,out)


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for name in ("recordings","reactions","foley","portraits","out"):
        p.add_argument("--"+name,type=Path,required=True)
    p.add_argument("--map",type=Path,default=Path(__file__).with_name("moment_cue_map.json"))
    main(p.parse_args())
