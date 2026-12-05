/** Classify speculative asset work without changing any foreground download. */
export type BackgroundAssetPolicy = "off" | "first-round" | "full";

interface ConnectionHints {
  saveData?: boolean;
  effectiveType?: string;
}

interface ConnectionNavigator extends Navigator {
  connection?: ConnectionHints;
}

/** Leave metered and very slow links alone; warm only the first scene on 3G. */
export function backgroundAssetPolicy(
  connection = (navigator as ConnectionNavigator).connection,
): BackgroundAssetPolicy {
  if (connection?.saveData || ["slow-2g", "2g"].includes(connection?.effectiveType ?? ""))
    return "off";
  return connection?.effectiveType === "3g" ? "first-round" : "full";
}
