/** Privacy and transport controls for the anonymous, live-only counter stream. */
import { readFileSync } from "node:fs";
import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { readTelemetryPacket, telemetryKeys } from "./telemetryEvents";
import {
  addTelemetryCount,
  emptyTelemetryTotals,
  maxTelemetryCount,
  readTelemetryTotals,
} from "./telemetryTotals";
import {
  bindTelemetryPublisher,
  bindTelemetryListener,
  telemetryTopic,
  type TelemetryConnection,
} from "./telemetryTransport";

vi.mock("../onlinePresence", () => ({ loadMqtt: vi.fn() }));
const packet = (name: string): Uint8Array => new TextEncoder().encode(name);

class FakeConnection extends EventEmitter implements TelemetryConnection {
  subscribe = vi.fn<(_: string, callback: (error?: Error | null) => void) => void>();
  publish = vi.fn();
  end = vi.fn();

  connect(): void {
    this.emit("connect");
  }

  acknowledge(error?: Error): void {
    this.subscribe.mock.calls.at(-1)?.[1](error);
  }
}

describe("anonymous telemetry", () => {
  it("keeps browser and SQLite collector allowlists exactly in sync", async () => {
    // Load the collector allowlist source without requiring Node's SQLite in the web test runtime.
    const source = readFileSync(
      new URL("../../../../scripts/telemetry-collector/store.mjs", import.meta.url),
      "utf8",
    );
    const declarations = source.slice(
      source.indexOf("const knownScreens"),
      source.indexOf("export function cleanTotals"),
    );
    const { knownEvents } = (await import(
      /* @vite-ignore */ "data:text/javascript," + encodeURIComponent(declarations)
    )) as { knownEvents: Set<string> };
    expect([...knownEvents].sort()).toEqual([...telemetryKeys].sort());
  });

  it("round-trips only exact, allowlisted keys, with no additional fields", () => {
    for (const key of telemetryKeys) expect(readTelemetryPacket(packet(key))).toBe(key);
    for (const secret of [
      '{"key":"screen.home","room":"private"}',
      "screen.home?lat=45",
      "screen.home\n",
      "\ufeffscreen.home",
      "https://example.test?name=Sam",
      "room.UNKNOWN",
      "round.11.reached",
      "costume.private-player",
      "feature.private-report",
      "__proto__",
      "Z".repeat(50_000),
    ])
      expect(readTelemetryPacket(packet(secret))).toBeUndefined();
  });

  it("reads only known counters and saturates safely", () => {
    const totals = readTelemetryTotals({
      "screen.home": 4,
      "screen.aim": -1,
      "room.joined": 1.5,
      "round.fired": Infinity,
      "round.completed": maxTelemetryCount + 1,
      "match.completed": "8",
      "error.runtime": 0,
      "some-private-room": 88,
    });
    expect(Object.keys(totals)).toEqual(Object.keys(emptyTelemetryTotals()));
    expect(totals).toMatchObject({
      "screen.home": 4,
      "screen.aim": 0,
      "room.joined": 0,
      "round.fired": 0,
      "round.completed": maxTelemetryCount,
      "match.completed": 0,
      "error.runtime": 0,
    });
    expect(addTelemetryCount(totals, "screen.home")["screen.home"]).toBe(5);
    expect(addTelemetryCount(totals, "round.completed")).toBe(totals);
  });

  it("names a dedicated topic per deployment, not per room or client", async () => {
    const site = await telemetryTopic("https://example.test/gopher/");
    expect(site).toMatch(/^gopher-telemetry-v1-[a-f0-9]{24}$/);
    expect(await telemetryTopic("https://example.test/other/")).not.toBe(site);
    expect(await telemetryTopic("https://example.test/gopher/")).toBe(site);
  });

  it("publishes no history, validates even untyped calls, and skips disconnected sends", () => {
    const connection = new FakeConnection();
    const controller = new AbortController();
    const status = vi.fn();
    const send = bindTelemetryPublisher(connection, "telemetry", controller.signal, status);
    send("screen.home");
    expect(connection.publish).not.toHaveBeenCalled();
    connection.connect();
    send("room.joined");
    send("screen.home?room=secret" as never);
    expect(connection.publish).toHaveBeenCalledExactlyOnceWith("telemetry", "room.joined", {
      qos: 0,
      retain: false,
    });
    connection.emit("close");
    send("screen.aim");
    connection.connect();
    controller.abort();
    send("match.completed");
    expect(connection.publish).toHaveBeenCalledTimes(1);
    expect(status.mock.calls).toEqual([[true], [false], [true]]);
  });

  it("accepts only current-topic, live, nonretained counters after subscription", () => {
    const connection = new FakeConnection();
    const controller = new AbortController();
    const count = vi.fn();
    const status = vi.fn();
    bindTelemetryListener(connection, "telemetry", controller.signal, count, status);
    connection.connect();
    connection.emit("message", "telemetry", packet("room.joined"));
    expect(count).not.toHaveBeenCalled();
    connection.acknowledge();
    connection.emit("message", "other-topic", packet("room.joined"));
    connection.emit("message", "telemetry", packet("room.joined"), { retain: true });
    connection.emit("message", "telemetry", packet("round.fired?key=private"));
    connection.emit("message", "telemetry", packet("round.fired"));
    expect(count.mock.calls).toEqual([["round.fired"]]);
    connection.emit("close");
    connection.connect();
    connection.acknowledge(new Error("failed"));
    connection.emit("message", "telemetry", packet("round.completed"));
    expect(status.mock.calls).toEqual([[true], [false], [false]]);
    expect(count).toHaveBeenCalledTimes(1);
  });
});
