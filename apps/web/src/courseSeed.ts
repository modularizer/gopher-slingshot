/** A course seed: 32 bits written as hex in an address, such as `?seed=1a2b3c4d`. */

/** The query parameter that carries a course seed. */
export const seedParam = "seed";

/** A seed as eight lower-case hex digits. */
export function formatSeed(seed: number): string {
  return (seed >>> 0).toString(16).padStart(8, "0");
}

/** The seed written by 1 to 8 hex digits in either case, or undefined for anything else. */
export function parseSeed(text: string | null | undefined): number | undefined {
  return text !== null && text !== undefined && /^[0-9a-f]{1,8}$/i.test(text)
    ? Number.parseInt(text, 16)
    : undefined;
}
