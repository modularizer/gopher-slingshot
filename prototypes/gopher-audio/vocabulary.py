"""64 original gopher utterances and the same-line comparison of all 20 voices."""
import argparse
from dataclasses import dataclass
import math
from pathlib import Path
import re
import subprocess

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.io.wavfile import write

from preview import RATE, VOICES, fade, noise, place, syllable
from voice_profiles import VOICE_ROSTER

# Internal game intentions; only the written gopher dialogue is rendered as a subtitle.
# A form has three alternatives in its own family, not just different punctuation.
PACKS = (
    ("01 Burrow chatter", (
        ("greeting", "Tikkít!|ti kit", "Chíu-ra!|tchiu ra", "Vrélli!|vre li", "Pishú!|pi shu"),
        ("invitation", "Kretú?|kre tu", "Yipári?|yi pa ri", "Voshé?|vo she", "Núfik?|nu fik"),
        ("choice_confirmed", "Dúncha.|dun tcha", "Kavó.|ka vo", "Pliví.|pli vi", "Chébbuk.|tche buk"),
        ("mock_protest", "Vrá-kik!|vra kik", "Zháppu!|zha pu", "Trelókk!|tre lok", "Gruví!|gru vi"),
    )),
    ("02 Ready and release", (
        ("ready", "Tik-kávo.|tik ka vo", "Grútti.|gru ti", "Chavík.|tcha vik", "Pó shik.|po shik"),
        ("effort", "Mrrák!|mra k", "Grráto!|gra to", "Druvák!|dru vak", "Vrémm!|vrem"),
        ("release", "Pshí!|pshi", "Chik-vó!|tchik vo", "Zí-krra!|zi kra", "Tchuríp!|tchu rip"),
        ("alarm", "Krrávi!|kra vi", "Yúrrik!|yu rik", "Skavú!|ska vu", "Príchak!|pri tchak"),
    )),
    ("03 Dig and rescue", (
        ("digging", "Dugrúm.|du grum", "Shéka-vru.|she ka vru", "Gnivá.|gni va", "Kroshúk.|kro shuk"),
        ("relief", "Brrú.|bru", "Móvish.|mo vish", "Galuú.|ga luu", "Rrévo.|rre vo"),
        ("distress_call", "Krrú-pik?|kru pik", "Vára-shu?|va ra shu", "Píku-zhé?|pi ku zhe", "Drellú-kri?|dre lu kri"),
        ("reassurance", "Mavúra.|ma vu ra", "Shévu.|she vu", "Póraku.|po ra ku", "Zhí-moru.|zhi mo ru"),
    )),
    ("04 Podium banter", (
        ("victory", "Trivú!|tri vu", "Zheviká!|zhe vi ka", "Kárru-pí!|ka ru pi", "Chivóva!|tchi vo va"),
        ("sulking", "Gmósh.|gmosh", "Vrrép.|vrep", "Dórru.|do ru", "Keshmá.|kesh ma"),
        ("admiration", "Shaví!|sha vi", "Vréko!|vre ko", "Páluvi!|pa lu vi", "Triñík!|tri nyik"),
        ("rematch", "Krevík?|kre vik", "Sháru-to?|sha ru to", "Pavúrik?|pa vu rik", "Zré-api?|zre a pi"),
    )),
)
INTENT = {
    "greeting": (1.02, .66), "invitation": (.94, 1.12), "choice_confirmed": (.93, -.27),
    "mock_protest": (1.10, .20), "ready": (.95, .09), "effort": (.83, -.20),
    "release": (1.18, .42), "alarm": (1.18, 1.25), "digging": (.90, -.08),
    "relief": (.82, -.46), "distress_call": (1.10, 1.36), "reassurance": (.94, -.37),
    "victory": (1.13, .88), "sulking": (.80, -.68), "admiration": (1.02, 1.06),
    "rematch": (.91, 1.17),
}
# These differences are in the voice, not the vocabulary. All can say every line.
ROSTER = {item[0]: item for item in VOICE_ROSTER}
for id_, _, pitch, formants, rasp, _, _ in VOICE_ROSTER:
    VOICES[id_] = (pitch, formants, rasp)

SAMPLE_LINE = "Tikkít! Brrú.|ti kit bru"
READOUT = (480, 540)
FPS = 24
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONTS = {n: ImageFont.truetype(FONT, n) for n in (13, 16, 20, 27, 32, 42)}
SYLLABLE = re.compile(r"([^aeiou]*)([aeiou]+)([^aeiou]*)$")
INK = "#f4edda"
MUTED = "#bdc9c1"
ACCENT = ("#fee4a2", "#b8e0dc", "#a8d8f8", "#ffc6a1")
ROMAN = ("I", "II", "III", "IV")


