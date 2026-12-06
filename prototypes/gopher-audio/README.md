# Gopher audio: review sketches

These are audio studies, not gameplay footage. This folder does not register any in-game audio. Keep this branch separate until the sound and voice direction is approved.

## Direction

- **A learnable mystery.** Reuse the same short utterances across different scenes. Each costume has a different register and rhythm, but the subtitle spelling stays stable. Punctuation can follow delivery. No translations, glossary, or invented-English subtitles. Use the reaction and what happens next to teach the player.
- **Keep the body in the performance.** Exertion breaths, tooth clicks, squeaks, falls, splutters and little sighs aren't vocabulary. Use them sparingly and leave space between the gestures. The launch snap should win the mix.
- **Separate the three audio layers.** Foley for sling, shove, dirt, water and rescue gear. Voices nearer the player. A warm lobby motif with short reprises for reveals, scored launches and rescue. Quiet aim by default; no music or chatter fighting the camera and slingshot.
- **One voice at a time.** On a crowded podium the lead character gets a short line, and everyone else reacts nonverbally. A near miss should sound different from a win without needing a translation.
- **Playback controls.** Separate Music, Effects, Voice and Subtitles toggles; honor mute and avoid starting audio before interaction. Captions are only the gopher utterances, colored by speaker. If wanted, optional accessibility cues for important non-speech sounds belong in their own layer and never translate the dialogue.

## Review cuts

1. **Lobby greeting**: two registers, a repeated utterance, a shoulder check, and the lobby tune.
2. **Sling stretch and takeoff**: quiet aim, effort grunts, elastic snap and rebound, rushing air and a dirt tumble.
3. **Splash and rescue**: impact, bubbles and rotor/rope textures under a call and response.

The study uses the project's existing character portraits. No recordings, external sound libraries, or real-language voice synthesis are used.

## Render locally

With NumPy, SciPy, Pillow, FFmpeg and DejaVu Sans on Linux, from the repository root:

```sh
python3 prototypes/gopher-audio/synth.py
python3 prototypes/gopher-audio/preview.py \
  --public apps/web/public \
  --stems prototypes/gopher-audio \
  --out /tmp/gopher-audio-review
```

The scripts write local WAVs and review MP4s only. The generated media is not part of the app bundle.

## Expanded vocabulary and voice lineup

The vocabulary has 16 gameplay phrase families: four in each of the lobby, aiming,
landing and podium scenes. Each family has four phonetic forms, giving every form
three distinct alternatives. A later game integration should pick by intent and
avoid repeating the same alternative twice in a row. Choose variants consistently
with the scene, but never show the internal intent labels as translations.

All 20 costumes can use all four forms. Each costume has its own voice recipe:
pitch, vowel resonance, breath or grain, pace, and sentence contour. The last
review clip compares all 20 on an identical line without music.

```sh
git lfs pull --include='apps/web/public/characters/*.png'
python3 prototypes/gopher-audio/vocabulary.py \
  --public apps/web/public \
  --out /tmp/gopher-vocabulary-review
```
