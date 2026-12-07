/** One cancelable worker per results view, with a time-sliced fallback for older browsers. */
import type { SharedPathBatch, SharedPathJob } from "./sharedMatchPaths";

export function streamMatchPaths(jobs: SharedPathJob[], next: (batch: SharedPathBatch) => void) {
  let worker: Worker | undefined;
  let timer: number | undefined;
  let processed = 0;
  let canceled = false;
  let fallingBack = false;
  function fallback(): void {
    if (canceled || fallingBack) return;
    fallingBack = true;
    worker?.terminate();
    worker = undefined;
    void import("./rebuildSharedMatchPath")
      .then(({ rebuildSharedPath }) => {
        function step(): void {
          if (canceled) return;
          const job = jobs[processed];
          if (!job) return;
          const shot = rebuildSharedPath(job);
          next({ shots: shot ? [shot] : [], processed: ++processed });
          timer = window.setTimeout(step, 32);
        }
        timer = window.setTimeout(step, 0);
      })
      .catch(() => {
        if (!canceled) next({ shots: [], processed: jobs.length });
      });
  }
  try {
    worker = new Worker(new URL("./sharedMatchPaths.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = ({ data }: MessageEvent<SharedPathBatch>) => {
      if (canceled || fallingBack) return;
      processed = data.processed;
      next(data);
      if (processed === jobs.length) worker?.terminate();
    };
    worker.onerror = fallback;
    worker.onmessageerror = fallback;
    worker.postMessage(jobs);
  } catch {
    fallback();
  }
  return () => {
    canceled = true;
    worker?.terminate();
    window.clearTimeout(timer);
  };
}
