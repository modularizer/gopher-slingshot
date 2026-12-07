/** Tests for the receiver gate and the distinction between a response and verified storage. */
import { describe, expect, it, vi } from "vitest";
import {
  feedbackCapabilities,
  maxFeedbackImageBytes,
  parseFeedbackPrefix,
  saveFeedback,
  type FeedbackReport,
} from "./feedbackReceiver";

// These cases exercise the legacy HTTP fixture, irrespective of the published owner key.
vi.mock("./ownerEnvelope", () => ({
  pinnedOwnerConfigured: false,
  ownerKey: () => Promise.resolve(undefined),
}));

const prefix = "https://feedback.example.test/feedback";
const sample: FeedbackReport = {
  id: "5333f369-961e-4079-9bb4-057c6f467e95",
  category: "bug",
  summary: "Launch button not visible",
  description: "",
};
const answer = (value: unknown, status = 200) => Response.json(value, { status });

describe("configured private feedback receiver", () => {
  it("accepts an absolute HTTPS prefix and permits HTTP loopback only in development", () => {
    expect(parseFeedbackPrefix(prefix + "/", false)).toBe(prefix);
    expect(parseFeedbackPrefix("http://localhost:8788/feedback", true)).toBe(
      "http://localhost:8788/feedback",
    );
    expect(parseFeedbackPrefix("http://[::1]:8788/feedback", true)).toBe(
      "http://[::1]:8788/feedback",
    );
    for (const invalid of [
      undefined,
      "",
      "/feedback",
      "//www.test/feedback",
      "https://user@www.test/feedback",
      "https://www.test/feedback?q=1",
      "https://www.test/feedback#",
      "http://localhost:8788/feedback",
      "ftp://www.test/feedback",
    ])
      expect(parseFeedbackPrefix(invalid, false)).toBeUndefined();
    expect(parseFeedbackPrefix("http://not-local.test/feedback", true)).toBeUndefined();
  });

  it("only enables feedback after a valid storage capability", async () => {
    const fetcher = vi.fn<typeof fetch>();
    expect(await feedbackCapabilities(undefined, false, fetcher)).toBeUndefined();
    expect(fetcher).not.toHaveBeenCalled();
    fetcher.mockRejectedValueOnce(new TypeError("offline"));
    expect(await feedbackCapabilities(prefix, false, fetcher)).toBeUndefined();
    fetcher.mockResolvedValueOnce(answer({ feedback: false, version: 1, maxImageBytes: 2000 }));
    expect(await feedbackCapabilities(prefix, false, fetcher)).toBeUndefined();
    fetcher.mockResolvedValueOnce(answer({ feedback: true, version: 1, maxImageBytes: "2000" }));
    expect(await feedbackCapabilities(prefix, false, fetcher)).toBeUndefined();
    fetcher.mockResolvedValueOnce(answer({ feedback: true, version: 2, maxImageBytes: 2000 }));
    expect(await feedbackCapabilities(prefix, false, fetcher)).toBeUndefined();
    fetcher.mockResolvedValueOnce(answer({ feedback: true, version: 1, maxImageBytes: 2000 }, 503));
    expect(await feedbackCapabilities(prefix, false, fetcher)).toBeUndefined();
    fetcher.mockResolvedValueOnce(
      answer({ feedback: true, version: 1, maxImageBytes: maxFeedbackImageBytes * 2 }),
    );
    expect(await feedbackCapabilities(prefix, false, fetcher)).toEqual({
      prefix,
      maxImageBytes: maxFeedbackImageBytes,
    });
    expect(fetcher).toHaveBeenLastCalledWith(
      prefix + "/capabilities",
      expect.objectContaining({
        method: "GET",
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        referrerPolicy: "no-referrer",
      }),
    );
  });

  it("only accepts matching successful receipts and serializes the same report on retry", async () => {
    const receiver = { prefix, maxImageBytes: 1024 };
    const fetcher = vi.fn<typeof fetch>();
    fetcher
      .mockResolvedValueOnce(answer({ saved: true, id: "wrong" }))
      .mockResolvedValueOnce(answer({ saved: true, id: sample.id }, 503))
      .mockResolvedValueOnce(answer({ accepted: true, id: sample.id }, 201))
      .mockResolvedValueOnce(new Response("<html>OK</html>", { status: 200 }))
      .mockResolvedValueOnce(answer({ saved: true, id: sample.id, pending: true }, 201))
      .mockResolvedValueOnce(answer({ saved: true, id: sample.id }, 201));
    for (let i = 0; i < 5; i += 1)
      expect(await saveFeedback(receiver, sample, fetcher)).toBe(false);
    expect(await saveFeedback(receiver, sample, fetcher)).toBe(true);
    expect(fetcher.mock.calls.every((call) => call[1]?.body === JSON.stringify(sample))).toBe(true);
    expect(fetcher).toHaveBeenLastCalledWith(
      prefix + "/reports",
      expect.objectContaining({
        method: "POST",
        credentials: "omit",
        referrerPolicy: "no-referrer",
      }),
    );
  });
});
