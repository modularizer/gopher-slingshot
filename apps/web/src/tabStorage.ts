/** Keep the game usable if the browser blocks or fills the tab's session storage. */
export type TabStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function tabStorageWithFallback(native: () => TabStorage): TabStorage {
  const temporary = new Map<string, string | null>();
  return {
    getItem(key: string): string | null {
      const saved = temporary.get(key);
      if (saved !== undefined) return saved;
      try {
        return native().getItem(key);
      } catch {
        return null;
      }
    },
    setItem(key: string, value: string): void {
      try {
        native().setItem(key, value);
        temporary.delete(key);
      } catch {
        temporary.set(key, value);
      }
    },
    removeItem(key: string): void {
      try {
        native().removeItem(key);
        temporary.delete(key);
      } catch {
        temporary.set(key, null);
      }
    },
  };
}

/** The fallback belongs to this document; it cannot promise a restore after a hard reload. */
export const tabStorage = tabStorageWithFallback(() => globalThis.sessionStorage);
