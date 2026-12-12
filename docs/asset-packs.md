# Gopher creator packs · format v1

A pack is a folder. Its root is a UTF-8 **`gopher-pack.json`** manifest. Keep the source Blender files in your own repo if useful, but distribute self-contained binary glTF (**GLB 2.0**) models and the exact media your manifest declares. There is no JavaScript, npm install, or plugin code inside a pack.

For a runnable starter and a copy/paste agent brief, start with the [agent quickstart](pack-starter/README.md).

## Try it

1. Open `creator-packs.html` from the Gopher app root and select **Try starter pack**.
2. Copy `apps/web/public/asset-packs/starter/` into a new folder. Change its pack ID and license to your own; then replace the assets and update their sizes and hashes.
3. Run `node --experimental-strip-types scripts/validate-asset-pack.mjs path/to/your-pack` with Node 22.12+.
4. In the Creator Packs page, choose **Open pack folder**. Pick each entry and drag to inspect it. **Play effect** shows a gag for its configured duration, using the production wardrobe renderer and Classic rig. Nothing you import is uploaded or added to a live game.

The starter includes a pirate overlay, a character using the same overlay, and a 3D acorn used as gear, a gag, and a Gag‑o‑Gram. They demonstrate distinct manifest entries sharing the same model without duplicating the file.

## Fields and authoring rules

| Field             | What it does                                                                                                                                                                                                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `formatVersion`   | The manifest contract. Use the integer `1`.                                                                                                                                                                                                                         |
| `id`, `version`   | Stable lowercase folder-independent ID and `MAJOR.MINOR.PATCH`. Change the version when any released bytes change. Entry IDs are unique within a pack.                                                                                                              |
| `name`, `license` | Display name and your license identifier. Publish the complete license with your release. Validation does not verify ownership or license claims.                                                                                                                   |
| `files`           | Every asset's exact relative `path`, `kind` (`model`, `image`, or `audio`), size in `bytes`, and lowercase `sha256`. Use lowercase names, letters/numbers, dashes/underscores, and forward slashes. No network URLs, parent traversal, queries or executable files. |
| `entries`         | The entries the user sees. Each has `id`, `name`, `kind`, and `model`. Optional `icon` and `sound` refer to declared files.                                                                                                                                         |

- **`costume` / `character`:** `rig: "classic-v1"`. Export a skinned overlay in the same rest pose, scale, transforms and bone names as the starter. Gopher supplies the body and animations. V1 characters are variants of that body, not arbitrary skeletons; the real-rig preview catches mismatched bone sets. Start from the included pirate overlay or the Classic rig in the repo.
- **`gear`:** `transform: { "mount": "head", "position": [0, 0, 0], "rotation": [0, 0, 0], "scale": 1 }`. Positions are local to the mount, rotations are XYZ radians, and scale is uniform. Mounts: `head`, `chest`, `left-paw`, `right-paw`, and `ground` (character root).
- **`gag` / `gag-o-gram`:** the same transform plus `phase` (`lobby`, `aim`, `flight`, `dig`, `landing`, or `standings`) and `durationMs` (100–15,000). V1 previews a timed prop and can play its sound. The phase is metadata for future game scheduling, not a hook into the app. It does not yet send Gag‑o‑Grams to other players or run authored animation clips inside props.
- **Media:** models are `.glb`; embed PNG textures (max 2048 per side). Thumbnails are `.png` or `.webp`; sound is `.mp3` or `.ogg`. Export with glTF defaults; supported optional extensions are meshopt, mesh quantization and unlit materials. The validator rejects remote/data URIs, out-of-bounds buffers and oversized scenes.
- **Budget:** up to 24 entries and 48 files; 24 MiB total, 8 MiB per GLB, 512 KiB per thumbnail, 1 MiB per audio file, and 32 KiB for the manifest. Hashes detect byte changes, not authenticity. This local preview is not a sandbox for untrusted public uploads.

You can host packs in independent GitHub repositories today as release files. Use the exact folder layout above; someone can download and open the pack locally. A community catalog, running imported art in live gameplay, score changes, and automatic live rotations are outside the pack format. See below for verified downloads and the operator-signed catalog.

## Bundles of packs

Any manifest may add a `packs` list. Include each child folder intact under `packs/<folder>/`. It can have its own assets and children, be opened on its own, or appear alongside siblings in the Creator Packs picker. The outer manifest can also have entries and files, or just act as an index.

