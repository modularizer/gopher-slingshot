/** Count recovery usage without giving the recovery screen a network dependency on the game. */
const consent = "gopher-public-telemetry";
const prefix = "gopher-recovery-count-v1:";
const maxCount = 20;

export function countRecoveryUse(kind) {
  if (kind !== "update-check" && kind !== "recovery-diagnostics") return;
  try {
    const preference = localStorage.getItem(consent);
    if (preference !== null && preference !== "1") return;
    const key = prefix + kind;
    const raw = Number(sessionStorage.getItem(key));
    const prior = Number.isInteger(raw) && raw > 0 && raw <= maxCount ? raw : 0;
    sessionStorage.setItem(key, String(Math.min(prior + 1, maxCount)));
  } catch {
    // Recovery works when storage is unavailable.
  }
}
