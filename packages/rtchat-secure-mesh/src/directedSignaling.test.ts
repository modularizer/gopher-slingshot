/** Preserve RTChat envelopes while keeping SDP and link-specific ICE off the room broadcast. */
import { expect, it, vi } from "vitest";
import { attachDirectedRtchatSignaling, type DirectedRtchatClient } from "./index";

it("routes ICE by its native candidate getter to exactly one target", async () => {
  const broadcast = vi.fn();
  const unwrapped = vi.fn();
  const sent = vi.fn();
  const subscribe = vi.fn((_topic: string, done: () => void) => {
    done();
  });
  let joined: (() => void) | undefined;
  const client: DirectedRtchatClient = {
    name: "alice",
    topic: "room",
    rtcConnections: {
      bob: {
        peerConnection: { localDescription: { sdp: "a=ice-ufrag:bob-unique\r\n" } },
      },
      carol: {
        peerConnection: {
          localDescription: { sdp: "a=ice-ufrag:carol-unique\r\n" },
        },
      },
    },
    client: { publish: sent, subscribe },
    _onMQTTMessage: unwrapped,
    postPubliclyToMQTTServer: broadcast,
    on(_event, cb) {
      joined = cb;
    },
  };
  const plugin = attachDirectedRtchatSignaling(
    client,
    (seat) => seat === "bob" || seat === "carol",
  );
  joined?.();
  await plugin.ready;
  class Candidate {
    get usernameFragment() {
      return "carol-unique";
    }
    toJSON() {
      return { candidate: "candidate text", usernameFragment: this.usernameFragment };
    }
  }
  client.postPubliclyToMQTTServer("RTCIceCandidate", new Candidate());
  client.postPubliclyToMQTTServer("RTCOffer", { offer: { target: "bob" } });
  client.postPubliclyToMQTTServer("connect", {});
  expect(sent.mock.calls.map((call) => String(call[0]))).toEqual([
    "room/direct-v1/carol",
    "room/direct-v1/bob",
  ]);
  expect(broadcast).toHaveBeenCalledExactlyOnceWith("connect", {});
  const reply = new Uint8Array([1, 2, 3]);
  client._onMQTTMessage("room/direct-v1/alice", reply);
  expect(unwrapped).toHaveBeenCalledExactlyOnceWith("room", reply);
});
