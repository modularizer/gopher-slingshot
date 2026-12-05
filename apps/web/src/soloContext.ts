/** Whether this page is a solo room: no signalling, no peers, nothing to invite anyone to. */
import { createContext } from "react";

export const SoloContext = createContext(false);
