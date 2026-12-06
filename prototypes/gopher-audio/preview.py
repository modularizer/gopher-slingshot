"""Generate original subtitled Gopher Slingshot sound sketches. Requires numpy, scipy, Pillow, FFmpeg."""
import argparse
import math
from pathlib import Path
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

RATE = 48000
FPS = 24
SIZE = (640, 720)
LETTER = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
SMALL = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
TEXT = tuple(ImageFont.truetype(LETTER, n) for n in (16, 24, 33, 52))
BODY = ImageFont.truetype(SMALL, 19)
RNG = np.random.default_rng(91372)
PALETTE = {
    "01-hoop-de-hoop": ("The lobby", "A greeting and a shoulder check", (22, 45, 45), (14, 26, 35)),
    "02-draw-and-release": ("Draw & release", "Elastic, effort, air, and dirt", (56, 43, 37), (27, 27, 40)),
    "03-splash-rescue": ("Splash & rescue", "Cold water, bubbles, and a call back", (31, 66, 79), (13, 31, 46)),
}
VOICINGS = {
    "i": (390, 2410, 3210),
    "e": (530, 2030, 3060),
    "u": (330, 860, 2280),
    "a": (780, 1480, 2700),
    "o": (480, 930, 2530),
    "r": (410, 1150, 2110),
    "m": (270, 1170, 2240),
}
WORDS = {
    "tikkit": [("t", "i", 0.14), ("k", "i", 0.17)],
    "vra-kik": [("v", "a", 0.20), ("k", "i", 0.15)],
    "brru": [("b", "u", 0.29)],
    "mrrak": [("m", "r", 0.32), ("k", "a", 0.15)],
    "krru-pik": [("k", "u", 0.28), ("p", "i", 0.16)],
    "eek": [("'", "e", 0.23)],
    "hmm": [("m", "m", 0.37)],
}
VOICES = {"jerry": (415, 1.06, .3), "frank": (315, .96, .2), "rescue": (360, .89, .15)}
SPEECH = {
    "01-hoop-de-hoop": [
        (.86, "jerry", ["tikkit"], "Tikkít?", 1, 1.1),
        (2.25, "frank", ["tikkit", "brru"], "Tikkít! Brrú.", .96, 1.15),
        (5.0, "jerry", ["vra-kik"], "Vrá-kik!", .92, .88),
    ],
    "02-draw-and-release": [
        (.31, "jerry", ["tikkit"], "Tikkít…", .92, .82),
        (1.10, "jerry", ["hmm"], "", .91, .9),
        (1.57, "jerry", ["mrrak"], "Mrrák!", 1.10, 1.05),
        (2.40, "jerry", ["eek"], "", 1.18, .95),
        (5.17, "jerry", ["brru"], "Brrú.", .86, .72),
    ],
    "03-splash-rescue": [
        (.40, "jerry", ["eek"], "", 1.13, .8),
        (3.07, "jerry", ["krru-pik"], "Krrú-pik?", .90, .82),
        (4.86, "rescue", ["krru-pik", "tikkit"], "Krrú-pik! Tikkít.", .96, 1.12),
        (6.71, "jerry", ["brru"], "Brrú…", .88, .68),
    ],
}
NAMES = {
    "01-hoop-de-hoop": "01 Lobby greeting",
    "02-draw-and-release": "02 Sling stretch and takeoff",
    "03-splash-rescue": "03 Splash and rescue",
}
DURATIONS = {"01-hoop-de-hoop": 7.8, "02-draw-and-release": 7.1, "03-splash-rescue": 8.0}


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def pad(n):
    return np.zeros((int(n * RATE), 2), dtype=np.float64)


def noise(n, low, high):
    return sosfilt(butter(2, [low, high], btype="bandpass", fs=RATE, output="sos"), RNG.normal(0, 1, n))


