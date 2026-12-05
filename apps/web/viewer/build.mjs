/** Bundle the shared-code 3D viewer for both local repository and hosted asset paths. */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { format } from "prettier";

const here = (file) => fileURLToPath(new URL(file, import.meta.url));
const bundle = await build({
  configFile: false,
  publicDir: false,
  logLevel: "warn",
  build: {
    write: false,
    target: "es2022",
    lib: { entry: here("main.ts"), formats: ["iife"], name: "GopherViewer" },
  },
});
const [result] = Array.isArray(bundle) ? bundle : [bundle];
const program = result?.output.find((entry) => entry.type === "chunk" && entry.isEntry);
if (!program) throw new Error("Viewer bundle has no entry point");
const template = await readFile(here("template.html"), "utf8");
const script = "<script>\n" + program.code.replaceAll(/<\/script/gi, "<\\/script") + "\n</script>";
for (const [path, base] of [
  ["../public/viewer.html", "./"],
  ["../../../assets/characters/classic-gopher/viewer.html", "../../../apps/web/public/"],
]) {
  const html = template
    .replace("__ASSET_BASE__", base)
    .replace("<!-- VIEWER_BUNDLE -->", () => script);
  await writeFile(here(path), await format(html, { parser: "html" }));
}
