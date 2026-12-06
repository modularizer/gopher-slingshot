# Gopher Slingshot sound cue bank

A review bank for 82 meaningful audio events, including 6 optional loop beds. See
`moment_cue_map.json` for the scene, concrete hook, sound layers, and timing of
each cue. The ZIP export includes a readable cue sheet and a 24 kHz mono WAV per
event. None of this wires audio into the game yet.

## Key calls

- Spotlight arrival: little proud chirrup; departure: a deflated huff.
- Podium: climb effort, shove grunt, displaced yelp, floor thud, and a separate
  first-place cheer. Keep them tied to the same animation beats so it sounds like
  two characters interacting, not sequential menu feedback.
- Launch gets one recorded whoop on release. The apex gets a metal bell with the
  air briefly quiet, no spoken syllable. See `cue_recordings.json` for the two CC0
  recordings and credits.
- Keep Walo and Walowalo as the written wobble cues; the bank auditions wordless
  responses, not new spoken readings. Avoid alert sounds on every jiggle,
  countdown tick, UI render, or resumed background frame.
- The voice-like short reactions are original airflow and resonance sound design,
  not TTS or samples of a particular performer. The real whoop and bell use the
  credited recordings. Material hits, movement, chimes, music and loop beds are
  original procedural Foley.

## Rebuild

Use Python with NumPy, SciPy, Pillow and FFmpeg. No neural speech weights are
needed to build the sound bank.

1. Run `python3 prototypes/gopher-audio/synth.py` and
   `python3 prototypes/gopher-audio/make_reactions.py` for the Foley stems.
2. Save the two public recording URLs in `cue_recordings.json` to a recordings
   directory under the filenames declared there.
3. Render the bank and highlight reel:

```sh
python3 prototypes/gopher-audio/render_moment_bank.py \
  --recordings /path/to/recordings \
  --reactions prototypes/gopher-audio \
  --foley prototypes/gopher-audio \
  --portraits apps/web/public/characters \
  --out /tmp/gopher-cue-bank
```

The older synthesized speech auditions are still reproducible source files on
this branch, not the recommended takeoff or apex cues.