@dataclass
class Cue:
    start: float
    end: float
    caption: str
    costume: str
    name: str
    group: int
    take: int
    signal: np.ndarray


def decode_form(form):
    return form.split("|", 1)


def burst(code, dur, strength):
    n = round(dur * RATE)
    t = np.arange(n) / RATE
    if code in ("m", "n", "ng", "ny"):
        y = .45 * np.sin(2 * np.pi * 330 * t) + .19 * np.sin(2 * np.pi * 662 * t)
    else:
        low = 1200 if code in ("sh", "zh", "ch") else 2200
        y = noise(n, low, 6600) * (.65 + .35 * np.sin(2 * np.pi * 26 * t))
    return fade(y * np.exp(-t / (.022 if dur < .055 else .041)), .003, .008) * strength


def articulation(token, voice, duration, bend, lift):
    match = SYLLABLE.fullmatch(token)
    if not match:
        # A standalone consonant is an intentional tooth click or release.
        return burst(token, .05, .35)
    start, vowels, end = match.groups()
    consonant = start[0] if start and start[0] in "tkpbmv" else "'"
    # Frication before the vowel tells "sh"/"zh" apart from sharp tooth ticks and rounded notes.
    lead = []
    if any(key in start for key in ("sh", "zh", "tch", "sk", "z")):
        lead.append(burst(start, .049, .41))
    if "r" in start or "n" in start:
        lead.append(syllable("m", "r", .044, voice, bend * .90, -.2) * .23)
    segments = [syllable(consonant, v, duration / len(vowels), voice, bend, lift)
                for v in vowels]
    core = np.concatenate(segments)
    if end:
        core = np.r_[core, burst(end, .045 + .011 * (len(end) > 1), .46)]
    return np.concatenate([*lead, core])


def speak(phonetics, who, intent, take):
    _, _, _, _, _, pace, individual_lift = ROSTER[who]
    bend, lift = INTENT[intent]
    words = phonetics.split()
    chunks = []
    for i, word in enumerate(words):
        vowel_time = (.115 if len(words) > 2 else .161) / pace
        vowel_time *= 1 + (.21 if i == 0 else 0) + (.10 if len(word) > 4 else 0)
        tail = (lift * individual_lift) if i == len(words) - 1 else -.05
        chunks.append(articulation(word, who, vowel_time, bend * (1 + .013*take - .024*i), tail))
        if i + 1 < len(words):
            chunks.append(np.zeros(round((.028 + .008 * (take % 2)) * RATE)))
    return fade(np.concatenate(chunks), .014, .033)


def timed(groups, lineup=False, pack=0):
    offset = .78
    result = []
    for j, group in enumerate(groups):
        if lineup:
            # Keep take, line, context and gain fixed so comparison depends on the character.
            who, name, *_ = group
            intent, forms = "greeting", (SAMPLE_LINE,)
        else:
            intent, *forms = group
            who, name, *_ = VOICE_ROSTER[(5 * pack + j) % len(VOICE_ROSTER)]
        for i, form in enumerate(forms):
            caption, encoded = decode_form(form)
            y = speak(encoded, who, intent, i)
            slot = max(.95, len(y) / RATE + .24) if lineup else max(1.02, len(y) / RATE + .32)
            result.append(Cue(offset, offset + slot, caption, who, name, j, i, y))
            offset += slot + (.09 if lineup else .17)
        if not lineup:
            offset += .55
    return result, offset + .25


def generate_audio(cues, seconds, wav):
    mix = np.zeros((round(seconds * RATE), 2), dtype=np.float64)
    for c in cues:
        x = c.signal / max(.88, np.max(np.abs(c.signal)))
        place(mix, x, c.start + .055, .69)
        # A tiny reflected tail gives the voices room without masking the next take.
        place(mix, x, c.start + .113, .052, .38)
    for i, c in enumerate(cues):
        if c.take != 0 or i == 0:
            continue
        start = c.start - .38
        t = np.arange(int(.2 * RATE)) / RATE
        z = (np.sin(2 * np.pi * 790 * t) + .11*np.sin(2*np.pi*1579*t))*np.exp(-t*19)
        place(mix, fade(z, .009, .022), start, .082)
    mix = np.tanh(mix * 1.22)
    write(wav, RATE, np.asarray(mix*32767, np.int16))


