/** Check enabled media containers by bytes, not filenames; never decode media during validation. */
const riff = 0x52494646;
function png(data: DataView): boolean {
  return (
    data.byteLength >= 33 &&
    data.getUint32(0) === 0x89504e47 &&
    data.getUint32(4) === 0x0d0a1a0a &&
    data.getUint32(12) === 0x49484452 &&
    dimension(data.getUint32(16)) &&
    dimension(data.getUint32(20))
  );
}
function dimension(value: number): boolean {
  return value > 0 && value <= 2048;
}
function webp(data: DataView): boolean {
  if (
    data.byteLength < 30 ||
    data.getUint32(0) !== riff ||
    data.getUint32(8) !== 0x57454250 ||
    data.getUint32(4, true) !== data.byteLength - 8
  )
    return false;
  const kind = data.getUint32(12);
  if (kind === 0x56503858) return webpExtended(data);
  if (kind === 0x56503820) return webpLossy(data);
  return kind === 0x5650384c && webpLossless(data);
}
function webpExtended(data: DataView): boolean {
  // Extended WebP: no animated thumbnail, and a bounded canvas size.
  const axis = (at: number) =>
    1 + data.getUint8(at) + 256 * data.getUint8(at + 1) + 65536 * data.getUint8(at + 2);
  return (data.getUint8(20) & 2) === 0 && dimension(axis(24)) && dimension(axis(27));
}
function webpLossy(data: DataView): boolean {
  return (
    data.getUint8(23) === 0x9d &&
    data.getUint16(24) === 0x012a &&
    dimension(data.getUint16(26, true) & 0x3fff) &&
    dimension(data.getUint16(28, true) & 0x3fff)
  );
}
function webpLossless(data: DataView): boolean {
  const size = data.getUint32(21, true);
  return (
    data.getUint8(20) === 0x2f &&
    dimension(1 + (size & 0x3fff)) &&
    dimension(1 + ((size >>> 14) & 0x3fff))
  );
}
function mp3(data: DataView): boolean {
  if (data.byteLength < 4) return false;
  return (data.getUint16(0) & 0xffe0) === 0xffe0 || data.getUint32(0) >>> 8 === 0x494433;
}
export function checkPackMedia(path: string, bytes: ArrayBuffer): void {
  const data = new DataView(bytes);
  const checks = {
    png,
    webp,
    mp3,
    ogg: (d: DataView) =>
      d.byteLength >= 27 && d.getUint32(0) === 0x4f676753 && d.getUint8(4) === 0,
  };
  const ext = path.slice(path.lastIndexOf(".") + 1);
  const rule = Object.entries(checks).find(([name]) => name === ext)?.[1];
  if (!rule?.(data)) throw Error("Invalid or unsupported media: " + path);
}
