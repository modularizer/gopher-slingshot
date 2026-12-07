/** Join cancellation sources on browsers without AbortSignal.any (including older Safari). */
export function combinedAbort(...sources: readonly AbortSignal[]): AbortSignal {
  const controller = new AbortController();
  for (const source of sources) {
    const cancel = (): void => {
      controller.abort(source.reason);
    };
    if (source.aborted) {
      cancel();
      break;
    }
    source.addEventListener("abort", cancel, { once: true, signal: controller.signal });
  }
  return controller.signal;
}
