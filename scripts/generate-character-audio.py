"""Render short, original selection Foley for every built-in Gopher character."""
from pathlib import Path
from subprocess import run

import numpy as np
from scipy.signal import butter, sosfilt

RATE = 24_000
OUT = Path(__file__).resolve().parents[1] / "apps/web/public/audio/v1"
rng = np.random.default_rng(71187)

# start, duration, pitch endpoints, instrument, relative level
SCORES = {
    "classic": [(0,.36,205,395,"spring",1),(.18,.22,337,215,"wood",.34)],
    "pilot": [(0,.50,83,103,"propeller",1),(.32,.17,570,740,"radio",.36)],
    "engineer": [(0,.14,550,520,"ratchet",1),(.12,.23,840,660,"ratchet",.80)],
    "scientist": [(0,.27,270,560,"bubble",.70),(.20,.32,360,940,"bubble",1),(.46,.14,950,670,"glass",.53)],
    "cowboy": [(0,.26,495,578,"twang",1),(.23,.31,355,228,"twang",.90)],
    "viking": [(0,.60,151,139,"horn",1),(.07,.33,91,76,"drum",.74)],
    "ninja": [(0,.36,320,285,"whoosh",1),(.18,.30,1180,960,"steel",.48)],
    "astronaut": [(0,.11,640,640,"radio",.77),(.13,.13,921,921,"radio",.88),(.26,.36,300,94,"propeller",.55)],
    "wizard": [(0,.54,654,663,"glass",.75),(.09,.53,980,982,"glass",.56),(.17,.67,1370,1290,"glass",.58)],
    "robot": [(0,.14,330,440,"servo",1),(.15,.18,477,388,"servo",.92),(.34,.16,260,515,"servo",.8)],
    "plumber": [(0,.34,216,67,"bubble",1),(.25,.24,225,320,"wood",.45)],
    "ballerina": [(0,.40,589,589,"box",.73),(.11,.45,740,740,"box",.80),(.23,.53,881,881,"box",.72)],
    "football-player": [(0,.25,110,61,"drum",1),(.19,.30,1840,1710,"whistle",.57)],
    "explorer": [(0,.21,294,287,"reed",.74),(.16,.22,392,387,"reed",.67),(.33,.30,523,536,"reed",.65)],
    "chef": [(0,.32,710,660,"pan",1),(.17,.25,420,402,"pan",.57),(.26,.36,310,240,"fizz",.34)],
    "artist": [(0,.26,310,226,"brush",.62),(.17,.21,283,510,"bubble",.77),(.32,.27,165,85,"spring",.9)],
    "gamer": [(0,.10,329,329,"chip",.62),(.10,.10,494,494,"chip",.66),(.20,.10,665,665,"chip",.73),(.30,.24,987,650,"chip",.66)],
    "medic": [(0,.15,861,861,"pulse",.68),(.19,.15,860,860,"pulse",.68),(.35,.27,467,592,"pulse",.58)],
    "pirate": [(0,.41,690,659,"bell",.76),(.16,.23,1510,1190,"whistle",.80),(.35,.34,723,714,"bell",.53)],
    "athlete": [(0,.36,493,755,"whistle",.76),(.24,.24,706,552,"spring",.80)],
    "frost-scout": [(0,.47,1110,1130,"ice",.91),(.11,.49,1481,1400,"ice",.60),(.28,.46,745,711,"ice",.57)],
    "aurora-sage": [(0,.71,271,415,"shimmer",.75),(.17,.52,442,615,"shimmer",.54),(.32,.41,664,667,"glass",.39)],
    "ember-ace": [(0,.30,320,470,"fizz",1),(.12,.50,175,482,"horn",.60),(.37,.28,519,280,"drum",.72)],
}

