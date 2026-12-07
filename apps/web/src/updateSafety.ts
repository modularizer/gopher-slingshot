/** Update traffic and page replacement should both wait for a safe screen. */
const protectedScreens =
  '[data-game-phase="aim"], [data-game-phase="reveal"], [data-game-phase="complete"], .match-results, .phone-controller, .room-connecting, .room-setup, .calibration-dialog[open]';

export function deferUpdates(): boolean {
  return document.querySelector(protectedScreens) !== null;
}

export function watchUpdateSafety(
  change: (blocked: boolean) => void,
): MutationObserver | undefined {
  const root = document.getElementById("root");
  if (!root) return;
  let blocked = deferUpdates();
  const watch = new MutationObserver(() => {
    const next = deferUpdates();
    if (blocked === next) return;
    blocked = next;
    change(next);
  });
  watch.observe(root, {
    subtree: true,
    childList: true,
    attributeFilter: ["data-game-phase", "open"],
  });
  return watch;
}

export function outsideGameplay(run: () => void): void {
  if (!deferUpdates()) {
    run();
    return;
  }
  const watch = watchUpdateSafety((blocked) => {
    if (blocked) return;
    watch?.disconnect();
    run();
  });
}
