/** Rebuild actual archived physics paths off the UI thread, in small batches. */
import { rebuildSharedPath } from "./rebuildSharedMatchPath";
import type { SharedPathBatch, SharedPathJob } from "./sharedMatchPaths";

self.addEventListener("message", (event: MessageEvent<SharedPathJob[]>) => {
  const jobs = event.data;
  for (let offset = 0; offset < jobs.length; offset += 6) {
    const shots = jobs.slice(offset, offset + 6).flatMap((job) => rebuildSharedPath(job) ?? []);
    const message: SharedPathBatch = { shots, processed: Math.min(jobs.length, offset + 6) };
    self.postMessage(message);
  }
});
