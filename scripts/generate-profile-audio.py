"""Render the game's original Burrow Album music and UI cues (NumPy + FFmpeg)."""

from pathlib import Path
from subprocess import run

import numpy as np

RATE = 22050
BEAT = 60 / 104
OUT = Path(__file__).resolve().parents[1] / "apps/web/public/audio/v1"


def pluck(note: int, duration: float, decay: float, tone: str) -> np.ndarray:
    """Generate a quiet, dry plucked instrument from partials."""
    t = np.arange(round(duration * RATE)) / RATE
    phase = 2 * np.pi * 440 * 2 ** ((note - 69) / 12) * t
    envelope = (1 - np.exp(-t / 0.006)) * np.exp(-t / decay)
    voice = np.sin(phase)
    if tone == "wood":
        voice += 0.30 * np.sin(phase * 2.004) * np.exp(-t / 0.10)
        voice += 0.18 * np.sin(phase * 3.02) * np.exp(-t / 0.057)
    elif tone == "bell":
        voice += 0.26 * np.sin(phase * 2.73) * np.exp(-t / 0.11)
        voice += 0.11 * np.sin(phase * 4.11) * np.exp(-t / 0.034)
    else:
        voice += 0.36 * np.sin(phase * 2.01) * np.exp(-t / 0.19)
        voice += 0.10 * np.sin(phase * 3.995) * np.exp(-t / 0.075)
    # Preserve a clean tail per note, including very short UI ticks.
    tail = min(round(0.025 * RATE), len(t))
    envelope[-tail:] *= np.linspace(1, 0, tail)
    return voice * envelope


def add(mix: np.ndarray, at: float, sample: np.ndarray, gain: float) -> None:
    """Mix an event into a one-channel buffer, truncating only at its boundary."""
    start = round(at * RATE)
    end = min(start + len(sample), len(mix))
    mix[start:end] += sample[: end - start] * gain


def theme() -> np.ndarray:
    """An eight-bar melodic loop with bass, soft arpeggios and a few bell answers."""
    chords = [
        (43, [55, 59, 62, 64], [(0.75, 74), (1.75, 71), (3.25, 69)]),
        (47, [54, 57, 59, 62], [(0.25, 66), (2.25, 69)]),
        (40, [55, 59, 62, 67], [(0.75, 71), (2.25, 76), (3.25, 74)]),
        (48, [55, 59, 60, 64], [(0.25, 72), (2.75, 67)]),
        (45, [55, 57, 60, 64], [(0.75, 69), (1.75, 72), (3.00, 76)]),
        (50, [54, 57, 60, 62], [(0.25, 74), (2.75, 69)]),
        (43, [55, 59, 62, 64], [(0.75, 71), (1.75, 67), (2.75, 64)]),
        (50, [55, 57, 60, 64], [(0.50, 62), (2.50, 67)]),
    ]
    mix = np.zeros(round(32 * BEAT * RATE))
    for bar, (bass, harmony, melody) in enumerate(chords):
        origin = bar * 4
        for step, pitch, gain in [(0, bass, 0.20), (2.15, bass + 12, 0.09)]:
            add(mix, (origin + step) * BEAT, pluck(pitch, 0.98, 0.24, "bass"), gain)
        for step, idx in [(0.57, 1), (1.00, 2), (1.58, 0), (2.58, 2), (3.00, 3), (3.58, 1)]:
            pitch = harmony[idx]
            add(mix, (origin + step) * BEAT, pluck(pitch, 0.54, 0.18, "wood"), 0.08)
        for step, pitch in melody:
            sound = pluck(pitch, 0.78, 0.22, "bell")
            add(mix, (origin + step) * BEAT, sound, 0.090)
            add(mix, (origin + step) * BEAT + 0.097, sound, 0.014)
    mix[-round(0.09 * RATE) :] *= np.linspace(1, 0, round(0.09 * RATE))
    return mix


def cue(events: list[tuple[float, int, str, float]], duration: float) -> np.ndarray:
    """A fast melodic confirmation gesture; no spoken lines or sharp transients."""
    mix = np.zeros(round(duration * RATE))
    for at, pitch, tone, gain in events:
        add(mix, at, pluck(pitch, duration - at, 0.047, tone), gain)
    return mix


def save(name: str, sound: np.ndarray) -> None:
    """Encode a small MP3 through the same cue-bank format as the shipped music."""
    pcm = np.round(np.clip(sound, -0.98, 0.98) * 32767).astype("<i2")
    run(
        ["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(RATE), "-ac", "1",
         "-i", "-", "-codec:a", "libmp3lame", "-q:a", "7", str(OUT / f"{name}.mp3")],
        input=pcm.tobytes(),
        check=True,
    )


def main() -> None:
    """Rebuild the owned assets without external samples or downloads."""
    OUT.mkdir(parents=True, exist_ok=True)
    music = theme()
    save("music_profile", music * (0.69 / np.max(np.abs(music))))
    save("profile_open", cue([(0.0, 67, "wood", 0.55), (0.058, 74, "bell", 0.50)], 0.23))
    save("profile_tab", cue([(0.0, 69, "wood", 0.56)], 0.125))
    save("profile_equip", cue([(0.0, 67, "wood", 0.50), (0.065, 71, "wood", 0.43),
                              (0.13, 76, "bell", 0.53)], 0.30))
    save("profile_catch", cue([(0.0, 57, "wood", 0.57), (0.016, 84, "bell", 0.20)], 0.145))


if __name__ == "__main__":
    main()
