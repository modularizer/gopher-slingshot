/** Environment overrides for multiplayer signalling and ICE configuration. */
import { describe, expect, it, vi } from "vitest";
import { signalingConfig } from "./signalingConfig";

describe("signalingConfig", () => {
  it("keeps RTChat's defaults when nothing is set", () => {
    expect(signalingConfig({})).toEqual({});
    expect(signalingConfig({ VITE_MQTT_BROKER: "  ", VITE_ICE_SERVERS: "" })).toEqual({});
  });

  it("uses a secure broker with its credentials", () => {
    expect(
      signalingConfig({
        VITE_MQTT_BROKER: "wss://signal.example.com/mqtt",
        VITE_MQTT_USERNAME: "game",
        VITE_MQTT_PASSWORD: "pw",
      }),
    ).toEqual({
      mqtt: { broker: "wss://signal.example.com/mqtt", username: "game", password: "pw" },
    });
  });

  it("allows an unencrypted broker only on localhost, and says why others are ignored", () => {
    const warn = vi.fn();
    expect(signalingConfig({ VITE_MQTT_BROKER: "ws://localhost:9001" }, warn).mqtt?.broker).toBe(
      "ws://localhost:9001/",
    );
    expect(signalingConfig({ VITE_MQTT_BROKER: "ws://example.com" }, warn)).toEqual({});
    expect(signalingConfig({ VITE_MQTT_BROKER: "not a url" }, warn)).toEqual({});
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("accepts STUN and TURN servers and rejects anything else", () => {
    const warn = vi.fn();
    const turn = [
      { urls: "stun:stun.example.com:3478" },
      { urls: ["turn:turn.example.com:3478?transport=udp"], username: "u", credential: "c" },
    ];
    expect(signalingConfig({ VITE_ICE_SERVERS: JSON.stringify(turn) }, warn).webrtc).toEqual({
      iceServers: turn,
    });
    for (const bad of ["{", "[]", '[{"urls":"http://x"}]', '[{"url":"stun:x"}]'])
      expect(signalingConfig({ VITE_ICE_SERVERS: bad }, warn)).toEqual({});
    expect(warn).toHaveBeenCalledTimes(4);
  });
});
