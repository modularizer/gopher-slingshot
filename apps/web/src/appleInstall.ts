/** Home Screen installation is a browser action on iOS, not a web permission prompt. */
export function appleInstallHelp(ua: string, touchPoints: number, installed: boolean) {
  if (installed) return undefined;
  const appleMobile = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1);
  if (!appleMobile) return undefined;
  return {
    googleApp: /GSA\//i.test(ua),
    device: /iPad|Macintosh/i.test(ua) ? "iPad" : "iPhone",
  };
}
