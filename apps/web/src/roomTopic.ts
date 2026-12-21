/** MQTT topic for a room; production hosts share a scope, while other deployments stay separate. */
import { sharedDeploymentScope } from "./deploymentScope";
import { digestSha256 } from "./sha256";

export async function roomTopic(code: string, origin: string): Promise<string> {
  const digest = await digestSha256(new TextEncoder().encode(sharedDeploymentScope(origin)));
  const scope = Array.from(digest.slice(0, 6), (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
  // "room2": the event-log protocol; it must never share a topic with the old host protocol.
  return "gopher-room2-" + scope + "-" + code;
}
