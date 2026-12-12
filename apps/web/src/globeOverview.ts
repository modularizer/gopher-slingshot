/** Shared policy: show all routes for a handful of shooters, then favor actual landings. */
export const allPathShooterLimit = 6;

export function usesLandingOverview(shooters: Iterable<string | undefined>): boolean {
  const known = new Set<string | undefined>();
  for (const id of shooters) {
    known.add(id);
    if (known.size > allPathShooterLimit) return true;
  }
  return false;
}
