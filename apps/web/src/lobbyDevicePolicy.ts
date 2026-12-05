/** Permission gates apply only to games with device-dependent launch origins. */
export function usesDeviceOrigin(originSet: string): boolean {
  return originSet === "me" || originSet === "each";
}

export function mobileCameraDevice(userAgent: string, touchPoints: number): boolean {
  return (
    touchPoints > 0 &&
    (/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ||
      (/Macintosh/i.test(userAgent) && touchPoints > 1))
  );
}
