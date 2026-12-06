/** Test-only relay: multiple Playwright profiles share real app room messages without public MQTT. */
const sdk = `
export const RTCConfig = { getDefaults() { return { mqtt: { broker: "ws://127.0.0.1" } }; } };
export class MQTTLoader {
  async load() {
    return { connect() {
      const handlers = {};
      const timer = setTimeout(() => handlers.connect?.(), 350);
      return {
        on(name, handle) { handlers[name] = handle; },
        subscribe(_topic, ready) { ready(); },
        publish(topic, packet) {
          if (topic.startsWith("gopher-telemetry-v1-")) (window.__telemetry ??= []).push(packet);
        },
        end() { clearTimeout(timer); },
      };
    } };
  }
}
export class MQTTRTCClient {
  handlers = new Map();
  constructor(config) {
    const relay = new URL("onboarding-test-relay", location.origin + "/");
    relay.protocol = relay.protocol === "https:" ? "wss:" : "ws:";
    relay.searchParams.set("topic", config.topic.room);
    relay.searchParams.set("name", config.name);
    this.socket = new WebSocket(relay);
    this.socket.onopen = () => {
      this.handlers.get("mqttconnected")?.();
      this.handlers.get("connectedtopeer")?.();
    };
    this.socket.onmessage = ({data}) => {
      const frame = JSON.parse(data);
      this.handlers.get("chat")?.(frame.body, frame.sender);
    };
  }
  on(event, handler) { this.handlers.set(event, handler); }
  sendRTCChat(body) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(body);
  }
  disconnect() { this.socket.close(); }
}
`;

export async function useOnboardingRelay(contexts) {
  const peers = new Map();
  for (const context of contexts) {
    await context.route("**/vendor/rtchat.esm.min.js", (route) =>
      route.fulfill({ body: sdk, contentType: "application/javascript" }),
    );
    await context.routeWebSocket(/\/onboarding-test-relay\?/, (socket) => {
      const address = new URL(socket.url());
      const topic = address.searchParams.get("topic");
      const sender = address.searchParams.get("name");
      peers.set(socket, topic);
      socket.onClose(() => {
        peers.delete(socket);
      });
      socket.onMessage((body) => {
        for (const [other, room] of peers) {
          if (other !== socket && room === topic) other.send(JSON.stringify({ sender, body }));
        }
      });
    });
  }
}
