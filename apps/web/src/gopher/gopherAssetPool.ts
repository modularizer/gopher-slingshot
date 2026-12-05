/** Lease shared GLTF sources while cloned rigs reference their geometry and textures. */
interface Source<T> {
  loading: Promise<T>;
  refs: number;
  keep: boolean;
}

/** Reuse active sources; retain only a bounded LRU of explicitly prewarmed sources. */
export function gopherAssetPool<T>(
  load: (key: string) => Promise<T>,
  dispose: (value: T) => void,
  retained: number,
) {
  const sources = new Map<string, Source<T>>();

  function discard(key: string, source: Source<T>): void {
    sources.delete(key);
    void source.loading.then(dispose, () => undefined);
  }

  function reserve(key: string): Source<T> {
    const existing = sources.get(key);
    if (existing) return existing;
    const loading = load(key).catch((error: unknown) => {
      if (sources.get(key) === source) sources.delete(key);
      throw error;
    });
    const source = { loading, refs: 0, keep: false };
    sources.set(key, source);
    return source;
  }

  function trim(): void {
    const idle = [...sources.entries()].filter(([, source]) => source.refs === 0);
    for (const [key, source] of idle.slice(0, Math.max(0, idle.length - retained))) {
      discard(key, source);
    }
  }

  return {
    acquire(key: string, keep: boolean) {
      const source = reserve(key);
      source.refs++;
      source.keep ||= keep;
      let released = false;
      return {
        value: source.loading,
        release(): void {
          if (released) return;
          released = true;
          source.refs--;
          if (source.refs || sources.get(key) !== source) return;
          if (source.keep) {
            // Map order becomes least-to-most recently released.
            sources.delete(key);
            sources.set(key, source);
            trim();
          } else discard(key, source);
        },
      };
    },
  };
}
