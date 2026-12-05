/** Controller messages require the invited link, expected peer, and bounded game input. */
import { describe, expect, it } from "vitest";
import {
  controllerKeys,
  controllerName,
  newControllerToken,
  signControllerMessage,
  verifyControllerMessage,
} from "./phoneControllerWire";

const id = "abcd1234abcd1234";
const input = {
  kind: "aim" as const,
  heading: 187,
  elevation: -33,
  power: 80,
  fire: true,
};

describe("private phone controller channel", () => {
  it("derives a separate hashed topic and validates authentic input", async () => {
    const token = newControllerToken();
    const { key, topic } = await controllerKeys(token);
    const packet = await signControllerMessage(key, "phone", id, 1, input);
    expect(topic).toMatch(/^gopher-controller-[a-f0-9]{32}$/);
    expect(topic).not.toContain(token);
    expect(packet).not.toContain(token);
    await expect(
      verifyControllerMessage(key, "phone", packet, controllerName("phone", id)),
    ).resolves.toEqual({ id, n: 1, message: input });
  });

  it("rejects different invitations, tampered input and mismatched roles", async () => {
    const { key } = await controllerKeys(newControllerToken());
    const wrong = await controllerKeys(newControllerToken());
    const packet = await signControllerMessage(key, "phone", id, 4, input);
    const name = controllerName("phone", id);
    await expect(
      verifyControllerMessage(wrong.key, "phone", packet, name),
    ).resolves.toBeUndefined();
    await expect(
      verifyControllerMessage(key, "phone", packet.replace("187", "188"), name),
    ).resolves.toBeUndefined();
    await expect(verifyControllerMessage(key, "screen", packet, name)).resolves.toBeUndefined();
    await expect(verifyControllerMessage(key, "phone", packet, "invalid")).resolves.toBeUndefined();
    const outside = await signControllerMessage(key, "phone", id, 4, {
      ...input,
      power: 101,
    });
    await expect(verifyControllerMessage(key, "phone", outside, name)).resolves.toBeUndefined();
  });
});