def fade(y, first=.008, last=.024):
    a, b = (min(len(y)//2, int(x * RATE)) for x in (first, last))
    result = y.copy()
    if a:
        result[:a] *= np.linspace(0, 1, a).reshape((-1,) + (1,) * (y.ndim - 1))
    if b:
        result[-b:] *= np.linspace(1, 0, b).reshape((-1,) + (1,) * (y.ndim - 1))
    return result


def syllable(onset, vowel, duration, voice, bend, final):
    pitch, scale, rough = VOICES[voice]
    n = int(duration * RATE)
    t = np.arange(n) / RATE
    u = t / duration
    curve = pitch * bend * (1.07 - .22*u + .19*np.sin(np.pi*u) + final*.21*u*u)
    curve *= 1 + .022*np.sin(2*np.pi*(15*t + .6*t*t)) + .013*np.sin(2*np.pi*37*t)
    phase = 2*np.pi*np.cumsum(curve)/RATE
    y = np.zeros(n)
    f1, f2, f3 = VOICINGS[vowel]
    for h in range(1, 20):
        hz = h * curve
        n1 = np.exp(-.5*((hz-scale*f1)/210)**2)
        n2 = np.exp(-.5*((hz-scale*f2)/480)**2)
        n3 = np.exp(-.5*((hz-scale*f3)/825)**2)
        weights = (.19 + .85*n1 + .63*n2 + .16*n3) / h**.75
        y += weights * np.sin(phase * h + .11*h*np.sin(2*np.pi*7.3*t))
    envelope = smooth(u/.18) * smooth((1-u)/.29)
    voice_part = envelope * (y*(1 + rough*np.sin(2*np.pi*32*t)) + .10*noise(n, 430, 6500))
    voice_part /= max(.1, abs(voice_part).max())
    consonant_n = int((.043 if onset in "tkp" else .030) * RATE)
    ct = np.arange(consonant_n)/RATE
    consonant = noise(consonant_n, 1600, 7400) * np.exp(-ct/(.012 if onset in "tkp" else .028))
    if onset in "mbv":
        consonant = .38*consonant + .22*np.sin(2*np.pi*pitch*.7*ct)*np.exp(-ct/.018)
    elif onset == "'":
        consonant *= .18
    return fade(np.r_[consonant * .55, voice_part], .003, .025)


def phrase(words, voice, bend, lift):
    pieces = []
    for i, word in enumerate(words):
        for j, (c, v, d) in enumerate(WORDS[word]):
            final = lift if j == len(WORDS[word])-1 else 0
            pieces.append(syllable(c, v, d / (1 + (i % 2)*.18), voice, bend*(1-j*.04), final))
            pieces.append(np.zeros(int(RATE*.017)))
        pieces.append(np.zeros(int(RATE*.11)))
    return np.concatenate(pieces)


def place(mix, y, at, gain, pan=0.0):
    start = int(RATE*at)
    n = min(len(y), len(mix)-start)
    if n <= 0:
        return
    take = y[:n]
    if take.ndim == 1:
        take = take[:, None] * np.sqrt(np.array([1-pan, 1+pan])/2)
    mix[start:start+n] += take*gain


def put_stem(mix, path, at, gain, length=None):
    sample_rate, y = wavfile.read(path)
    assert sample_rate == RATE
    if np.issubdtype(y.dtype, np.integer):
        y = y.astype(np.float64) / np.iinfo(y.dtype).max
    if length:
        y = y[:int(length*RATE)]
    place(mix, fade(y), at, gain)


def chimes(mix, notes, start, gain):
    for i, pitch in enumerate(notes):
        t = np.arange(int(.9*RATE)) / RATE
        hz = 440 * 2**((pitch-69)/12)
        x = np.sin(2*np.pi*hz*t) + .23*np.sin(2*np.pi*hz*2.02*t)*np.exp(-t*9)
        place(mix, fade(x*np.exp(-t*5), .005, .09), start+i*.18, gain, (-1)**i*.15)


def rotor(mix):
    t = np.arange(int(3.65*RATE))/RATE
    level = np.clip((t-.05)/.7, 0, 1) * np.clip((3.65-t)/.52, 0, 1)
    c = np.sin(2*np.pi*(29*t+12*t*t/3.65)) + .28*np.sin(2*np.pi*85*t)
    grain = noise(len(t), 85, 480)
    pulse = .27 + .73*np.maximum(0, np.sin(2*np.pi*(6.3*t + .4*t*t)))**2
    place(mix, fade((.64*c + .7*grain)*pulse*level), 3.95, .15, .45)


def mix_scene(key, stems, path):
    mix = pad(DURATIONS[key])
    captions = []
    for offset, voice, words, caption, bend, lift in SPEECH[key]:
        sound = phrase(words, voice, bend, lift)
        place(mix, sound, offset, .65 if voice == "jerry" else .60, -.19 if voice == "jerry" else .25)
        if caption:
            captions.append((offset-.02, offset + max(.78, len(sound)/RATE+.28), caption, voice))
    if key.startswith("01"):
        music = pad(DURATIONS[key])
        put_stem(music, stems/"lobby-loop.wav", 0, .44)
        for start, stop, *_ in captions:
            ix = slice(int(max(start,0)*RATE), int(stop*RATE))
            music[ix] *= .63
        mix += fade(music, .04, .32)
        put_stem(mix, stems/"dirt.wav", 3.68, .29, .84)
        chimes(mix, [72, 76, 79], 6, .13)
    if key.startswith("02"):
        put_stem(mix, stems/"band.wav", .9, .66)
        put_stem(mix, stems/"air.wav", 2.14, .53)
        put_stem(mix, stems/"dirt.wav", 4.48, .54)
        chimes(mix, [64, 67, 72], 6.0, .10)
    if key.startswith("03"):
        put_stem(mix, stems/"splash-rescue.wav", 1.06, .68)
        rotor(mix)
        chimes(mix, [57, 64, 69, 72], 6.42, .14)
    mix = fade(mix, .035, .30)
    mix = np.tanh(mix*1.27)
    wavfile.write(path, RATE, (mix * (32767*.89/max(.62, abs(mix).max()))).astype(np.int16))
    return captions, mix


def background(top, last):
    y, x = np.mgrid[0:SIZE[1], 0:SIZE[0]].astype(float)
    gradient = (y/SIZE[1])[..., None]
    light = np.exp(-(((x-320)/245)**2 + ((y-300)/200)**2))[..., None]
    rgb = np.array(top)*(1-gradient)+np.array(last)*gradient+light*np.array([28,22,14])
    return Image.fromarray(np.uint8(np.clip(rgb,0,255))).convert("RGBA")


def caption_box(img, captions, t):
    for start, stop, line, voice in captions:
        if start <= t < stop:
            draw = ImageDraw.Draw(img)
            w = draw.textlength(line, font=TEXT[2])
            draw.rounded_rectangle((320-w/2-22, 518, 320+w/2+22, 575), radius=18, fill="#101b25", outline="#b5a681")
            color = "#ffd681" if voice=="jerry" else "#b8edfc"
            draw.text((320, 545), line, font=TEXT[2], fill=color, anchor="mm")
            break


def draw_header(img, key):
    title, desc, *_ = PALETTE[key]
    d = ImageDraw.Draw(img)
    d.text((34, 28), "GOPHER SLINGSHOT  /  AUDIO SKETCH " + key[:2], font=TEXT[0], fill="#d6c9a8")
    d.line((34, 57, 606, 57), fill="#b8aa804a", width=1)
    d.text((34, 71), title, font=TEXT[3], fill="#f7edda")
    d.text((37, 136), desc, font=BODY, fill="#d5d5cf")


def portrait(img, photo, x, y, s, angle=0):
    actor = photo.resize((int(s),int(s)), Image.Resampling.LANCZOS)
    if angle:
        actor = actor.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    img.alpha_composite(actor, (int(x-actor.width/2),int(y-actor.height/2)))


def highlight(captions, t, who):
    return any(start <= t < stop and voice == who for start, stop, _, voice in captions)


def lobby_art(img, photos, captions, t):
    d = ImageDraw.Draw(img)
    shove = smooth((t-3.35)/.9)
    for x in [148, 491]:
        d.ellipse((x-106, 438, x+106, 489),fill="#112835",outline="#a08d64",width=2)
        d.arc((x-101,440,x+101,485),0,180,fill="#dbc18d",width=2)
    jx = 165 - shove*20
    fx = 500 - shove*92
    lift = 26*max(0, np.sin((t-3.35)*np.pi/.88))*float(t>=3.35 and t<4.23)
    portrait(img,photos["jerry"],jx,347+5*np.sin(t*3)-lift,214+7*highlight(captions,t,"jerry"),13*shove)
    portrait(img,photos["frank"],fx,344+5*np.cos(t*3)-lift/2,211+7*highlight(captions,t,"frank"),-9*shove)
    if 3.60 <= t <= 3.96:
        d.text((291,334),"✦",font=TEXT[3],fill="#ffeeb2",anchor="mm")


def launch_art(img, photos, captions, t):
    d = ImageDraw.Draw(img)
    stretch = smooth((t-.9)/1.24)
    overshoot = 0 if t < 2.14 else 72*np.exp(-6*(t-2.14))*np.sin(23*(t-2.14))
    d.ellipse((154,440,474,491),fill="#242a3b",outline="#776e65",width=2)
    pouch = 340+104*stretch if t < 2.14 else 334+overshoot
    points = [(232,256),(291,319),(319,390),(318,462),(288,475)]
    d.line(points,fill="#e5ae73",width=17,joint="curve")
    d.line([(319,390),(370,323),(420,251)],fill="#e5ae73",width=17,joint="curve")
    d.line([(232,256),(324,pouch),(420,251)],fill="#edd67f",width=6,joint="curve")
    if t < 2.14:
        portrait(img,photos["jerry"],324,pouch-93,170-12*stretch,-8*stretch)
    elif t < 3.42:
        u = smooth((t-2.14)/1.28)
        portrait(img,photos["jerry"],324+290*u,316-108*u,166-120*u,-160*u)
        d.arc((265,174,650,393),220,348,fill="#6dccba",width=4)
    elif t > 4.47:
        portrait(img,photos["jerry"],402,363,151,-13*np.exp(-2*(t-4.5)))
        for i in range(16):
            px = 410 + math.cos(i*2.4)*(4+60*smooth((t-4.47)/.6))
            py = 423 + math.sin(i*2.4)*(4+30*smooth((t-4.47)/.6))
            d.ellipse((px,py,px+4,py+4),fill="#f7b572")


def rescue_art(img, photos, captions, t):
    d = ImageDraw.Draw(img)
    for j in range(11):
        points = [(x, 365+j*12+(4+j*.3)*math.sin(.023*x+t*2.6-j))
                  for x in range(31,610,5)]
        d.line(points,fill=("#5b8ba3","#47748d","#30566e","#427f94")[j%4],width=2)
    y = 239 + smooth((t-.45)/.64)*153 if t < 1.1 else 398+6*np.sin(t*3)
    if t > 3:
        d.ellipse((178, y+48, 318, y+89),outline="#fe9365",width=12)
        d.arc((178,y+48,318,y+89),35,78,fill="#ffe1ae",width=11)
        d.arc((178,y+48,318,y+89),200,245,fill="#ffe1ae",width=11)
    portrait(img,photos["jerry"],248,y,138,18*np.exp(-abs(t-1.1)*3))
    if 1.07 < t < 2.7:
        for i in range(21):
            dt = t-1.07
            spread = 55*dt
            x = 248+math.cos(i*2.4)*spread
            r = 3+dt*1.7
            yy = 464+math.sin(i*2.4)*spread*.5-96*dt+52*dt**2
            d.ellipse((x-r,yy-r,x+r,yy+r),outline="#c8f5fe",width=2)
    if t > 3.85:
        shift = (1-smooth((t-3.85)/1.25))*250
        d.line((465+shift,251,327,456),fill="#afb6b8",width=2)
        d.line((383+shift,192,535+shift,192),fill="#d4ecf3",width=3)
        d.line((416+shift,207,506+shift,207),fill="#aeccd4",width=2)
        portrait(img,photos["frank"],460+shift,279,145,-8)
        d.rounded_rectangle((401+shift,330,524+shift,344),radius=6,fill="#f3a168")
        d.arc((406+shift,338,518+shift,355),0,180,fill="#cfdecf",width=3)


def footer(img, t, music, duration):
    d = ImageDraw.Draw(img)
    d.line((34, 598, 606, 598),fill="#938776",width=1)
    for i in range(68):
        time = t + (i-33)*.016
        frame = max(0,min(len(music)-1,int(time*RATE)))
        rms = np.max(np.abs(music[max(0,frame-520):frame+520]))
        h = 1+26*rms
        x = 33+i*8.55
        color = "#ffd78b" if i < 34 else "#799ca0"
        d.line((x, 633-h, x,633+h),fill=color,width=3)
    d.text((34, 677), "SOUND STUDY   •   NOT GAMEPLAY FOOTAGE",font=TEXT[0], fill="#b6c8c7")
    d.text((606,677), f"{t:04.1f} / {duration:04.1f}",font=TEXT[0],fill="#dbcfba",anchor="ra")


def render(key, public, stems, out):
    wav = out/(key+".wav")
    captions, music = mix_scene(key, stems, wav)
    bg = background(*PALETTE[key][2:])
    draw_header(bg,key)
    photos = {
        who: Image.open(public/"characters"/filename).convert("RGBA")
        for who,filename in (("jerry","01-classic.png"),("frank","02-pilot.png"))
    }
    movie = out/(NAMES[key]+".mp4")
    ff = subprocess.Popen([
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-f", "rawvideo", "-pixel_format","rgb24","-video_size", "640x720",
        "-framerate",str(FPS),"-i","-", "-i",str(wav),
        "-c:v","libx264","-preset","veryfast","-crf","23","-pix_fmt","yuv420p",
        "-c:a","aac","-b:a","144k","-shortest","-movflags","+faststart",str(movie),
    ], stdin=subprocess.PIPE)
    assert ff.stdin
    art = lobby_art if key.startswith("01") else launch_art if key.startswith("02") else rescue_art
    for frame in range(math.ceil(DURATIONS[key]*FPS)):
        t = frame/FPS
        img = bg.copy()
        art(img,photos,captions,t)
        caption_box(img,captions,t)
        footer(img,t,music,DURATIONS[key])
        ff.stdin.write(img.convert("RGB").tobytes())
    ff.stdin.close()
    if ff.wait():
        raise RuntimeError(movie)
    return movie


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--public", type=Path, required=True)
    parser.add_argument("--stems", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    opts = parser.parse_args()
    opts.out.mkdir(exist_ok=True, parents=True)
    for scene in PALETTE:
        print(render(scene, opts.public, opts.stems, opts.out), flush=True)
