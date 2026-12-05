/** Paint a small version of the selected costume before fetching the detailed wardrobe. */
import type { Group } from "three";
import { costumes } from "./costumes";
import { loadGopher, type GopherModel } from "./gopherModel";
import { gameStageAsset } from "./stageAssets";
import { podiumHeight } from "./turntableArt";
import { shouldDeferWardrobeDetail, starterWaitMs, wardrobeTransfer } from "./wardrobeLoadPolicy";
const starterAsset = (path: string) =>
  gameStageAsset(path.replace(/^gopher\//, "wardrobe-starter/"));

export function turntableStarter(
  enabled: boolean,
  initial: number,
  repaint: () => void,
  loadFull: () => void,
  allowFull: () => boolean,
  estimateDetailBytes: () => number,
) {
  let preview: { index: number; gopher: GopherModel } | undefined;
  let requested = initial;
  let pending = false;
  let released = !enabled;
  let deferred = false;
  let finished = !enabled;
  let showing = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function release(): void {
    if (released || deferred || !allowFull()) return;
    released = true;
    clearTimeout(timer);
    loadFull();
  }

  function removePreview(): void {
    showing = false;
    preview?.gopher.root.removeFromParent();
    preview?.gopher.dispose();
    preview = undefined;
  }

  function finish(): void {
    finished = true;
    removePreview();
  }

  const stale = (index: number): boolean => finished || requested !== index;

  function considerFullDetail(paths: readonly string[], started: number): void {
    if (!released) {
      const transfer = wardrobeTransfer(paths, started);
      deferred ||= shouldDeferWardrobeDetail(
        performance.now() - started,
        transfer.bytes,
        transfer.millis,
        estimateDetailBytes(),
      );
    }
  }

  async function load(): Promise<void> {
    const index = requested;
    const costume = costumes[index];
    if (finished || pending || !costume || preview?.index === index) return;
    pending = true;
    const started = performance.now();
    const paths: string[] = [];
    try {
      const gopher = await loadGopher(
        costume.id,
        (path) => {
          const url = starterAsset(path);
          paths.push(url);
          return url;
        },
        true,
      );
      if (stale(index)) {
        gopher.dispose();
        return;
      }
      considerFullDetail(paths, started);
      removePreview();
      gopher.pose("Idle", 0.15);
      gopher.root.position.y = podiumHeight;
      preview = { index, gopher };
      repaint();
    } catch {
      if (!showing) {
        deferred = false;
        release();
      }
    } finally {
      pending = false;
      if (requested !== index) void load();
    }
  }

  if (enabled) {
    timer = setTimeout(() => {
      deferred = true;
      repaint();
    }, starterWaitMs);
    void load();
  }

  return {
    canLoadFull: (): boolean => released,
    showing: (): boolean => showing,
    deferred: (): boolean => deferred || !allowFull(),
    aim(index: number): void {
      requested = index;
      void load();
    },
    place(slots: readonly Group[], detailReady: boolean): number | undefined {
      if (detailReady) finish();
      const slot = preview && slots[preview.index];
      showing = Boolean(slot?.visible && !finished);
      if (!preview || !slot || !showing) return undefined;
      if (preview.gopher.root.parent !== slot) slot.add(preview.gopher.root);
      return preview.index;
    },
    afterPaint(): void {
      if (showing || finished) release();
    },
    dispose(): void {
      clearTimeout(timer);
      released = true;
      finish();
    },
  };
}
