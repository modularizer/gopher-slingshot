/** The street-view experiment is opt-in and never joins multiplayer transport. */
import {
  packetInfo,
  readPacket,
  makePacket,
  MIN_PASSPHRASE_LENGTH,
  normalizeRoomCode,
} from "./credentials.mjs";
import { buildPanorama } from "./provider.mjs";
import { mountLook } from "./look.mjs";
import {
  findMapillaryPhoto,
  nearestPhoto,
  photoBytes,
  readFeatured,
  readFavorites,
  removeFavorite,
  saveFavorite,
  separation,
} from "../mapillary-scenes/provider.mjs";
import { checksum, proxyBase } from "./deployment.mjs";

const $ = (id) => document.getElementById(id);
const modeInputs = [...document.querySelectorAll("input[name=mode]")];
const url = new URL(location.href);
let room = "";
try {
  room = normalizeRoomCode(url.searchParams.get("room") ?? "");
} catch {
  /* Invalid room labels do not become links. */
}
if (room) {
  $("back").href = new URL("../" + encodeURIComponent(room), url);
  $("back").textContent = "Back to room " + room;
}
const readFragment = new URLSearchParams(url.hash.slice(1)).get("invite") ?? checksum;
if (url.hash) {
  url.hash = "";
  history.replaceState(null, "", url);
}
$("share-secret").minLength = MIN_PASSPHRASE_LENGTH;
$("proxy-url").value = proxyBase;
let renderer;
try {
  renderer = mountLook($("look"));
} catch {
  $("view-status").textContent = "WebGL is not available. No tiles will be requested.";
}
let access = null,
  pending = null,
  revision = 0;
let viewedPhoto = null;
function note(message) {
  $("access-status").textContent = message;
}
function viewNote(message) {
  $("view-status").textContent = message;
}
function shareNote(message) {
  $("share-status").textContent = message;
}
function clearView() {
  pending?.abort();
  pending = null;
  renderer?.clear();
  $("google-credit").hidden = true;
  $("mapillary-credit").hidden = true;
  viewedPhoto = null;
  $("copyright").textContent = "";
  $("report").removeAttribute("href");
  $("load").disabled = !access || !renderer;
}
function hideInvite() {
  $("invite").hidden = true;
  $("invite-url").value = "";
  shareNote("");
}
function dropAccess() {
  revision++;
  access = null;
  $("lock").hidden = true;
  $("share").hidden = true;
  $("share").open = false;
  $("own-secret").value = "";
  $("mapillary-token").value = "";
  $("photo-picks").hidden = true;
  $("photo-gps").hidden = true;
  $("unlock-secret").value = "";
  $("share-secret").value = "";
  hideInvite();
  clearView();
  note("No imagery access set.");
}
function setMode(value) {
  dropAccess();
  for (const input of modeInputs) input.checked = input.value === value;
  for (const id of ["own", "unlock", "proxy", "mapillary"]) $(id).hidden = id !== value;
}
for (const input of modeInputs) input.addEventListener("change", () => setMode(input.value));
$("lock").addEventListener("click", dropAccess);
addEventListener("pagehide", dropAccess);

