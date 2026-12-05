/** The subset of the upstream QR encoder used for room invitations. */
interface QrCode {
  addData(data: string): void;
  make(): void;
  createDataURL(cellSize: number, margin: number): string;
}
declare function qrcode(version: 0, protection: "M"): QrCode;
export default qrcode;
