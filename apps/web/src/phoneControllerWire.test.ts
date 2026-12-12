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
  it("authenticates the paired launch privacy choice and remains compatible with older phones", async () => {
    const { key } = await controllerKeys(newControllerToken());
    const wrong = await controllerKeys(newControllerToken());
    const name = controllerName("phone", id);
    const origin = { kind: "origin" as const, originId: "geo:gps:44.06000:-121.31000:1110.0" };
    const verify = async (choice: typeof origin) => {
      const packet = await signControllerMessage(key, "phone", id, 5, choice);
      await expect(
        verifyControllerMessage(wrong.key, "phone", packet, name),
      ).resolves.toBeUndefined();
      return verifyControllerMessage(key, "phone", packet, name);
    };
    await expect(verify(origin)).resolves.toEqual({ id, n: 5, message: origin });
    for (const launchPrivacy of ["nearby", "different-city"] as const) {
      const message = { ...origin, launchPrivacy };
      await expect(verify(message)).resolves.toEqual({ id, n: 5, message });
    }
    for (const launchPrivacy of ["exact", null, { id: "nearby" }]) {
      const message = { ...origin, launchPrivacy };
      await expect(verify(message)).resolves.toBeUndefined();
    }
  });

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
