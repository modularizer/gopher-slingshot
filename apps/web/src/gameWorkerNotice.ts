/** Announce a downloaded update without interrupting an aim, replay or reveal. */
import "./gameWorkerNotice.css";

type UpdateStatus = "waiting" | "activating" | "deferred";

export function createUpdateNotice(onRestart: () => void) {
  let notice: HTMLElement | undefined;
  let message: HTMLElement | undefined;
  let previous: UpdateStatus | undefined;
  return (status?: UpdateStatus): void => {
    if (!status) {
      notice?.remove();
      previous = undefined;
      return;
    }
    if (status === previous) return;
    previous = status;
    if (!notice) {
      notice = document.createElement("aside");
      notice.className = "game-update-notice";
      notice.setAttribute("aria-label", "Game update");
      message = document.createElement("p");
      message.setAttribute("role", "status");
      const restart = document.createElement("button");
      restart.type = "button";
      restart.textContent = "Restart now";
      restart.addEventListener("click", onRestart);
      notice.append(message, restart);
    }
    if (message) message.textContent = updateMessage[status];
    if (!notice.isConnected) document.body.append(notice);
  };
}

const updateMessage: Record<UpdateStatus, string> = {
  waiting: "Update ready. Restart now or close and reopen the game to finish.",
  activating: "Finishing your update. If it doesn’t restart, close and reopen the game.",
  deferred: "Update ready. It’ll apply after this match, or you can restart now.",
};
