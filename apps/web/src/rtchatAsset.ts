/** Every caller in a production build imports the same content-addressed RTChat SDK. */
declare const __GOPHER_RTCHAT_ASSET__: string;
export function rtchatAssetUrl(): string {
  const file = import.meta.env.DEV ? "vendor/rtchat.esm.min.js" : __GOPHER_RTCHAT_ASSET__;
  return new URL(import.meta.env.BASE_URL + file, globalThis.location.href).href;
}
