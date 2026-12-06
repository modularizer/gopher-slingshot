/** Hold the current gopher subtitle independently from the audio device. */
const captionListeners = new Set<(text: string) => void>();
let captionTimer = 0;

export function setCaption(value: string): void {
  window.clearTimeout(captionTimer);
  for (const listener of captionListeners) listener(value);
  if (value)
    captionTimer = window.setTimeout(() => {
      setCaption("");
    }, 1550);
}

export function subscribeCaption(listener: (text: string) => void): () => void {
  captionListeners.add(listener);
  return () => {
    captionListeners.delete(listener);
  };
}
