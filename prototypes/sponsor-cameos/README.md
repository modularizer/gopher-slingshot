# Unsolicited commercials

Three **fictional, unsponsored** product placements for review only. The regular
game never enters the commercial review route. The props are original Three.js
models, staged with the game's gopher and real scene components, not effects
painted onto a still. The branch preserves the timing and rescue behavior of
normal matches.

Start the game dev server, then open
`/street-view-lab/sponsor-cameos.html`. Each spot is independently seekable for
review or frame capture and renders only when selected. Add
`?capture=1&clip=apex` (or `sneakers`, `rescue`) to mount without chrome and expose
a deterministic `window.commercial.seek(seconds)` API.

## Render a review video

Start Vite on port 4178. With FFmpeg, Chromium, and an absolute path to a
`puppeteer-core` module available:

```sh
CHROME_BIN=/path/to/chromium \
PUPPETEER_MODULE=/path/to/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js \
node prototypes/sponsor-cameos/capture.mjs apex /tmp/sponsor-review
```

Passing extra numeric arguments writes stills at those times instead. Repeat
for `sneakers` and `rescue`. There are no new game dependencies.

The finished review cut uses the rendered scene, separate Foley, and a fictional
product end slate. Python requires Pillow, NumPy, SciPy and the Lato font:

```sh
python3 prototypes/sponsor-cameos/cut.py apex --directory /tmp/sponsor-review
```

## If a cameo graduates to the game

These are extended commercial cuts, not gameplay cutscenes. The current apex
hold is much shorter. Start that version with the wrapper already in Jerry's
paws and let the chocolate drift off as descent begins. Reuse the usual rescue
beats for the sandwich reveal. Keep cameos opt-in for a playtest, rare in normal
use, and irrelevant to scoring. Do not delay a multiplayer turn or replace the
usual replay with a compulsory ad.
