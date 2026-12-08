/** Explicit startup handshake; legacy aim-guide requests still receive only their result. */
export type FlightWorkerProbe = { kind: "wait-for-ready" };
export type FlightWorkerReady = { kind: "ready" };
