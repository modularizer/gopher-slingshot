/** Compile trusted iframe code to a self-contained script, without relaxing the iframe CSP. */
import { fileURLToPath } from "node:url";
import { build, type Plugin } from "vite";

export function packPreviewBundle(): Plugin {
  const id = "virtual:gopher-sandbox-viewer";
  const entry = fileURLToPath(new URL("./src/creatorPacks/sandboxViewer.ts", import.meta.url));
  let built: Promise<string> | undefined;
  async function compile(): Promise<string> {
    const out = await build({
      configFile: false,
      logLevel: "error",
      build: {
        write: false,
        minify: true,
        reportCompressedSize: false,
        lib: { entry, name: "GopherPackSandbox", formats: ["iife"] },
      },
    });
    const files = (Array.isArray(out) ? out : [out]).flatMap((output) =>
      "output" in output ? output.output : [],
    );
    const chunk = files[0];
    if (files.length !== 1 || chunk?.type !== "chunk") throw Error("Expected one sandbox script.");
    return "export default " + JSON.stringify(chunk.code) + ";";
  }
  return {
    name: "gopher-sandbox-viewer",
    resolveId(source) {
      return source === id ? "\0" + id : undefined;
    },
    load(source) {
      if (source !== "\0" + id) return;
      this.addWatchFile(entry);
      built ??= compile();
      return built;
    },
    watchChange(file) {
      if (file === entry) built = undefined;
    },
  };
}
