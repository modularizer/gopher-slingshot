/** Derive deliberately coarse browser, OS, and device bins without high-entropy APIs. */
function browserProfile(ua: string) {
  const brands: readonly (readonly [RegExp, string])[] = [
    [/FB_IAB\/|FBAN\/|FBAV\//i, "Meta in-app"],
    [/Instagram/i, "Instagram"],
    [/GSA\/(\d+)/, "Google app"],
    [/DuckDuckGo\/(\d+)/i, "DuckDuckGo"],
    [/SamsungBrowser\/(\d+)/, "Samsung Internet"],
    [/Edg(?:iOS|A|e)?\/(\d+)/, "Edge"],
    [/(?:Firefox|FxiOS)\/(\d+)/, "Firefox"],
    [/(?:Chrome|CriOS|Chromium)\/(\d+)/, "Chromium"],
    [/Version\/(\d+).*Safari\//, "Safari"],
  ];
  for (const [pattern, browser] of brands) {
    const match = pattern.exec(ua);
    if (match) return { browser, browserMajor: Number(match[1]) || 0 };
  }
  return { browser: "Other", browserMajor: 0 };
}

function osProfile(ua: string, touchPoints: number) {
  const platforms: readonly (readonly [RegExp, string])[] = [
    [/Android (\d+)/, "Android"],
    [/(?:iPhone )?OS (\d+)_.*Mobile/, "iOS"],
    [/Windows/, "Windows"],
    [/Macintosh/, touchPoints > 1 ? "iOS" : "macOS"],
    [/Linux/, "Linux"],
  ];
  for (const [pattern, os] of platforms) {
    const match = pattern.exec(ua);
    if (match) return { os, osMajor: reportedOsMajor(os, ua, match[1]) };
  }
  return { os: "Other", osMajor: 0 };
}

function deviceType(ua: string, touchPoints: number): "mobile" | "tablet" | "desktop" {
  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && touchPoints > 1)) return "tablet";
  if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? "mobile" : "tablet";
  return /Mobi|iPhone|iPod/i.test(ua) ? "mobile" : "desktop";
}

// Some versions deliberately freeze the OS token. Do not turn it into a misleading cohort.
function reportedOsMajor(os: string, ua: string, raw: string | undefined): number {
  if (os === "Android" && /Android 10; K[);]/i.test(ua)) return 0;
  if (os === "iOS" && /OS 18_[67](?:_|[\s;])/i.test(ua)) return 0;
  return Number(raw) || 0;
}

export function privateBrowserProfile(ua: string, touchPoints: number) {
  return {
    ...browserProfile(ua),
    ...osProfile(ua, touchPoints),
    deviceType: deviceType(ua, touchPoints),
  };
}