For each included folder, declare its manifest path and SHA-256. For example, the root of the [starter bundle](../apps/web/public/asset-packs/starter-bundle/gopher-pack.json) pins Pirate Wardrobe and Acorn Mischief. Calculate each hash after its child manifest is final (e.g. `sha256sum packs/pirates/gopher-pack.json`); when updating a grandchild, update the hashes from the bottom up.

- **Folder-local names:** each entry sees only the files declared relative to its own manifest. Identical entry IDs or model filenames in different packs are fine. Pack IDs must be unique across the whole bundle to avoid ambiguous selections.
- **No remote dependencies:** includes must be `packs/<folder>/gopher-pack.json` under the current folder, not URLs, absolute paths, or parent links. The CLI also rejects symlinks inside a pack. An altered or missing child fails validation before the importer reads any models.
- **Limits:** 24 direct includes per manifest, six nesting levels below the root, and 48 total manifests. Whole-bundle limits are 512 entries, 1,024 declared asset files and 96 MiB of assets; existing per-pack budgets still apply.
- **Compatibility:** packs without `packs` open as before. Bundle membership does not inject custom content into live gameplay.

## Storage, consent, and room offers

**Save on this device** stores a pack in that browser. Nothing is advertised or sent automatically. In a supported WebRTC lobby, open **My Gopher → Packs → Share with room** to select a player and a saved pack or a verified Gopher download link. The recipient sees the sender, the purpose, and the download host when applicable. Declining starts no transfer. After acceptance, hosted packs are fetched from the host; local files only travel over the existing room WebRTC connection, never through the signaling broker. Accepted files remain data; no downloaded scripts can run. Users can explicitly offer an accepted pack again. **Disable** keeps a saved pack on this device but makes it unavailable for use or offers. **Enable** restores it. **Delete** removes only this device’s copy after confirmation.

The host of a private room can choose **Required course**, select a saved city/trivia course or gameplay preset, and explicitly offer it. The game cannot start until every non-observer has accepted the exact pack and the host applies it. Declining an optional pack does not affect play. A decline on a required course leaves Start blocked; the host can remove the requirement or resend it. New players also need to accept. In standings, pick a custom **Gag-o-Gram** and a recipient. Only the chosen gag and its own assets are offered; no advance sharing is needed. The recipient is asked on their next aiming screen, and only if that exact gag is not already saved. Declining transfers nothing. If accepted, a validated gag plays in an isolated viewer without changing the shot or holding the round. Already enabled copies play without a prompt; disabled copies do not play. Built-in gags are already installed.

| Surface                          | Behavior                                                        | How to turn it off                                                           |
| -------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Local pack editor                | Local assets only, plus same-origin bundled examples on request | Use a local folder instead of a starter example.                             |
| Room offers                      | Targeted metadata only, then verified bytes after acceptance    | **Allow pack offers in rooms** or deploy with `VITE_ROOM_PACK_SYNC=0`.       |
| URL imports                      | Confirm before downloading, even for signed catalog links       | Deploy with `VITE_PACK_URL_IMPORT=0`.                                        |
| Core multiplayer and map imagery | Separate services, not controlled by a pack                     | Offline solo avoids multiplayer signaling. Map imagery has its own settings. |

Peer file transfers run only when the room is quiet enough, are capped at 8 MiB per pack and 24 MiB per receiver per room, and may pause during gameplay. Only normal RTChat rooms support pack offers; the experimental score mesh does not. The sender never sees the recipient’s other pack library or private data.

## Import by URL

In **My Gopher → Packs → Add pack → Add from link**, enter a direct public HTTPS URL. The publisher’s SHA-256 is optional. The site must allow a browser CORS GET. Redirects are rejected, including CDN redirects; use the final static asset URL. Gopher uses no cookies, credentials, or referrer and never proxies arbitrary hosts. The host still sees the request and client IP. Downloads are capped at 8 MiB of actual body bytes and 15 seconds. The download shows transferred bytes or a percentage when total size is known, followed by verification. Failed downloads are not installed. A filename, MIME type, or `Content-Length` isn't trusted as proof of file type or size.

