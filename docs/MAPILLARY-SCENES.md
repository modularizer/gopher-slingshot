# Location photos

In solo setup or a room lobby, open **Location photos**. A solo player or the
host can choose a featured launch location: Colosseum, Times Square, Shibuya
Crossing, or Hôtel de Ville. These are exact named game origins associated with
the bundled panorama's viewpoint. They are separate from the target list and
work without a Mapillary account or a Google key. Regular shots still work
with bundled dioramas when an appropriate real panorama is unavailable.

## Preparing upcoming rounds

After the lobby scene settles, the game warms upcoming launch scenes one at
a time. It warms bundled or saved photos before a fallback sky, and never
looks up a future landing or sends the launch origin to an imagery provider.
The one exception is the opt-in **Destination shows: A picture, no name** game setting: then, and only then, the round in play looks up a view of its own destination (a public catalog place, never a player's position) through the same panorama lookup, falling back to an aerial tile and then to the name.
If future origins are not known yet, only their numbered fallback scenes are
warmed. A round that uses the player's camera does not warm a background it
won't show.

Spinning the wardrobe pauses the queue. Warming stops during aim and resumes
for upcoming rounds after the shot, when there is bandwidth to spare. On 3G
only the first round warms; with Data Saver or a 2G connection it waits until
the scene is needed. The default backdrop is included in the offline install;
the other backdrops are cached as they are warmed or used.

## Location and camera setup in the lobby

The lobby offers a location request only for `/me/` and `/each/`. Preset and
custom-set games do not request location. A mobile device with motion-sensor
support can also opt into a rear camera in these two modes. The camera is
requested only once a valid orientation reading arrives, and never requests a
microphone. The video track stays disabled until a
round or calibration actually needs it. Refusing camera access leaves the
panorama and manual controls available.

A device fix warms a single nearby Esri calibration viewport at the initial
zoom using HTTP caching, not a persistent tile download. Where live Mapillary
lookup is enabled, the lobby also checks for a nearby spherical panorama;
bundled and saved images work without live access. The resulting launch
photo is reused in the tab if the camera is unavailable. No Google tiles are
requested by this warmup.

## Online lookup

Live lookup is on by default when the build has a `VITE_MAPILLARY_TOKEN`
(a Mapillary **client access token**, not the app secret; it is public by
design). The limit is per app, so all players share one quota. Players can
turn lookup off or on in Location photos. Without a bundled token, only
featured and saved photos are used. Players who want their own Google key use
the separate **Optional Google comparison** panel. **Use my location**
requests one device fix and looks for a photo; this photo search does not
alter the launch origin. Choosing a game origin separately can share that
point under the game's existing room rules.

The device-location picker uses Mapillary's 50 m radius endpoint. The replay
instead searches around the actual impact or dig exit, not the target. Its
search radius combines a 1% downrange allowance with the sideways offset of
a 1° bearing change. For example, a 10 km shot gives a roughly 201 m radius.
Mapillary searches nearby coverage tiles within a bounded request budget,
filters to full spherical captures, and verifies the decoded 2:1 image.

With optional Google access active, the replay compares panorama metadata.
It loads Google tiles only if their panorama is in range and is at least
15 m and 30% closer than the usable Mapillary photo, or if Mapillary has
no usable match. Google has its own provider search limit. Missing or slow
imagery never holds up the replay, and the scenery does not affect scoring.
If location permission is denied, the fix is too imprecise, coverage is absent,
the supplied token cannot access image renditions, or loading fails, play can
continue without a photo. New Mapillary app credentials may return metadata
without accessible image URLs; a read token must provide a thumbnail rendition
for a dynamic scene to be usable.

**Street View Lab → Mapillary** can preview the featured spots and saved
favorites without a token and search arbitrary coordinates with a token. The
player's GPS is only requested on **Use my location**. That lookup sends the
chosen coordinates to Mapillary, never the room transport.

## Favorites, attribution, and offline use

Save a licensed Mapillary preview from Location photos, the landing result, or
the lab. This explicitly copies the photo and its attribution to this device's
IndexedDB. The cache is limited to 12 images (oldest evicted) and 6 MiB per
image. Use **Remove** to delete a favorite. It does not sync across browsers,
and clearing site data deletes it. The game can use saved and bundled images
offline once its normal app assets are installed. Mapillary credentials,
Google imagery, and exact device fixes are not stored in this cache. Google
requests continue to use ordinary HTTP cache behavior subject to response
headers.

Camera movement near a photo is approximate: launch scenes project the lower
part of the panorama onto a plane and keep a contact shadow instead of adding
grass. It does not reconstruct obstacles. The game's real coordinates, flight
track, score, and digging cutaway are independent of the photo. Landing photos
are look-around references near the landing point, not proof of the precise
point of impact.

Attribution for the featured assets is also listed in
[ATTRIBUTION.md](../apps/web/public/mapillary-scenes/ATTRIBUTION.md). See
[Mapillary image licensing](https://help.mapillary.com/hc/en-us/articles/115001770409-CC-BY-SA-license-for-open-data)
and [Mapillary radius lookup](https://forum.mapillary.com/t/new-radius-api-to-find-the-best-images-near-a-lat-long/10424).

In a scored flight replay, the closest usable arrival panorama within the
shot's search tolerance is projected around the landing area, including its
ground. It fades in on the final approach and is already in place at impact;
if a photo isn't ready in time, the replay stays with its built-in landing
rather than switching after the crash. Photography is scenery only. Its
position, projected floor and pictured objects never affect the simulated
impact, and pictured buildings are not collision geometry. The attribution
includes the photo's distance from the scored landing.

If no usable nearby photo is ready when the final approach begins, the replay
uses one of the representative terrain panoramas, not a distant street.
For land, a real photo still takes priority within the shot's error bound
and at most 850 m from the landing. Ocean landings do not query street
imagery. They use an open-water panorama with a splash at the original
impact point. Terrain panoramas are labeled as representative, not as the
exact photographed place. The rough-water view comes from a real coastal
panorama framed seaward. An ocean-only helicopter rescue plays after
splashdown; it adds a short epilogue without changing the flight before
impact, the trajectory, or the score.
