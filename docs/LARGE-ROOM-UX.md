# Large-room UX

The prototype covers 10, 200, and 1,000 sample participants. Those numbers are UI
fixtures, not live room capacity. The current room protocol still admits at most
32 people. A larger launch requires the bounded score/voice transports to be
integrated and verified on real browsers/devices, including around simultaneous
shot submission. Small rooms keep their existing screen flow.

## What changes as the room grows

| Screen        | Default surface                                                                                                              | Details on demand                                                                                                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Lobby         | Your gopher, course, start button, and counts of players, ready players, and observers. Show your own row and a few others.  | Search by chosen name; filter by Ready, Setting up, or Watching. Render a bounded page of rows.                                           |
| Aiming        | Target, shared shot deadline, and submitted/eligible count. No blind-round scores or open roster covering the aiming screen. | Inspect the roster without changing the shared deadline.                                                                                  |
| Round results | Your shot and ideal path, your rank and score, miss distance and heading error, and fired vs. ideal settings.                | Find another player to replace the selected trail. Show aggregated landing density rather than hundreds of simultaneously rendered paths. |
| Final results | Keep the existing three-winner podium, with your own result pinned separately.                                               | Near me, searchable full standings, then a selected player's shot history. Preserve established tie rules.                                |

Tie names and outfits to stable player IDs. Before ten distinct active outfits
are in actual use, locked outfits are exclusive. Once ten are in use, the room
keeps sharing enabled even when people leave or switch costumes. Every multiplayer room asks for a chosen name or nickname before
admission, unless a name is already saved on the device. Solo games continue to
allow the gopher's name. This does not require a legal name or unique name. Report how many
others use the name while typing; allow the name unchanged. Names and costumes
do not distinguish scores, users, or roster slots internally.

## Voice at scale

- Keep the single row beside Home. Default is off and collapsed. Show active
  speakers only, current mic occupancy, a compact overflow control, and hang up.
  Listeners tap an individual speaker to mute them locally.
- Large rooms join muted. The room-authorized floor grants a configurable
  number of speakers (default three), independently of local listen mute and
  whether a participant has hardware microphone access.
- Hold to talk on pointer or Space. When full, show Waiting while the user
  continues holding. Releasing while waiting cancels the request; release,
  pointer cancellation, lost focus, hidden tab, leaving, and quiet-shot entry
  revoke the local mic immediately. Use FIFO for active requests and bounded,
  expiring grants. No client becomes live merely because the floor opens.
- Offer a separate accessible request/cancel option that only opens the mic
  after a second explicit action when a slot is ready. A phase change should
  clear that permission. In the prototype, remote speakers step down
  automatically so the wait-and-release behavior can be tried without a call.
- Never assume a grant means a working input device: keep microphone acquisition,
  authorization, and indicators separate. Fall back to listen-only when hardware
  or permission is unavailable. Keep the user's quiet-shots preference.
- Actual routing still needs test coverage for relay loss and floor-owner loss
  before production voice chat uses this UI.

## Implementation order

1. Decouple wardrobe selection from admission and add the name prompt.
2. Use paged/virtual rows and explicit selections in the existing lobby and
   standings. Keep the actual 3D podium limited to three entrants.
3. Skip all-player trajectory reconstruction by default; load selected histories
   lazily and build density from landing coordinates, not trajectories.
4. Wire the voice controls to actual floor grants and isolate score bursts.
   Verify mobile release/cancel, permission denial, no stuck mic, local mute,
   spectator participation, and multiple simultaneous requests.
5. Enable larger rooms only after end-to-end testing; do not increase admission
   limits based solely on the UI prototype.