function useAccess(next, label) {
  dropAccess();
  access = next;
  $("lock").hidden = false;
  $("share").hidden = !next.apiKey;
  $("load").disabled = !renderer;
  note(label + " No requests sent yet.");
  if (renderer) viewNote("Choose a point, then select Load panorama.");
}
function describePhoto(photo, point) {
  const source = $("mapillary-source");
  source.textContent = photo.attribution;
  source.href = photo.sourceUrl;
  $("mapillary-license").href = photo.licenseUrl;
  $("mapillary-credit").hidden = false;
  $("favorite").hidden = !photo.sourceUrl.startsWith("https://www.mapillary.com/");
  viewedPhoto = photo;
  viewNote(
    photo.label + " · photographed " + Math.round(separation(photo, point)) + " m from the pin.",
  );
}
async function showPhoto(photo, point, controller) {
  const image = await createImageBitmap(await photoBytes(photo, controller.signal));
  try {
    if (pending !== controller || controller.signal.aborted) return;
    renderer.show(image);
    describePhoto(photo, point);
  } finally {
    image.close();
  }
}
async function renderPhotoPicks() {
  const current = access;
  const labels = $("photo-list");
  const [featured, saved] = await Promise.all([readFeatured(), readFavorites().catch(() => [])]);
  if (access !== current || !current?.mapillary) return;
  labels.replaceChildren();
  for (const photo of [...featured, ...saved]) {
    const launch = document.createElement("button");
    launch.type = "button";
    launch.textContent = photo.label + (photo.blob ? " · saved" : "");
    launch.addEventListener("click", () => {
      $("latitude").value = photo.latitude;
      $("longitude").value = photo.longitude;
      $("point").requestSubmit();
    });
    labels.append(launch);
    if (photo.blob) {
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", "Remove saved " + photo.label);
      remove.addEventListener(
        "click",
        () =>
          void removeFavorite(photo.id)
            .then(renderPhotoPicks)
            .catch(() => viewNote("Could not remove the photo.")),
      );
      labels.append(remove);
    }
  }
}
$("mapillary").addEventListener("submit", (event) => {
  event.preventDefault();
  const token = $("mapillary-token").value.trim();
  useAccess({ mapillary: true, token }, "Mapillary selected.");
  $("photo-picks").hidden = false;
  $("photo-gps").hidden = !token;
  void renderPhotoPicks();
});
$("photo-gps").addEventListener("click", () => {
  const current = access;
  if (!current?.token || !navigator.geolocation) {
    viewNote("Device location is unavailable.");
    return;
  }
  viewNote("Waiting for a device location…");
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      if (access !== current) return;
      if (coords.accuracy > 100) {
        viewNote("Location is too imprecise to match a photo.");
        return;
      }
      $("latitude").value = coords.latitude.toFixed(5);
      $("longitude").value = coords.longitude.toFixed(5);
      $("point").requestSubmit();
    },
    () => {
      if (access === current) viewNote("Could not read your location.");
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 },
  );
});
$("favorite").addEventListener("click", () => {
  if (!viewedPhoto) return;
  const photo = viewedPhoto;
  void saveFavorite(photo)
    .then(() => {
      if (photo === viewedPhoto) viewNote("Saved for offline use on this device.");
      return renderPhotoPicks();
    })
    .catch(() => viewNote("Could not save this photo on this device."));
});
async function loadMapillary(point, token, signal) {
  const [featured, saved] = await Promise.all([readFeatured(), readFavorites().catch(() => [])]);
  return (
    nearestPhoto([...saved, ...featured], point) ??
    (token ? findMapillaryPhoto(point, token, signal) : null)
  );
}
function packageText() {
  const text = $("package").value.trim();
  return text.startsWith("https://") || text.startsWith("http://")
    ? (new URLSearchParams(new URL(text).hash.slice(1)).get("invite") ?? "")
    : text;
}
if (readFragment) {
  setMode("unlock");
  $("package").value = readFragment.slice(0, 1800);
  try {
    const detail = packetInfo(readFragment);
    note(
      detail.room
        ? "Invite for room " + detail.room + ". Enter the passphrase."
        : "Encrypted invite ready. Enter the passphrase.",
    );
  } catch {
    note("This encrypted invite is invalid.");
  }
}
$("own").addEventListener("submit", (e) => {
  e.preventDefault();
  const apiKey = $("own-secret").value.trim();
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(apiKey)) {
    note("Enter a valid Google Maps test key.");
    return;
  }
  useAccess({ apiKey }, "Your key is loaded in memory for this tab.");
});
$("unlock").addEventListener("submit", async (e) => {
  e.preventDefault();
  const before = ++revision;
  const pass = $("unlock-secret").value;
  $("unlock-secret").value = "";
  try {
    const packageValue = packageText();
    const detail = packetInfo(packageValue);
    const apiKey = await readPacket(packageValue, pass, detail.room ? room || detail.room : "");
    if (before === revision) useAccess({ apiKey }, "Invite unlocked for this tab.");
  } catch {
    if (before === revision) note("Could not unlock this invite. Check the passphrase and room.");
  }
});
$("proxy").addEventListener("submit", (e) => {
  e.preventDefault();
  try {
    const target = new URL($("proxy-url").value.trim(), location.href);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname);
    if (
      (target.protocol !== "https:" && !(local && target.protocol === "http:")) ||
      target.username ||
      target.password ||
      target.search ||
      target.hash
    )
      throw new Error();
    useAccess(
      { proxyBase: target.href },
      "Proxy selected. No Google key is loaded in the browser.",
    );
  } catch {
    note("Use an HTTPS proxy URL or a localhost HTTP URL without credentials, query, or fragment.");
  }
});