# Partials, attack/decay in seconds, noise level and timbre, and pulse speed.
VOICES = {
    "spring": ([(1,1),(2.04,.32),(4.1,.18)], .018,.18,.06,(350,4000), 0),
    "wood": ([(1,1),(2.71,.46),(4.1,.15)], .003,.041,.27,(400,3100), 0),
    "propeller": ([(1,1),(2,.45),(3,.37)], .05,.34,.39,(175,1700), 26),
    "radio": ([(1,1),(3,.18),(4,.08)], .012,.14,.16,(1200,4300), 16),
    "ratchet": ([(1,1),(1.48,.62),(2.99,.40)], .002,.095,.62,(970,8400), 39),
    "bubble": ([(1,1),(2.03,.18),(3,.06)], .015,.20,.10,(210,1600), 17),
    "glass": ([(1,1),(2.36,.37),(4.33,.23)], .006,.29,.02,(1800,8500), 0),
    "twang": ([(1,1),(2,.54),(3,.30),(4,.24),(6,.11)], .003,.19,.11,(540,4700), 6),
    "horn": ([(1,1),(2,.66),(3,.56),(4,.45),(5,.27)], .087,.47,.10,(220,2600), 8),
    "drum": ([(1,1),(1.89,.42),(3.43,.31)], .002,.065,.32,(95,3700), 0),
    "whoosh": ([(1,.12)], .07,.115,1.0,(380,3600), 0),
    "steel": ([(1,1),(1.53,.64),(2.92,.36),(4.4,.18)], .003,.14,.12,(2100,9200), 0),
    "servo": ([(1,1),(2,.61),(3,.29),(5,.12)], .008,.16,.36,(410,2800), 28),
    "box": ([(1,1),(2.01,.26),(3.92,.24),(5.41,.06)], .005,.20,.015,(1200,6900), 0),
    "whistle": ([(1,1),(2,.16)], .034,.24,.10,(1240,8200), 11),
    "reed": ([(1,1),(2,.75),(3,.44),(5,.27),(7,.13)], .04,.21,.14,(390,2880), 5),
    "pan": ([(1,1),(1.87,.58),(3.88,.52),(6.29,.23)], .002,.14,.31,(740,8000), 0),
    "fizz": ([(1,.16),(3,.03)], .018,.17,1,(1450,9400), 38),
    "brush": ([(1,.13)], .06,.14,.98,(560,3500), 12),
    "chip": ([(1,1),(3,.42),(5,.19),(7,.10)], .005,.14,.015,(1300,3500), 0),
    "pulse": ([(1,1),(2,.23),(4,.05)], .009,.10,.03,(420,2000), 0),
    "bell": ([(1,1),(1.98,.4),(2.39,.47),(3.31,.34)], .004,.26,.06,(2200,6900), 0),
    "ice": ([(1,1),(1.43,.40),(2.09,.28),(3.97,.15)], .011,.31,.13,(2500,9200), 14),
    "shimmer": ([(1,1),(1.51,.51),(2.002,.23)], .12,.40,.07,(1100,5400), 6),
}


def note(seconds, start, end, name):
    partials, rise, decay, air, band, pulse = VOICES[name]
    t = np.arange(round(seconds * RATE)) / RATE
    wobble = (1 + .017 * np.sin(2 * np.pi * 6.6 * t)) if name in {
        "spring", "reed", "whistle", "shimmer"
    } else 1
    hz = (start + (end - start) * t / seconds) * wobble
    phase = np.cumsum(hz) * (2 * np.pi / RATE)
    harmonics = sum(gain * np.sin(phase * ratio) * np.exp(-t * i * 1.35)
                    for i, (ratio, gain) in enumerate(partials) if ratio * max(start, end) < RATE / 2)
    noise = sosfilt(butter(2, band, fs=RATE, btype="bandpass", output="sos"),
                    rng.normal(size=len(t)))
    texture = (harmonics + noise * air) * (1 if not pulse else .69 + .31 * np.cos(t * 2 * np.pi * pulse))
    edge = np.minimum(t / rise, 1) * np.minimum((seconds - t) / .027, 1)
    return texture * edge * np.exp(-t / decay)


def render(name, score):
    audio = np.zeros(round(max(at + length for at, length, *_ in score) * RATE) + 2)
    for at, length, start, end, voice, gain in score:
        samples = note(length, start, end, voice)
        offset = round(at * RATE)
        audio[offset:offset + len(samples)] += samples * gain
    maximum = np.max(np.abs(audio))
    soft = np.tanh(audio * (.76 / max(.2, maximum)))
    run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-",
         "-codec:a", "libmp3lame", "-b:a", "48k", str(OUT / f"select_{name}.mp3")],
        input=soft.astype("<f4").tobytes(), check=True)


for name, score in SCORES.items():
    render(name, score)
