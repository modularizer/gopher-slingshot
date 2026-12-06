# Public activity and telemetry

The online count opens a browser-side view of rough presence on the game's MQTT
broker. It shows browsing, lobby, and in-game totals plus any announced public
waiting rooms whose room code contains `PUBLIC` and whose course is a named preset.
Adding `PUBLIC` to a custom room code makes that waiting room discoverable, not
automatically starting. Random private room codes, custom location courses, and
rosters aren't published to the directory. Estimates lag, expire after about two
minutes without updates, and aren't identity or occupancy guarantees. Active match
counts use a separate short-lived heartbeat from the host: solo means one player,
group means more than one. They show online matches only. The heartbeat contains
no room code or player identity, and isn't linked to country sharing.

Country sharing is off until the user chooses a country and clicks Share country.
It uses the user's selection, not location, time zone, or IP geolocation. Presence
uses temporary, daily deduplication tokens; country contributions use a separate
token and are not sent with a room or gameplay event. The panel hides country
groups below five contributors. Globe markers use public Natural Earth label
points for the entire country, never player coordinates. The broker topic itself is public, so the chosen
country can be seen in a contribution by listeners even below that display threshold.

Anonymous gameplay counts are a separate stream, on by default. Players can turn
them off in Online activity, and the browser remembers that choice. A packet is exactly
one predefined event name. It can describe a screen entry or exit; a lobby join,
round milestone, match completion or Play Again; a character used in a match;
use of the tutorial, updates, diagnostics or compass calibration; or a broad
error category. No identifiers, country, room links, player names, free text,
location, raw errors, or timestamps are attached. An online one-player room
counts; the explicit local-only solo mode never connects to the broker. Recovery
page counts are sent only if the same tab returns to a connected game or guide
with reporting enabled. No diagnostic contents are sent by these counters.
The application does not control the broker's connection metadata or logging.

Anyone can open the Telemetry page to count live, non-retained packets. Only
validated totals are stored locally in that monitoring browser. An offline or closed
collector misses reports, and exited pages can't reliably send a final event.
Round progress shows reached, fired, scored, and best-effort exits for each round.
It is not a conversion rate: room lengths vary, rejoining can count again, and
network or browser shutdown can prevent reports. Character ranking counts each
costume actually used per match in that tab, including the default; previews
don't count. Public packets are unverified and can't prove anyone quit.

To keep collecting without an open browser window, run the optional
[Docker collector](../scripts/telemetry-collector/README.md). It uses the same
receiver and saves aggregate totals and hourly counts to a local SQLite volume.
`pnpm telemetry` also opens the collector’s loopback-only dashboard, which shows
saved history rather than just reporting what the browser sees live.