$("create").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!access?.apiKey) return;
  const before = ++revision;
  hideInvite();
  try {
    const packet = await makePacket(access.apiKey, $("share-secret").value, room);
    if (before !== revision) return;
    const inviteUrl = new URL(url);
    inviteUrl.hash = new URLSearchParams({ invite: packet }).toString();
    $("invite-url").value = inviteUrl.href;
    $("invite").hidden = false;
    shareNote("Invite created. Share the link and passphrase separately with trusted testers.");
  } catch {
    if (before === revision)
      shareNote("Use a strong passphrase of at least " + MIN_PASSPHRASE_LENGTH + " characters.");
  }
});
$("share-secret").addEventListener("input", () => {
  revision++;
  hideInvite();
});
$("copy-invite").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("invite-url").value);
    shareNote("Encrypted invite copied. It does not contain the passphrase.");
  } catch {
    $("invite-url").select();
    shareNote("Copy the selected encrypted invite link manually.");
  }
});
$("copy-pass").addEventListener("click", async () => {
  const value = $("share-secret").value;
  if ($("invite").hidden || !value) {
    shareNote("Create the invite with this passphrase first.");
    return;
  }
  try {
    await navigator.clipboard.writeText(value);
    $("share-secret").value = "";
    shareNote("Passphrase copied and cleared from the page. Send it only in a private chat.");
  } catch {
    shareNote("Clipboard unavailable. Share the passphrase privately yourself.");
  }
});

for (const button of document.querySelectorAll("[data-point]"))
  button.addEventListener("click", () => {
    const [latitude, longitude] = button.dataset.point.split(",");
    $("latitude").value = latitude;
    $("longitude").value = longitude;
  });
async function fallback(controller, message) {
  viewNote(message);
  const picture = new Image();
  picture.src = "../launch-scenes/street-360.webp";
  try {
    await picture.decode();
  } catch {
    return;
  }
  if (pending !== controller || controller.signal.aborted) return;
  renderer.show(picture);
  viewNote(message + " Showing bundled scenery, not a photo of this point.");
}
function showResult(result) {
  renderer.show(result.canvas);
  $("copyright").textContent = result.copyright;
  $("report").href = result.reportUrl;
  $("google-credit").hidden = false;
  viewNote(
    "Loaded " +
      result.tileCount +
      " tiles. The camera was " +
      Math.round(result.distanceMeters) +
      " m from the pin.",
  );
}
$("point").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!access || !renderer) return;
  clearView();
  const controller = new AbortController();
  pending = controller;
  $("load").disabled = true;
  viewNote("Looking for a panorama within 50 m…");
  try {
    if (access.mapillary) {
      const point = {
        latitude: $("latitude").valueAsNumber,
        longitude: $("longitude").valueAsNumber,
      };
      const photo = await loadMapillary(
        point,
        access.token,
        AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
      );
      if (pending !== controller) return;
      if (photo) await showPhoto(photo, point, controller);
      else await fallback(controller, "No nearby Mapillary panorama.");
      return;
    }
    const result = await buildPanorama({
      ...access,
      latitude: $("latitude").valueAsNumber,
      longitude: $("longitude").valueAsNumber,
      signal: controller.signal,
    });
    if (pending !== controller) return;
    if (result) showResult(result);
    else await fallback(controller, "No nearby panorama.");
  } catch (error) {
    if (pending !== controller) return;
    const status =
      (error?.name === "PanoramaError" || access?.mapillary) && error instanceof Error
        ? error.message
        : "Could not load imagery. Check restrictions, quotas, or the proxy configuration.";
    await fallback(controller, status);
  } finally {
    if (pending === controller) {
      pending = null;
      $("load").disabled = !access;
    }
  }
});
