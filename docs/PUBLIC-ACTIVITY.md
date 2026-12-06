# Public activity and telemetry

The online count opens a browser-side view of rough presence on the game's MQTT
broker. It shows browsing, lobby, and in-game totals plus any announced public
waiting rooms with named courses. Private room codes, custom location courses, and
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
one predefined event name: a screen entry/exit, room join, shot, round or game
completion, or broad error category. No identifiers, country, room links, names,
free text, location, raw errors, or timestamps are attached. Solo/offline rooms
do not publish gameplay reports. The application does not control the broker's
connection metadata or logging.

Anyone can open the Telemetry page to count live, non-retained packets. Only
validated totals are stored locally in that monitoring browser. An offline or closed
collector misses reports, and exited pages can't reliably send a final event.
Totals can help spot where to investigate but cannot count unique players, prove
that a person quit, or offer complete history. Public packets are unverified.

To keep collecting without an open browser window, run the optional
[Docker collector](../scripts/telemetry-collector/README.md). It uses the same
receiver and saves aggregate totals and hourly counts to a local SQLite volume.
