/** The recovery document records only two bounded counts in its own tab until the game reconnects. */
const kinds = ["update-check", "recovery-diagnostics"] as const;
const prefix = "gopher-recovery-count-v1:";

export function takeRecoveryCounts(
  storage?: Pick<Storage, "getItem" | "removeItem">,
): `feature.${(typeof kinds)[number]}`[] {
  try {
    const tab = storage ?? window.sessionStorage;
    return kinds.flatMap((kind) => {
      const name = prefix + kind;
      const count = Number(tab.getItem(name));
      tab.removeItem(name);
      return Number.isInteger(count) && count > 0 && count <= 20
        ? Array.from({ length: count }, () => `feature.${kind}` as const)
        : [];
    });
  } catch {
    return [];
  }
}
