"""Render the game's original fake parade, record scratch, and trombone sting."""

from pathlib import Path
from subprocess import run

import numpy as np

RATE = 24000
OUT = Path(__file__).resolve().parents[1] / "apps/web/public/audio/v1"
random = np.random.default_rng(1721)


def mix(target: np.ndarray, source: np.ndarray, start: float, gain: float) -> None:
    """Mix a single cue at a time offset."""
    index = round(start * RATE)
    length = min(len(source), len(target) - index)
    target[index : index + length] += source[:length] * gain


def window(length: float, attack: float = 0.012, release: float = 0.035) -> np.ndarray:
    """Give the brass and scratch rounded entrances and exits."""
    t = np.arange(round(length * RATE)) / RATE
    return np.sin(0.5 * np.pi * np.minimum(t / attack, 1)) ** 2 * np.sin(
        0.5 * np.pi * np.minimum((length - t) / release, 1)
    ) ** 2


def brass(note: float, length: float, drop: float = 0.0) -> np.ndarray:
    """An original brass voice with the higher harmonics opening like a mute."""
    t = np.arange(round(length * RATE)) / RATE
    pitch = note - drop * np.minimum(t / max(0.1, length - 0.025), 1) ** 2
    hz = 440 * np.exp2((pitch - 69) / 12) * (1 + 0.004 * np.sin(2 * np.pi * 5.4 * t))
    angle = 2 * np.pi * np.cumsum(hz) / RATE
    bloom = 0.47 + 0.53 * np.sin(np.pi * np.minimum(t / 0.15, 1))
    body = sum(
        np.sin(angle * n - 0.28 * n) * strength * (bloom if n > 2 else 1)
        for n, strength in enumerate([0.73, 0.49, 0.38, 0.23, 0.11, 0.04], 1)
    )
    return np.tanh(body) * window(length, 0.017, min(0.09, length * 0.3))


def snare(duration: float) -> np.ndarray:
    """A small parade snare with rattling top noise and a tuned head."""
    t = np.arange(round(duration * RATE)) / RATE
    grain = random.normal(0, 1, len(t) + 1)
    rattle = np.diff(grain) * (0.8 + 0.2 * np.cos(2 * np.pi * 93 * t))
    head = 0.5 * np.sin(2 * np.pi * (180 * t - 160 * t * t))
    return (0.44 * rattle + head) * window(duration, 0.002, 0.028) * np.exp(-t / 0.052)


def parade() -> np.ndarray:
    """A full major-key marching phrase, cut off just before its big finish."""
    output = np.zeros(round(5.52 * RATE))
    beat = 0.385
    melody = [72, 76, 79, 84, 79, 76, 74, 77, 81, 86, 84, 79, 77, 79, 84]
    for step, note in enumerate(melody):
        at = 0.025 + beat * step
        if at >= 5.48:
            break
        length = 0.56 if step == 13 else (0.32 if step % 3 else 0.35)
        mix(output, brass(note, length), at, 0.36)
        mix(output, brass(note - (4 if step % 4 == 0 else 7), length * 0.93), at + 0.014, 0.17)
        bass = [48, 48, 55, 55, 53, 53, 55][min(step // 2, 6)]
        mix(output, brass(bass, 0.27), at, 0.25)
        mix(output, snare(0.105), at + 0.002, 0.17 if step % 2 else 0.10)
        mix(output, snare(0.07), at + beat / 2, 0.09)
        if step % 4 == 3:
            mix(output, snare(0.065), at + beat * 0.75, 0.11)
    return output


def scratch() -> np.ndarray:
    """Push and stop an imaginary off-centre vinyl groove."""
    length = 0.30
    t = np.arange(round(length * RATE)) / RATE
    speed = np.interp(t, [0, 0.055, 0.105, 0.165, 0.24, 0.30], [0.56, 1.7, 1.2, 0.3, 0.58, 0.01])
    phase = 2 * np.pi * np.cumsum((540 * speed + 85)) / RATE
    clicks = np.diff(random.normal(0, 1, len(t) + 1))
    grain = 0.55 + 0.45 * np.sin(phase * 0.095) ** 2
    groove = (np.sin(phase) + 0.38 * np.sin(phase * 2.32) + 0.19 * clicks) * grain
    return np.tanh(groove * 1.7) * window(length, 0.005, 0.089)


def cancellation() -> np.ndarray:
    """The record stops; the band's last attempt trails into a sad trombone."""
    output = np.zeros(round(4.1 * RATE))
    mix(output, scratch(), 0, 0.79)
    notes = [(0.51, 58, 0.45, 0.55), (1.12, 55, 0.57, 0.82),
             (1.85, 53, 0.64, 1.05), (2.65, 49, 1.33, 5.4)]
    for start, note, length, bend in notes:
        voice = brass(note, length, bend)
        wah = 0.69 + 0.31 * np.cos(2 * np.pi * np.arange(len(voice)) / RATE * 5.0)
        mix(output, voice * wah, start, 0.47)
    return output


def write(name: str, samples: np.ndarray) -> None:
    """Encode a small mono file peaking at -3 dB before the game mixer."""
    peak = np.max(np.abs(samples))
    pcm = (samples * (0.70 / peak) * 32767).astype("<i2")
    OUT.mkdir(parents=True, exist_ok=True)
    run(
        ["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1",
         "-i", "pipe:0", "-codec:a", "libmp3lame", "-b:a", "48k", str(OUT / (name + ".mp3"))],
        input=pcm.tobytes(),
        check=True,
    )


if __name__ == "__main__":
    write("bullseye_parade", parade())
    write("bullseye_cancel", cancellation())
