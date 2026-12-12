/** Standalone URL-import and pack library entry point. */
import { createRoot } from "react-dom/client";
import PackLibrary from "./PackLibrary";
document.body.classList.add("creator-document");
const host = document.getElementById("root");
if (!host) throw Error("Missing creator page");
createRoot(host).render(<PackLibrary standalone />);
