/** Decode compact, locally hosted migration media only while a migration surface is visible. */
import { useEffect, useState } from "react";

export function useMigrationMedia(file: string, type: string): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    async function load(): Promise<void> {
      try {
        const response = await fetch(import.meta.env.BASE_URL + "migration/" + file, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Migration media couldn't load.");
        const encoded = (await response.text()).replace(/\s/g, "");
        if (encoded.length > 750_000) throw new Error("Migration media exceeds its local budget.");
        const binary = atob(encoded);
        const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(new Blob([bytes], { type }));
        setUrl(objectUrl);
      } catch (error) {
        if (!controller.signal.aborted) console.warn("Migration media failed to load", error);
      }
    }
    void load();
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file, type]);
  return url;
}
