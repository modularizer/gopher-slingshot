/** SHA-256 that works without Web Crypto, which browsers withhold on plain-HTTP pages (LAN hosts). */
const primes: number[] = [];
for (let n = 2; primes.length < 64; n++) {
  if (primes.every((p) => n % p !== 0)) primes.push(n);
}
const fraction = (value: number): number => Math.floor((value % 1) * 2 ** 32) >>> 0;
const roundConstants = primes.map((p) => fraction(Math.cbrt(p)));
const initialState = primes.slice(0, 8).map((p) => fraction(Math.sqrt(p)));

/** Typed-array read that is a number by construction (all indexes below are in range). */
const at = (values: ArrayLike<number>, index: number): number => values[index] as number;
const rotr = (x: number, n: number): number => (x >>> n) | (x << (32 - n));

function schedule(w: Uint32Array): void {
  for (let i = 16; i < 64; i++) {
    const a = at(w, i - 15);
    const b = at(w, i - 2);
    const s0 = rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3);
    const s1 = rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10);
    w[i] = at(w, i - 16) + s0 + at(w, i - 7) + s1;
  }
}

function compress(h: Uint32Array, w: Uint32Array): void {
  schedule(w);
  const v = Array.from(h);
  for (let i = 0; i < 64; i++) {
    const [a, b, c, d, e, f, g, hh] = v as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const choose = (e & f) ^ (~e & g);
    const majority = (a & b) ^ (a & c) ^ (b & c);
    const t1 =
      hh + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + choose + at(roundConstants, i) + at(w, i);
    const t2 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + majority;
    v.splice(0, 8, (t1 + t2) | 0, a, b, c, (d + t1) | 0, e, f, g);
  }
  v.forEach((value, i) => {
    h[i] = at(h, i) + value;
  });
}

export function sha256(data: Uint8Array): Uint8Array {
  const h = Uint32Array.from(initialState);
  const padded = new Uint8Array(Math.ceil((data.length + 9) / 64) * 64);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor((data.length * 8) / 2 ** 32));
  view.setUint32(padded.length - 4, (data.length * 8) >>> 0);
  const w = new Uint32Array(64);
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4);
    compress(h, w);
  }
  const out = new Uint8Array(32);
  const result = new DataView(out.buffer);
  h.forEach((value, i) => {
    result.setUint32(i * 4, value);
  });
  return out;
}

/** Web Crypto when the page is a secure context, otherwise the plain implementation. */
export async function digestSha256(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  // `subtle` is typed as always present but is undefined on insecure origins.
  const subtle: SubtleCrypto | undefined = (globalThis.crypto as Crypto | undefined)?.subtle;
  if (subtle) return new Uint8Array(await subtle.digest("SHA-256", data));
  return sha256(data);
}
