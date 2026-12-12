"""Render the Goose Inspector's original Foley at the game's cue boundaries."""

from pathlib import Path
from subprocess import run

import numpy as np
from scipy.signal import butter, sosfilt


RATE = 32_000
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "apps/web/public/audio/v1"
rng = np.random.default_rng(41825)


def time(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def envelope(t, attack, decay):
    return np.minimum(t / attack, 1) ** 2 * np.exp(-t / decay)


def noise(t, lo, hi):
    grain = rng.normal(0, 1, len(t))
    return sosfilt(butter(2, [lo, hi], btype="bandpass", fs=RATE, output="sos"), grain)


def add(dst, src, at, level=1.0):
    offset = round(at * RATE)
    count = max(0, min(len(src), len(dst) - offset))
    dst[offset:offset + count] += level * src[:count]


def wood_break():
    out = np.zeros_like(time(.56))
    for at, gain, pitch in [(0, 1, 173), (.028, .43, 132), (.073, .28, 215)]:
        t = time(.26)
        snap = 1.6 * noise(t, 550, 8600) * envelope(t, .0014, .024)
        flex = np.sin(2 * np.pi * (pitch * t - 75 * t ** 2)) * envelope(t, .003, .031)
        add(out, np.tanh(snap + .75 * flex), at, gain)
    t = time(.34)
    add(out, noise(t, 440, 6500) * envelope(t, .004, .086), .082, .41)
    return out


def wreck_lands():
    out = np.zeros_like(time(.87))
    for at, gain, pitch in [(.0, 1, 102), (.09, .54, 127), (.24, .42, 143), (.43, .26, 172)]:
        t = time(.25)
        knock = np.sin(2 * np.pi * (pitch * t - 70 * t ** 2))
        texture = .73 * noise(t, 300, 5600)
        add(out, (knock + texture) * envelope(t, .004, .038), at, gain)
    t = time(.62)
    add(out, noise(t, 900, 5700) * envelope(t, .045, .19), .11, .35)
    return out


def spring():
    t = time(1.71)
    trajectory = np.interp(t, [0,.14,.49,.93,1.33,1.71],[240,575,813,534,315,220])
    hz = trajectory * (1 + .12 * np.sin(2 * np.pi * (10.5 * t + 1.9 * t ** 2)) * np.exp(-.35*t))
    phase = 2 * np.pi * np.cumsum(hz) / RATE
    tone = .85 * np.sin(phase) + .38 * np.sin(phase * 2.07) + .16 * np.sin(phase * 3.24)
    chatter = .25 * noise(t, 650, 4400) * envelope(t, .006, .12)
    fade = np.minimum((1.71 - t) / .28, 1)
    return (tone * envelope(t, .019, .57) * fade + chatter) * .77


def hardhat():
    out = np.zeros_like(time(.82))
    for at, level, root in [(0, 1, 470), (.14, .34, 655), (.25, .17, 817)]:
        t = time(.50)
        ring = sum(w * np.sin(2 * np.pi * root * h * t) * np.exp(-t / d)
                   for w, h, d in [(1,1,.14),(.55,1.58,.09),(.33,2.93,.055),(.22,4.06,.037)])
        clink = .50 * noise(t, 1220, 10400) * envelope(t, .0012, .017)
        add(out, (ring * np.minimum(t / .002, 1) + clink) * .65, at, level)
    return out


def honk_voice(seconds, frequency):
    t = time(seconds)
    bend = frequency * (1 + .165 * np.sin(np.pi * t / seconds) - .16 * t / seconds)
    bend *= 1 + .029 * np.sin(2 * np.pi * 25 * t) + .011 * np.sin(2 * np.pi * 57*t)
    phase = 2 * np.pi * np.cumsum(bend) / RATE
    carrier = np.tanh(3.7 * np.sin(phase) + 1.4 * np.sin(2*phase + .55))
    mouth = sum(w * sosfilt(butter(2, [lo, hi], btype="bandpass", fs=RATE, output="sos"),carrier)
                for w,lo,hi in [(.93,415,940),(.57,1030,2050),(.26,2180,3550)])
    breath = .19 * noise(t, 720, 5100) * (.55 + .45*np.sin(phase))
    shape = np.minimum(t/.033,1)**2 * np.minimum((seconds-t)/.101,1)**2
    return np.tanh((mouth+breath)*1.46) * shape


def honks():
    out = np.zeros_like(time(1.04))
    add(out, honk_voice(.37, 315), 0, .86)
    add(out, honk_voice(.51, 284), .46, 1)
    return out


def export(name, samples):
    peak = np.max(np.abs(samples))
    audio = np.asarray(samples / max(1, peak/.88), dtype="<f4")
    run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1",
         "-i", "-", "-codec:a", "libmp3lame", "-b:a", "64k", str(OUT / (name + ".mp3"))],
        input=audio.tobytes(), check=True)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, effect in [("goose_snap", wood_break), ("goose_wreck", wreck_lands),
                         ("goose_spring", spring), ("goose_hardhat", hardhat), ("goose_honk", honks)]:
        export(name, effect())
