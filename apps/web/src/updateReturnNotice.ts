/** Verify a user-requested return without ever restarting an in-progress game. */
declare const __GOPHER_BUILD__: { revision: string | null };

const revisionPattern = /^[a-f0-9]{40,64}$/;
const expectedKey = "gopher-update-expected-v1";
const expectedParameter = "expectedBuild";

// Room canonicalization drops unknown query params. Capture only this revision before that runs.
const expected =
  typeof location === "undefined"
    ? null
    : new URLSearchParams(location.search).get(expectedParameter);

function verifiedExpectation(): string | undefined {
  try {
    const verified = sessionStorage.getItem(expectedKey);
    sessionStorage.removeItem(expectedKey);
    return expected && verified === expected && revisionPattern.test(expected)
      ? expected
      : undefined;
  } catch {
    return undefined;
  }
}

function stripExpectation(): void {
  const address = new URL(location.href);
  if (!address.searchParams.has(expectedParameter)) return;
  address.searchParams.delete(expectedParameter);
  history.replaceState(history.state, "", address.pathname + address.search + address.hash);
}

export function showUpdateReturnNotice(): void {
  if (!expected) return;
  const wanted = verifiedExpectation();
  stripExpectation();
  const actual = __GOPHER_BUILD__.revision;
  if (!wanted || !actual || !revisionPattern.test(actual) || wanted === actual) return;
  const notice = document.createElement("aside");
  notice.className = "game-update-notice";
  notice.style.top = "auto";
  notice.style.bottom = "max(0.7rem, env(safe-area-inset-bottom))";
  notice.style.pointerEvents = "none";
  notice.setAttribute("aria-label", "Game update");
  const message = document.createElement("p");
  message.setAttribute("role", "status");
  message.textContent =
    "This tab reopened a different build. Reload when you’re ready. Still different? Close and reopen the installed game.";
  const dismiss = document.createElement("button");
  dismiss.type = "button";
  dismiss.className = "game-update-dismiss";
  dismiss.style.pointerEvents = "auto";
  dismiss.textContent = "Dismiss";
  dismiss.addEventListener("click", () => {
    notice.remove();
  });
  notice.append(message, dismiss);
  document.body.append(notice);
}
