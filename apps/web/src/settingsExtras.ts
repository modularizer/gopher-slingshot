/** Lets other room-bar controls place themselves inside the Settings dialog instead of the bar. */
import { createContext } from "react";

export const SettingsExtras = createContext<((element: HTMLElement | null) => void) | null>(null);
