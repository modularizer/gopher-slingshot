# Street View Lab

An opt-in standalone panorama test, not a production gameplay dependency. Open
**Game settings → Open Street View Lab**, or open `/street-view-lab/` under the
game's hosting base. For local use, from the repository root run
`python3 -m http.server 8000 --directory apps/web/public`, then open
`http://localhost:8000/street-view-lab/`. HTTPS or localhost is required for
browser cryptography. Use a dedicated, restricted, tightly quota-limited test
key. Only select **Load panorama** when you intend to make a request.

- **Own key:** Enter a key for this tab. No cookies, local storage, storage
  database, analytics, or room/peer packets carry the key. Switching modes,
  clearing the session, or leaving the page drops application references.
  Google still receives the key and the selected coordinates; an unlocked viewer
  can see its key in the browser's network tools. The app cannot hide it there.
- **Passphrase unlock:** Use your own key, then open **Make an encrypted invite
  for trusted players**. Use a high-entropy randomly generated passphrase from
  your password manager, create the invite, and send its link and the passphrase
  separately to trusted room members. The link carries only the authenticated
  encrypted package, not the passphrase. A link's fragment is removed from the
  address bar on open. Tester access isn't controlled by RTChat room membership.
  Anyone who unlocks the invite can copy the actual Google key. To revoke it,
  rotate that key in Google Cloud, not just the passphrase. Avoid keeping the
  passphrase in a shared clipboard or forwarding it in a public room.
- **Server proxy:** Enter a same-origin base path like `/api/street-view` or a
  configured HTTPS URL. For managed hosting, set only the public URL in
  `apps/web/public/street-view-lab/deployment.mjs`. Set credentials yourself in
  the proxy's **runtime** secret store. Never put them in a browser build, the
  configuration module, or the proxy's responses.

## Proxy contract

No proxy is deployed or enabled by this change. A proxy can use a managed
function without changing the static game's RTChat networking:

1. `POST {base}/panorama`, content type JSON, body
   `{"latitude":44.0589,"longitude":-121.3208,"radius":50}`.
   Return `404`, `204`, or JSON `null` if no acceptable result; otherwise:

   ```json
   {
     "id": "opaque-short-lived-id",
     "latitude": 44.0589,
     "longitude": -121.3208,
     "imageWidth": 13312,
     "imageHeight": 6656,
     "tileWidth": 512,
     "tileHeight": 512,
     "copyright": "Copyright text from upstream panorama metadata",
     "reportUrl": "https://cbks0.googleapis.com/cbk?output=report&panoid=example"
   }
   ```

   Dimensions describe the full-resolution source, not the preview. Coordinates
   must be the actual camera point; the client rejects offsets greater than 50 m.
   The ID must not expose the upstream API key or session token. Use a short-lived
   signed/opaque handle bound to the authenticated requester and one panorama.

2. `GET {base}/tile?id=…&z=…&x=…&y=…` returns image bytes, never a redirect or
   credential-bearing URL. The viewer currently chooses zoom 0–2 and at most
   eight tiles. Enforce those limits on the server too; dedupe requests against
   the handle's budget and cap usage per user **and** globally. Do not accept
   arbitrary upstream URLs. Return 401/403 for unauthorized requests and 429
   when capped. Do not pass upstream error bodies or log secrets.

The client sends same-origin cookies only; for auth, serve it with a same-origin
reverse route or configure a dedicated proxy auth flow before public use. If
testing a different origin, configure exact-origin CORS, not a wildcard grant.
Honor Google's caching and attribution rules; proxying is not a licensing
exemption. Do not persist Google image bytes or add offline caching. The lab and
Google requests are outside the game's service-worker asset cache. This proof of
concept avoids a mixed map screen; confirm terms and child-directed-use concerns
before any gameplay integration. No Google requests happen during normal play.

Sources: [Street View Tiles API](https://developers.google.com/maps/documentation/tile/streetview),
[Map Tiles API policies and official Google Maps attribution asset](https://developers.google.com/maps/documentation/tile/policies),
and [Google proxy guidance](https://developers.google.com/maps/api-security-best-practices#proxy-server).
