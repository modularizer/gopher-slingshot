/** Share only the deployment's home screen, never a room, course, or controller token. */
export function gameShareUrl(base: string, origin: string): string {
  const home = new URL(base, origin);
  home.search = "";
  home.hash = "";
  return home.href;
}
