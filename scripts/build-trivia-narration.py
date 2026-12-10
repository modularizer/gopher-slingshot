"""Render the Trivia bank locally using Kokoro; phones only download one small MP3."""
import argparse
from concurrent.futures import ProcessPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess

import numpy as np
import onnxruntime as ort
from kokoro_onnx import Kokoro

ENGINE = None
VOICE = "am_fenrir"
SPEED = 1.06
FILTER = (
    "rubberband=pitch=1.34:formant=shifted,"
    "equalizer=f=1550:t=q:w=1:g=3.0,volume=2dB,alimiter=limit=0.89"
)


def decoded_duration(clip):
    pcm = subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-i", str(clip), "-f", "s16le", "-ar",
         "24000", "-ac", "1", "pipe:1"],
        stdout=subprocess.PIPE, check=False,
    )
    return round(len(pcm.stdout) / 48) if pcm.returncode == 0 and pcm.stdout else None


def spoken_question(question):
    # The approved audition used a natural breath before this two-part list.
    return question.replace("’", "'").replace(
        "at the bottom and Kaibab Limestone", "at the bottom, and Kaibab Limestone"
    )


def setup(model, voices, threads):
    global ENGINE
    ort.disable_telemetry_events()
    options = ort.SessionOptions()
    options.intra_op_num_threads = threads
    options.inter_op_num_threads = 1
    session = ort.InferenceSession(model, sess_options=options, providers=["CPUExecutionProvider"])
    ENGINE = Kokoro.from_session(session, voices)


def render(entry):
    question, clip = entry
    clip = Path(clip)
    if clip.exists():
        duration = decoded_duration(clip)
        if duration:
            return question, {"file": clip.name, "durationMs": duration}
    if ENGINE is None:
        raise RuntimeError("The voice model was not initialized")
    samples, rate = ENGINE.create(spoken_question(question), voice=VOICE, speed=SPEED, lang="en-us")
    if not len(samples):
        raise ValueError(f"Empty narration for {question!r}")
    pending = clip.with_suffix(".part.mp3")
    subprocess.run(
        ["ffmpeg", "-nostdin", "-v", "error", "-y", "-f", "f32le", "-ar", str(rate),
         "-ac", "1", "-i", "pipe:0", "-af", FILTER, "-c:a", "libmp3lame", "-b:a", "64k", str(pending)],
        input=np.asarray(samples, dtype="<f4").tobytes(), check=True,
    )
    pending.replace(clip)
    duration = decoded_duration(clip)
    if not duration:
        raise ValueError(f"Could not decode packaged narration for {question!r}")
    return question, {"file": clip.name, "durationMs": duration}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--questions", required=True, type=Path)
    parser.add_argument("--model", required=True)
    parser.add_argument("--voices", required=True)
    parser.add_argument("--output-dir", type=Path)
    parser.add_argument("--manifest", type=Path)
    parser.add_argument("--jobs", type=int, default=min(2, os.cpu_count() or 1))
    args = parser.parse_args()
    if args.jobs < 1:
        parser.error("--jobs must be positive")
    root = Path(__file__).resolve().parent.parent
    questions = json.loads(args.questions.read_text())
    output = args.output_dir or root / "apps/web/public/audio/trivia"
    output.mkdir(parents=True, exist_ok=True)
    manifest = args.manifest or root / "apps/web/src/triviaNarration.json"
    previous = json.loads(manifest.read_text()) if manifest.exists() else {}
    catalog, work = {}, []
    for question in questions:
        key = hashlib.sha256(
            f"kokoro-v1.0:jerry-v1:{VOICE}:{SPEED}:{FILTER}:mp3-64\0{spoken_question(question)}".encode()
        ).hexdigest()[:20]
        clip = output / (key + ".mp3")
        if previous.get(question, {}).get("file") == clip.name and clip.is_file():
            catalog[question] = previous[question]
        else:
            work.append((question, clip))
    threads = max(1, min(4, (os.cpu_count() or 1) // args.jobs))
    if work:
        with ProcessPoolExecutor(
            max_workers=args.jobs, initializer=setup, initargs=(args.model, args.voices, threads)
        ) as pool:
            for question, record in pool.map(render, work):
                catalog[question] = record
                print(f"{len(catalog)}/{len(questions)}: {record['durationMs']} ms", flush=True)
    pending = manifest.with_suffix(".tmp.json")
    pending.write_text(json.dumps(catalog, ensure_ascii=False, indent=2, sort_keys=True) + "\n")
    pending.replace(manifest)
    keep = {record["file"] for record in catalog.values()}
    for record in previous.values():
        name = record.get("file")
        if isinstance(name, str) and re.fullmatch(r"[a-f0-9]{20}\.mp3", name) and name not in keep:
            (output / name).unlink(missing_ok=True)
    print(f"{len(catalog)} clips, {sum((output / x['file']).stat().st_size for x in catalog.values())} bytes")


if __name__ == "__main__":
    main()
