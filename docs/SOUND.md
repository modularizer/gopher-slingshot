# Game audio

Gopher Slingshot starts silent until a tap, click, or key press. The lobby
alternates **Ding Ding a Poppa** and **Under the Turntable**, with a randomized
8–16 seconds of silence between songs. Entering the lobby starts its own
song without inheriting the home page’s gap. Songs fade in and out. Both music and effects can be turned
off separately in lobby Settings. The speaker icon at the top left of the home
and lobby stages mutes and restores that mix in one tap without changing
individual volume or subtitle preferences. Jerry responds when tapped on the home screen,
and the setup cartwheel has a one-shot cue after the browser allows playback.
Gopher subtitles have their own switch and
are never translated. These are local preferences, not room rules.

Pullback and locking have small sounds; the recorded whoop plays only on
actual release. The flight uses a wind bed controlled by the film, thinning at
altitude and ducking for the apex bell. The dig uses a different bed and an
underwater cue for ocean exits. Landings and pickups have terrain-specific
effects. Round jingles and podium reactions follow the animation rather than
playing continuously. Hidden tabs stop audio; missed cues do not queue up.
Each costume has its own pitch variation for character reactions.

The complete audition bank is in [the sound prototype](../prototypes/gopher-audio/SOUND_BANK.md).
Small compressed runtime assets are loaded separately from the game shell.
The review package includes additional alternatives, not all of which are
fired automatically during a game.

The launch whoop is by [melisandepope](https://freesound.org/people/melisandepope/sounds/557125/)
(CC0). The [recorded bell](<https://commons.wikimedia.org/wiki/File:Gong_or_bell_vibrant_(short).ogg>)
is from PDSounds, short edit by Ocaasi (CC0). Music, Foley, and other effects
in the shipped bank are original synthesized recordings.

Jerry’s tutorial handoff, “Okay, here goes!”, and the three game-objective beats
after the Jerry-and-Frank greeting are original voiceover rendered locally with the [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) v1.0 ONNX export
and its `am_puck` voice. The app ships only the rendered audio, not the model.

The homepage mascot and lobby/wardrobe cast use the same phone-wobble cue
scheduler. A small shake makes a quick bounce sound; a strong shake has a
longer sound. The cue begins with the scene’s wobble, not when the oscillation
first crosses a cutoff. It respects the local master mute, sound-effects
preference, and reduced motion; opening a hidden or paused scene won’t play
old cues. The wardrobe adds a soft stop click after a fast spin, not on
every small costume nudge.
