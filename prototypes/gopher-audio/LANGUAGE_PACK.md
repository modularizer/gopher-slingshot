# Nine-letter gopher language pack

`language_pack.json` is the review vocabulary: 15 gameplay situations, three distinct expressions per situation. Each expression has a stable ID, a subtitle, and a pronunciation. Delivery notes describe the acting, not the literal meaning; the game should never present internal IDs or acting notes to players.

- Pick one of the three expressions for the situation; avoid an immediate repeat if another is available.
- The actor follows the situation, even for one word. “Wom?!” is a startled reaction; the long groan is reserved for a near miss. Neither should be a neutral acknowledgment.
- Keep the approved **Wagolacogoma! Bawoo! Palowa!** performance intact. The renderer reuses the prior delivery. Its subtitle uses the intended spelling.
- All 20 costumes can use the same expression IDs; voice casting is a separate layer. The review reels use Jerry and Frank only. This pack does not integrate audio into gameplay and remains on the review branch.

Render the audition (NumPy, SciPy, Pillow, ONNX Runtime and FFmpeg with libx264 and Rubber Band required). Reuse the speech audition’s local model directory: `voice.onnx`, `config.json`, `am_fenrir.bin`, and `am_michael.bin`.

```sh
python3 prototypes/gopher-audio/audition_language_pack.py \
  --models /path/to/local/kokoro-assets \
  --portraits apps/web/public/characters \
  --out /tmp/gopher-language-reels
```

Optional: pass `--reference /path/to/expressive/voice.wav` to splice the original celebration PCM directly. The pack renderer checks all 45 IDs and subtitle spellings, verifies that all phonemes are supported, and exports 15 spoken lines per reel. Generated media and model weights are not included in the game bundle.
