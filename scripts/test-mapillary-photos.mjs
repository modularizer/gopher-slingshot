/** Coverage filters are deliberately independent of the three-dimensional renderer. */
import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import {
  findMapillaryPhoto,
  nearestPhoto,
  separation,
} from "../apps/web/public/mapillary-scenes/provider.mjs";

const origin = { latitude: 44.05, longitude: -121.3 };
test("finds the nearest usable 360-degree photo without leaking its access token to the CDN", async () => {
  const originalFetch = globalThis.fetch;
  const originalBitmap = globalThis.createImageBitmap;
  const calls = [];
  const point = {
    id: "12345678",
    is_pano: true,
    camera_type: "spherical",
    geometry: { coordinates: [-121.3001, 44.05] },
    creator: { username: "Fixture" },
    thumb_2048_url: "https://photo.fbcdn.net/real.jpg",
  };
  globalThis.fetch = async (url, options) => {
    const target = new URL(url);
    calls.push({
      host: target.hostname,
      containsToken: target.href.includes("test-only"),
      auth: options.headers?.Authorization,
    });
    if (target.hostname === "photo.fbcdn.net")
      return new Response(new Blob(["fixture"], { type: "image/jpeg" }));
    return Response.json({
      data: [
        {
          ...point,
          id: "12345679",
          camera_type: "perspective",
          is_pano: false,
        },
        {
          ...point,
          id: "12345680",
          thumb_2048_url: "https://example.com/other.jpg",
        },
        {
          ...point,
          id: "12345681",
          geometry: { coordinates: [-121.33, 44.05] },
        },
        point,
      ],
    });
  };
  globalThis.createImageBitmap = async () => ({
    width: 2048,
    height: 1024,
    close() {},
  });
  try {
    const photo = await findMapillaryPhoto(origin, "test-only");
    equal(photo?.id, "mly-12345678");
    equal(photo?.src, undefined);
    equal(photo?.blob.type, "image/jpeg");
    deepEqual(calls, [
      {
        host: "graph.mapillary.com",
        containsToken: false,
        auth: "OAuth test-only",
      },
      { host: "photo.fbcdn.net", containsToken: false, auth: undefined },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.createImageBitmap = originalBitmap;
  }
});
test("saved and featured photos beyond 50m are never substituted", () => {
  const far = { latitude: 44.06, longitude: -121.3 };
  const near = { latitude: 44.05025, longitude: -121.3 };
  equal(separation(origin, far) > 1000, true);
  equal(nearestPhoto([far], origin), null);
  equal(nearestPhoto([far, near], origin), near);
});
