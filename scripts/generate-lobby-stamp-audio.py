"""Render original stamp Foley and a pitched, performed gopher line (FFmpeg + Flite)."""

from pathlib import Path
from subprocess import PIPE, run

import numpy as np
from scipy.signal import butter, sosfilt

RATE = 32_000
OUT = Path(__file__).resolve().parents[1] / "apps/web/public/audio/v1/lobby_stampede.mp3"
rng = np.random.default_rng(625)
mix = np.zeros(round(5.87 * RATE))


def time(duration):
    return np.arange(round(duration * RATE)) / RATE


def noise(t, low, high):
    filters = butter(2, [low, high], btype="bandpass", fs=RATE, output="sos")
    return sosfilt(filters, rng.standard_normal(len(t)))


def sweep(t, hz):
    return np.sin(2 * np.pi * np.cumsum(hz) / RATE)


def attack(t, rise, decay):
    return np.minimum(t / rise, 1) * np.exp(-t / decay)


def add(at, samples, level):
    offset = round(at * RATE)
    count = min(len(samples), len(mix) - offset)
    mix[offset : offset + count] += samples[:count] * level


def line(words, voice, pitch, tempo):
    # Pitch and speech rate are adjusted independently so the line stays clear.
    filters = (
        f"silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.025,"
        f"rubberband=pitch={pitch}:tempo={tempo}:formant=shifted,"
        "highpass=f=235,lowpass=f=5400,acompressor=threshold=0.095:ratio=2.1:makeup=1.7"
    )
    raw = run(
        [
            "ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"flite=text='{words}':voice={voice}",
            "-af", filters, "-ar", str(RATE), "-ac", "1", "-f", "f32le", "-",
        ],
        check=True, stdout=PIPE,
    ).stdout
    sound = np.frombuffer(raw, dtype="<f4").copy()
    edge = round(0.01 * RATE)
    sound[:edge] *= np.linspace(0, 1, edge)
    sound[-edge:] *= np.linspace(1, 0, edge)
    return sound / max(0.01, np.max(np.abs(sound)))


# Draw starts playback at t=1.58. The downstroke lands at t=2.225.
t = time(.65)
add(0, (noise(t, 390, 3800) + .15 * sweep(t, 820 - 940 * t))
    * np.sin(np.pi * np.minimum(t / .69, 1)) ** 2, .33)
t = time(.48)
body = .78 * sweep(t, 144 * np.exp(-9 * t) + 44) + .27 * sweep(t, 322 - 420 * t)
add(.645, body * attack(t, .003, .085), .73)
add(.646, noise(t, 220, 5600) * attack(t, .001, .040), .72)
t = time(.48)
add(.97, (.52 * sweep(t, 360 + 1200 * t) + noise(t, 580, 4200))
    * attack(t, .028, .077), .25)

# Small, scared first call; a higher second call; then a longer plea.
add(1.17, line("Oh no!", "rms", 1.51, 1.17), .57)
add(1.93, line("Oh no!", "rms", 1.68, 1.06), .57)
add(2.75, line("Help me! I'm flat!", "rms", 1.59, 1.01), .64)

# Paper rustles and little elastic pops as the cast springs back in sequence.
t = time(.21)
for at, hz, level in [(5.04, 281, .27), (5.20, 362, .2), (5.38, 437, .15), (5.64, 325, .13)]:
    pop = sweep(t, hz + 720 * t - 2800 * t ** 2)
    add(at, (.65 * pop + .52 * noise(t, 470, 5400)) * attack(t, .005, .042), level)

run(
    [
        "ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "1",
        "-i", "-", "-codec:a", "libmp3lame", "-b:a", "48k", str(OUT),
    ],
    input=np.tanh(mix * 1.22).astype("<f4").tobytes(), check=True,
)
