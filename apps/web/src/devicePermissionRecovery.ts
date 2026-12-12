/** Select recovery steps for one failed device capability and its browser. */
const googleApp = /GSA\//i;
const browserTokens: ReadonlyArray<readonly [RegExp, string]> = [
  [googleApp, "Google app"],
  [/Edg(?:iOS|A|e)?\//i, "Edge"],
  [/FxiOS\/|Firefox\//i, "Firefox"],
  [/SamsungBrowser\//i, "Samsung Internet"],
  [/OPiOS\/|OPR\//i, "Opera"],
  [/DuckDuckGo\//i, "DuckDuckGo"],
  [/Brave\//i, "Brave"],
  [/CriOS\/|Chrome\//i, "Chrome"],
  [/Version\/.*Safari\//i, "Safari"],
];

const embeddedApps: ReadonlyArray<readonly [RegExp, string]> = [
  [/FB_IAB\/MESSENGER|FBAN\/Messenger|FBAN\/Orca/i, "Messenger"],
  [/Instagram[ /]/i, "Instagram"],
  [/FBAN\/|FBAV\/|FB_IAB\//i, "Facebook"],
  [/TikTok[ /]|musical_ly/i, "TikTok"],
  [/Android.*GSA\//i, "the Google app"],
  [/; wv\)/i, "an in-app browser"],
];

export function embeddedLocationApp(ua: string): string | undefined {
  return embeddedApps.find(([pattern]) => pattern.test(ua))?.[1];
}

export type Capability = "location" | "motion" | "camera" | "microphone";
export type PermissionIssue =
  "denied" | "no-reading" | "no-response" | "unsupported" | "https" | "busy" | "no-camera";
export interface Recovery {
  steps: string[];
  copyRoom?: boolean;
  settingsAddress?: string;
}
interface BrowserContext {
  ua: string;
  mobile: boolean;
  installed?: boolean;
}

function desktop(name: string, key: Capability, label: string): Recovery {
  if (name === "Safari")
    return {
      steps: [
        `Open Safari → Settings → Websites → ${label}.`,
        "Set this site to Allow, then return and retry.",
      ],
    };
  if (name === "Firefox")
    return {
      steps: [
        `Open Firefox → Settings → Privacy & Security → Permissions → ${label} → Settings.`,
        "Remove this site's block, then retry and choose Allow.",
      ],
    };
  const setting = key === "motion" ? "sensors" : key;
  const address = name === "Chrome" ? `chrome://settings/content/${setting}` : undefined;
  return {
    steps: [
      `In ${name}, open the controls beside the address bar and look for this site's permissions.`,
      `Set ${label} to Allow or reset its block, then return and retry.`,
    ],
    ...(address ? { settingsAddress: address } : {}),
  };
}

function appleMobile(
  name: string,
  ua: string,
  installed: boolean,
  key: Capability,
  label: string,
): Recovery {
  const tablet = /iPad|Macintosh/i.test(ua);
  const device = tablet ? "iPad" : "iPhone";
  if (key === "motion")
    return {
      steps: [
        "Return to the game and tap the motion button to ask again.",
        `If no prompt appears, close this ${installed ? "Home Screen app" : "tab"}, reopen the same room, and try again.`,
      ],
    };
  const app = installed
    ? "Gopher Slingshot or the browser you installed it from, if listed"
    : name === "Safari"
      ? "Safari Websites"
      : name;
  const appStep =
    key === "location"
      ? `Open ${device} Settings → Privacy & Security → Location Services → ${app}. Select While Using the App (or While Using the App or Widgets if shown).`
      : `Open ${device} Settings → Privacy & Security → ${label}. Enable ${app} if listed.`;
  if (installed)
    return {
      steps: [
        appStep,
        "Return and retry. If access is already allowed but no prompt appears, swipe the game closed and reopen it.",
      ],
    };
  if (name !== "Safari") return { steps: [appStep, `Return to ${name} and retry.`] };
  const legacy = /(?:CPU (?:iPhone )?OS) (?:1[0-7]|[0-9])_/i.test(ua);
  const menu = legacy ? "aA" : "Page Menu";
  return {
    steps: [
      `In Safari, tap ${menu} → Website Settings → ${label}. Choose Allow.`,
      `If it still fails: ${appStep}`,
      "Return to this room and retry.",
    ],
  };
}

function android(name: string, key: Capability, label: string): Recovery {
  const site =
    name === "Chrome"
      ? `In Chrome, tap the site controls beside the address → Permissions → ${label} → Allow.`
      : name === "Samsung Internet"
        ? `In Samsung Internet, open Menu → Settings → Sites and downloads → Site permissions. Check ${label} for this site.`
        : `In ${name}, open the controls beside the address and check ${label} in this site's permissions, if offered.`;
  return {
    steps: [
      site,
      ...(key === "motion"
        ? []
        : [
            `If it still fails, open Android Settings → Apps → ${name} → Permissions → ${label} and allow it while using the app.`,
          ]),
      "Return to this room and retry.",
    ],
  };
}

function noReading(key: Capability, ua: string): Recovery {
  if (key === "motion")
    return {
      steps: [
        "Hold the phone upright and tilt it slightly.",
        "If nothing moves, tap the motion button again.",
      ],
    };
  const setting = /iPhone|iPad|iPod/i.test(ua)
    ? "Settings → Privacy & Security → Location Services"
    : /Android/i.test(ua)
      ? "Settings → Location"
      : "your system’s Location settings";
  return {
    steps: [
      `Check that Location Services is on in ${setting}.`,
      "Move near a window or outdoors if you can, then retry.",
    ],
  };
}

const permissionLabel = {
  location: "Location",
  camera: "Camera",
  motion: "Motion sensors",
  microphone: "Microphone",
};

function embeddedRecovery(label: string, context: BrowserContext): Recovery | undefined {
  if (context.installed) return undefined;
  const app =
    embeddedLocationApp(context.ua) ?? (googleApp.test(context.ua) ? "the Google app" : undefined);
  if (!app) return undefined;
  return {
    copyRoom: true,
    steps: [
      `This link opened inside ${app}. Use its menu to open this room in your browser, or copy the link and paste it there.`,
      `In your browser, retry and allow ${label.toLowerCase()} when asked.`,
    ],
  };
}

function blockedRecovery(key: Capability, label: string, context: BrowserContext): Recovery {
  const { ua, mobile, installed = false } = context;
  const name = browserTokens.find(([pattern]) => pattern.test(ua))?.[1] ?? "your browser";
  if (mobile && /iPhone|iPad|iPod|Macintosh/i.test(ua))
    return appleMobile(name, ua, installed, key, label);
  if (/Android/i.test(ua)) return android(name, key, label);
  return desktop(name, key, label);
}

export function permissionRecovery(
  key: Capability,
  issue: PermissionIssue,
  context: BrowserContext,
): Recovery {
  const label = permissionLabel[key];
  switch (issue) {
    case "https":
      return { steps: ["Open the HTTPS version of this same room, then retry."] };
    case "busy":
      return {
        steps: [`Close any other app or tab using the ${label.toLowerCase()}, then retry.`],
      };
    case "no-camera":
      return {
        steps: [`Make sure a ${label.toLowerCase()} is connected and enabled, then retry.`],
      };
    case "no-reading":
      return noReading(key, context.ua);
    default:
      return deniedOrUnavailable(key, label, issue, context);
  }
}

function deniedOrUnavailable(
  key: Capability,
  label: string,
  issue: "denied" | "unsupported" | "no-response",
  context: BrowserContext,
): Recovery {
  const embedded = embeddedRecovery(label, context);
  if (embedded) return embedded;
  if (issue === "no-response")
    return {
      steps: ["Keep this room open and retry. If the browser asks for location, tap Allow."],
    };
  if (issue === "unsupported")
    return {
      steps: [
        `This browser doesn’t provide ${label.toLowerCase()} to the game. Open this same link in an up-to-date browser.`,
      ],
      copyRoom: true,
    };
  return blockedRecovery(key, label, context);
}

export function activePermissionRecovery(key: Capability, issue: PermissionIssue): Recovery {
  return permissionRecovery(key, window.isSecureContext ? issue : "https", {
    ua: navigator.userAgent,
    mobile:
      /Mobile|iPhone|iPad|Android/i.test(navigator.userAgent) ||
      (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1),
    installed:
      matchMedia("(display-mode: standalone)").matches ||
      Reflect.get(navigator, "standalone") === true,
  });
}

export function cameraPermissionIssue(error: unknown): PermissionIssue {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "no-camera";
  if (name === "NotReadableError" || name === "AbortError") return "busy";
  return "unsupported";
}