def art_header(title, bg_index):
    # Have the menu art ready as a backdrop, but leave the syllables easy to read.
    tone = ((29,55,50), (54,42,37), (28,54,69), (48,42,61), (34,49,52))[bg_index]
    img = Image.new("RGBA", READOUT, (*tone, 255))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((14,14,466,526), radius=21, outline="#a5ada462", width=1)
    d.text((30,26), "GOPHER SLINGSHOT   /   LANGUAGE STUDY", font=FONTS[13], fill=MUTED)
    d.line((30,51,450,51), fill="#b7ad8470", width=1)
    d.text((30,66), title[3:], font=FONTS[32], fill=INK)
    number = 20 if bg_index == 4 else 4
    d.text((31,109), f"{number} voices  •  same line" if bg_index == 4
           else "Four alternatives in each phrase group", font=FONTS[16], fill=MUTED)
    return img


def portrait_map(public):
    index_path = public / "characters" / "index.json"
    import json
    index = json.loads(index_path.read_text())
    items = {}
    for item in index:
        photo = public / item["src"]
        img = Image.open(photo).convert("RGBA")
        items[item["id"]] = img.resize((180, 180), Image.Resampling.LANCZOS)
    return items


def paint_frame(base, photos, cue, t, total, lineup, pack_number):
    img = base.copy()
    d = ImageDraw.Draw(img)
    hue = ACCENT[(cue.group + pack_number) % 4]
    d.ellipse((133,309,347,351), fill="#11252c", outline="#8a9f91", width=2)
    src = photos[cue.costume]
    ts = (t - cue.start - .055)
    if 0 <= ts < len(cue.signal)/RATE:
        q = max(0, int(ts*RATE))
        amount = float(np.max(np.abs(cue.signal[q:q+900])))
    else:
        amount = 0
    jump = round(8 * amount)
    img.alpha_composite(src, (150, 156-jump))
    d = ImageDraw.Draw(img)
    label = f"{cue.group+1:02d} / 20  ·  {cue.name}" if lineup else f"GROUP {ROMAN[cue.group]}   /   TAKE {cue.take + 1} OF 4"
    d.text((240,367),label,font=FONTS[16],fill=MUTED,anchor="mm")
    d.rounded_rectangle((34,390,446,458),radius=20,fill="#14242d",outline="#a9997a")
    d.text((240,424),cue.caption,font=FONTS[32],fill=hue,anchor="mm")
    d.line((34,491,446,491),fill="#849d98",width=3)
    d.line((34,491,34+412*min(t/total,1),491),fill=hue,width=3)
    d.text((34,504),"GOPHER SUBTITLES   •   NO TRANSLATION",font=FONTS[13],fill=MUTED)
    return img.convert("RGB")


def render(out, title, cues, seconds, photos, pack_number, lineup=False):
    wav, final = (out/(title+ext) for ext in (".wav", ".mp4"))
    generate_audio(cues, seconds, wav)
    base = art_header(title, pack_number)
    command = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-video_size", "480x540", "-r", str(FPS), "-i", "-",
        "-i", str(wav), "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", "-shortest", str(final),
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        assert encoder.stdin is not None
        n = 0
        for f in range(math.ceil(seconds * FPS)):
            t = f/FPS
            while n+1 < len(cues) and t >= cues[n+1].start - .11:
                n += 1
            encoder.stdin.write(paint_frame(base,photos,cues[n],t,seconds,lineup,pack_number).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError(final)
    print(final, len(cues), round(seconds, 1), flush=True)
    wav.unlink()


def validate():
    assert len(VOICE_ROSTER) == len(ROSTER) == 20
    assert len({item[2:] for item in VOICE_ROSTER}) == 20
    assert {group[0] for _, groups in PACKS for group in groups} == set(INTENT)
    deck = []
    for _, groups in PACKS:
        assert len(groups) == 4
        for _, *forms in groups:
            assert len(forms) == 4
            deck.extend(decode_form(form)[0].lower().strip(".?!…") for form in forms)
    assert len(deck) == len(set(deck)) == 64


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--public", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    options=parser.parse_args()
    validate()
    options.out.mkdir(exist_ok=True,parents=True)
    photos=portrait_map(options.public)
    for k,(title,groups) in enumerate(PACKS):
        cues, seconds = timed(groups, pack=k)
        render(options.out, title, cues, seconds, photos, k)
    cues, seconds = timed(VOICE_ROSTER, lineup=True)
    render(options.out, "05 The twenty voices", cues, seconds, photos, 4, True)
