# Audio credits

**Music by Suno:** the landing page and the first seven seconds or so of round one use the first 7.5 seconds of
[Pull, Lock, Launch (Gopher Slingshot Pilot), take 2](https://suno.com/song/ff0f68fa-e343-42d5-ae30-86c57c362e90).
On the landing page it is a one-shot opener before the original music, not a loop or a layer. The lobby plays its original soundtrack only.

This is an existing third-party asset from a free-plan download, subject to
[Suno's terms](https://suno.com/terms) and its
[guidance for personal, non-monetizing projects](https://help.suno.com/en/articles/9601601).
It is not offered under the game's code license or for reuse. Attribution does
not grant commercial or redistribution rights.

Before broadening distribution or monetizing the game, remove or replace the
cue unless the applicable rights have been confirmed. The recording is
`apps/web/public/audio/v1/music_loading_suno.mp3`; its navigation soundtrack
selection is in `apps/web/src/audio/soundtrack.ts`, and Round 1 calls `playRoundIntro` from `apps/web/src/RoomRound.tsx`.
