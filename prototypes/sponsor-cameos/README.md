# Gopher cameos

These are fictional, unsponsored props and play fights in the game.
There are no product end cards. Product markings exist only on the modeled
props. Cameos never change the shot, score, player order or rules.

- **Lobby:** The real turntable rotates through Rain Hat, Moon Loam, and playful
  pillow, food, and snowball scenes only after it has been idle for a while.
  An input gesture interrupts the gag so the stage stays usable; lobby gags
  do not play in hidden tabs or with reduced motion.
- **Rounds:** Round one is clean in a standard five-round match. Exactly two
  nonadjacent rounds are scheduled using the shared match seed. A local shot
  gets the cameo that fits: Burrow Bar or Acorn Fizz at the apex, a sandwich
  or Rind Ride for ocean rescue, or Dirt Mints on a land dig. An unfired shot
  gets no cameo. Skip remains available, and Watch replay plays the clean
  version. Cameos are brief extensions of existing scenes, never separate ads.
- **Podium:** The ordinary takeover stays. At most one round per match can use a
  pillow-bonk variation, and only when someone is actually displaced. Reduced
  motion is unchanged.

Start the game dev server and enter a lobby or play a five-round game to see
the timing. For direct previews open `/street-view-lab/sponsor-cameos.html`.
The review page is only part of a static build when `CAMEO_REVIEW=1`.
Each product scene is independently seekable. Add `?capture=1&clip=apex` (other
options: `fizz`, `sneakers`, `rain`, `rescue`, `rind`, `mint`) to render
without controls. `window.commercial.seek(seconds)` sets its time explicitly.

## Render a review video

Start Vite on port 4178 with `CAMEO_CAPTURE=1` to prevent reloads during capture.
With FFmpeg, Chromium, and an absolute path to a `puppeteer-core` module:

```sh
CHROME_BIN=/path/to/chromium \
PUPPETEER_MODULE=/path/to/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js \
node prototypes/sponsor-cameos/capture.mjs apex /tmp/sponsor-review
python3 prototypes/sponsor-cameos/cut.py apex --directory /tmp/sponsor-review
```

Pass extra numeric arguments to the capture command for stills instead of
video. The optional Python mixer uses NumPy, SciPy, FFmpeg and the
game's existing cue bank. It preserves the scene length and adds no slate.
