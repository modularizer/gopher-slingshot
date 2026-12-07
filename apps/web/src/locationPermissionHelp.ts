/** Show a recovery path for the browser that actually holds the location permission. */
const googleApp = /GSA\//i;
const browserTokens: ReadonlyArray<readonly [RegExp, string]> = [
  [googleApp, "Google app"],
  [/Edg(?:iOS|A|e)?\//i, "Edge"],
  [/FxiOS\/|Firefox\//i, "Firefox"],
  [/SamsungBrowser\//i, "Samsung Internet"],
  [/OPiOS\/|OPR\//i, "Opera"],
  [/DuckDuckGo\//i, "DuckDuckGo"],
  [/Brave\//i, "Brave"],
  [/CriOS\/|Chrome\//i, "Chrome"],
  [/Version\/.*Safari\//i, "Safari"],
];

const embeddedApps: ReadonlyArray<readonly [RegExp, string]> = [
  [/FB_IAB\/MESSENGER|FBAN\/Messenger|FBAN\/Orca/i, "Messenger"],
  [/Instagram[ /]/i, "Instagram"],
  [/FBAN\/|FBAV\/|FB_IAB\//i, "Facebook"],
  [/TikTok[ /]|musical_ly/i, "TikTok"],
  [/Android.*GSA\//i, "the Google app"],
  [/; wv\)/i, "an in-app browser"],
];

export function embeddedLocationApp(ua: string): string | undefined {
  return embeddedApps.find(([pattern]) => pattern.test(ua))?.[1];
}

export function canCopyLocationRecoveryLink(ua: string): boolean {
  return googleApp.test(ua) || embeddedLocationApp(ua) !== undefined;
}

export function appleLocationDevice(mobile: boolean, ua: string): boolean {
  return mobile && /iPhone|iPad|iPod|Macintosh/i.test(ua);
}

function appleMobileHelp(brand: string | undefined, installed: boolean): string {
  if (installed)
    return "Open iPhone Settings → Privacy & Security → Location Services. Allow Gopher Slingshot or its browser if listed. If it’s already allowed and no prompt appears, swipe the app closed, reopen it, and retry.";
  if (brand === "Google app")
    return "In the Google app, tap Share → Open in your browser. Or use Copy URL and paste this room link into your browser. Then tap Allow location in that browser.";
  if (brand === "Safari")
    return "In Safari: Page Menu → Website Settings → Location → Allow. If it’s still blocked, check iPhone Settings → Privacy & Security → Location Services.";
  return `Open iPhone Settings → Privacy & Security → Location Services → ${brand ?? "your browser"}. Choose While Using the App, then return to the game and try again.`;
}

function androidHelp(brand: string | undefined): string {
  if (brand === "Chrome")
    return "In Chrome: menu (⋮) → Site controls → Permissions → Location → Allow. Also check Android Settings → Apps → Chrome → Permissions → Location.";
  return `Allow Location in ${brand ?? "your browser"}’s permissions for this site. Also check Android Settings → Apps → ${brand ?? "your browser"} → Permissions → Location.`;
}

function desktopHelp(brand: string | undefined): string {
  if (brand === "Safari")
    return "In Safari: Settings → Websites → Location. Set this website to Allow, then try again.";
  if (brand === "Firefox")
    return "In Firefox: Settings → Privacy & Security → Permissions → Location → Settings. Remove this site’s block and try again.";
  return `In ${brand ?? "your browser"}, open this site’s permissions from the address bar, set Location to Allow, and try again.`;
}

export function locationPermissionHelp(ua: string, mobile: boolean, installed = false): string {
  const embedded = !installed && embeddedLocationApp(ua);
  if (embedded)
    return `This link opened inside ${embedded}. Use its menu to open the same link in your browser, then tap Allow location there.`;
  const brand = browserTokens.find(([pattern]) => pattern.test(ua))?.[1];
  if (appleLocationDevice(mobile, ua)) return appleMobileHelp(brand, installed);
  if (/Android/i.test(ua)) return androidHelp(brand);
  return desktopHelp(brand);
}
