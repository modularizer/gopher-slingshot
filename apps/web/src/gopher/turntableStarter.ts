/** Paint a small version of the selected costume before fetching the detailed wardrobe. */
import type { Group } from "three";
import { costumes } from "./costumes";
import { loadGopher, type GopherModel } from "./gopherModel";
import { gameStageAsset } from "./stageAssets";
import { podiumHeight } from "./turntableArt";

const budgetMs = 3200;
const starterAsset = (path: string) =>
  gameStageAsset(path.replace(/^gopher\//, "wardrobe-starter/"));

export function turntableStarter(
  enabled: boolean,
  initial: number,
  repaint: () => void,
  loadFull: () => void,
) {
  let preview: { index: number; gopher: GopherModel } | undefined;
  let requested = initial;
  let pending = false;
  let released = !enabled;
  let finished = !enabled;
  let showing = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function release(): void {
    if (released) return;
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

  async function load(): Promise<void> {
    const index = requested;
    const costume = costumes[index];
    if (finished || pending || !costume || preview?.index === index) return;
    pending = true;
    try {
      const gopher = await loadGopher(costume.id, starterAsset);
      if (stale(index)) {
        gopher.dispose();
        return;
      }
      removePreview();
      gopher.pose("Idle", 0.15);
      gopher.root.position.y = podiumHeight;
      preview = { index, gopher };
      repaint();
    } catch {
      release();
    } finally {
      pending = false;
      if (requested !== index) void load();
    }
  }

  if (enabled) {
    timer = setTimeout(release, budgetMs);
    void load();
  }

  return {
    canLoadFull: (): boolean => released,
    showing: (): boolean => showing,
    aim(index: number): void {
      requested = index;
      void load();
    },
    place(slots: readonly Group[], detailReady: boolean, compact: boolean): number | undefined {
      if (detailReady || !compact) finish();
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
