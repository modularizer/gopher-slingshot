/** Communication telemetry exposes fixed counts and duration only, with no payload argument. */
import { expect, it, vi } from "vitest";
import { noteChatSent, VoiceUsage } from "./commsTelemetry";

const privateSink = vi.hoisted(() => ({ count: vi.fn(), duration: vi.fn() }));
vi.mock("./privateHistory", () => ({
  sendPrivateHistoryEvent: privateSink.count,
  capturePrivateMeasurements: () => privateSink.duration,
}));

it("counts sends, joins, and only the time actually spent with other voice members", () => {
  noteChatSent(false);
  noteChatSent(true);
  const usage = new VoiceUsage();
  usage.invite();
  usage.join();
  usage.observe(1, 600);
  usage.observe(2, 1000);
  usage.observe(3, 1400);
  usage.observe(5, 1600);
  usage.observe(1, 4200);
  usage.leave(8000);
  expect(privateSink.count.mock.calls).toEqual([
    ["comms.message-sent"],
    ["comms.message-sent"],
    ["comms.photo-sent"],
    ["comms.voice-invited"],
    ["comms.voice-joined"],
    ["comms.voice-group"],
    ["comms.voice-size.4-5"],
  ]);
  expect(privateSink.duration.mock.calls).toEqual([
    ["duration.comms.voice", { elapsedMs: 3200, visibleMs: 0 }],
  ]);
});
