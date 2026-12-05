/** The daily challenge this page was opened as, so a finished match can be shared as its recap. */
import { createContext } from "react";

export const DailyContext = createContext<{ date: string; number: number } | undefined>(undefined);
