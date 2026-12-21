/** Production hosts that serve the same deployment and therefore share rooms and presence. */
const githubOrigin = "https://modularizer.github.io";
const githubDeployment = "https://modularizer.github.io/gopher-slingshot/";
const customOrigin = "https://gopher.torinhalsted.com";

/**
 * Map the custom domain to the existing GitHub Pages scope. The GitHub Pages value stays
 * unchanged so already-open rooms keep their topics while both production hosts join the same room.
 */
export function sharedDeploymentScope(value: string): string {
  if (value === customOrigin) return githubOrigin;
  if (value === customOrigin + "/") return githubDeployment;
  try {
    const url = new URL(value);
    if (url.origin === customOrigin && url.pathname === "/" && !url.search && !url.hash) {
      return githubDeployment;
    }
  } catch {
    // Non-URL scopes stay exactly as supplied.
  }
  return value;
}
