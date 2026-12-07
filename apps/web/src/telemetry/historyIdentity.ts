/** Shared, coarse install profile for the game and the independent boot reporter. */
import { privateInstallArea } from "./installArea";
import { activityCountry } from "../activityCountry";
import { privateBrowserProfile } from "./privateBrowserProfile";

export const deviceKey = "gopher-private-history-install-v1";

export function privateInstallId(): string {
  const existing = localStorage.getItem(deviceKey) ?? "";
  if (/^[a-f\d-]{36}$/.test(existing)) return existing;
  const id = crypto.randomUUID();
  localStorage.setItem(deviceKey, id);
  return id;
}

export function privateHistoryProfile(build?: string): ReturnType<typeof privateBrowserProfile> & {
  build: string;
  country: string;
  usArea?: string;
  form: "installed" | "tab";
} {
  const version =
    build ?? document.querySelector<HTMLMetaElement>('meta[name="gopher-build-revision"]')?.content;
  const usArea = privateInstallArea();
  return {
    ...privateBrowserProfile(navigator.userAgent, navigator.maxTouchPoints),
    build: version && /^[a-f0-9]{7,64}$/.test(version) ? version : "",
    country: usArea ? "US" : activityCountry(),
    ...(usArea ? { usArea } : {}),
    form:
      matchMedia("(display-mode: standalone)").matches ||
      Reflect.get(navigator, "standalone") === true
        ? "installed"
        : "tab",
  };
}