Use a standalone `.glb`, or export a stamped bundle as a single file (source files, scripts and unlisted content aren't included):

```bash
node --experimental-strip-types scripts/export-gopher-pack.mjs /path/to/pack my-release.gopherpack
```

That command prints the exact file digest and byte count. Host the output on an ordinary static site. To create a shareable link, append this fragment to your Gopher `creator-packs.html` address:

```js
const fragment = "#" + new URLSearchParams({ pack: downloadUrl, sha256: publisherHash });
```

Opening this link pre-fills the import form and shows the source. It does not contact an unknown host until the user presses **Download**. The fragment is stripped from the page address after reading it. A room peer cannot turn an inbound pack into a URL download.

### Verified downloads from a signed catalog

The built-in example uses `creator-packs.html#catalog=starter-acorn`. When the recipient confirms, this fetches the small catalog from Gopher's application origin. A trusted, compiled-in P‑256 public key verifies the bytes before the app reads the release. The release record pins its ID, version, kind, size, URL and SHA‑256. An installed custom catalog may reference direct HTTPS URLs only on hosts explicitly listed in `VITE_PACK_APPROVED_HOSTS` (comma-separated exact hostnames). Relative targets are restricted to Gopher's `asset-packs/releases/` directory.

An operator can create a catalog payload with `format: 1`, an `expires` Unix epoch time in milliseconds, and a `releases` array. Each release uses `{ "id": "...", "version": "1.0.0", "url": "...", "kind": "glb" | "pack", "bytes": 123, "sha256": "..." }`. Verify and preview every release before signing. Run:

```bash
node scripts/sign-gopher-catalog.mjs payload.json /safe/path/to/private-p256.pem new-catalog.json
```

Only the resulting signed envelope and the printed public JWK go in the build. Install the envelope as `apps/web/public/asset-packs/catalog.json` and build with the printed `VITE_PACK_CATALOG_PUBLIC_KEY`. Do not put the private key or access tokens in a pack, repo or browser build. The bundled key signs the single demo artifact; replace it with an operator-owned key for ongoing publishing. Expired/invalid catalogs fail closed. To disable all URL imports, build with `VITE_PACK_URL_IMPORT=0`. This doesn't change folder import, pack storage, or the separately controlled RTChat sync.

### What gets isolated

A downloaded or room-received asset is data only until the user opens the saved pack. Before saving/previewing, the app checks any supplied file hash, its supported container and referenced files, and GLB/texture/buffer/geometry limits. An archived pack has to contain only declared files. The preview renderer runs in an opaque-origin iframe: no Gopher storage, no outbound network (only internal blob reads for embedded textures), and no pack-provided script. It shows the model or costume fit in 3D; it doesn't play untrusted audio or run effects on the game timeline. Downloaded packs stay local unless explicitly offered. Sharing their original link avoids sending the file from the sender’s device.

A hash authenticates bytes only when its source is trusted; a signature authenticates the catalog publisher, not the model's behavior. The validator and sandbox reduce exposure but can't eliminate bugs in browsers, GPU drivers or decoders. Custom gags can appear in a sandboxed launch viewer, but cannot run code in the game.

## AI authoring prompt

**My Gopher → Packs → Copy AI prompt** copies a brief with a link to the authoring starter guide. Set `VITE_GOPHER_PACK_TEMPLATE_URL` to the public template repository’s HTTPS URL when it exists. Without it, the prompt links to the official [Gopher Pack template](https://github.com/modularizer/gopher-pack).

## Future public template and catalog refresh

Keep the public extension starter separate from the game repo. A fork would contain the schema, agent guide, source assets with their licenses, and an example site serving an index of immutable pack versions. Gopher could refresh catalog metadata from that GitHub Pages URL, show available versions and source fingerprints, and ask before installing or replacing anything. A room pins one verified pack version for all players; refreshing a catalog must never replace it mid-match. A fork controls its own catalog and key; it does not gain Gopher's trusted catalog status. Nothing in this workflow requires executing the fork's JavaScript. For now use the private starter and tested individual download links.

Open **My Gopher → Packs** to manage the local library. **Add pack** opens the file, folder, and URL options. You can also drop one `.gopherpack` or `.glb` onto the library. For a direct download link, the `sha256` parameter is optional; when present it must match. Gopher computes a checksum even without a publisher-provided one and keeps it with the downloaded source for later re-sharing. An unpinned URL is not proof of publisher identity or fixed content.
