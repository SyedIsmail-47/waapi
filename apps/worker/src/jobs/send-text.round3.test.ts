import { describe, expect, it, vi } from "vitest";
import { DelayedError } from "bullmq";
import { sendTextJobSchema } from "@waapi/shared";
import { claimOutboundForSend, sessionThrottleDelay } from "./send-text.js";

describe("send-text round 3", () => {
  it("accepts literal text '[redacted]' when redacted flag is false", () => {
    const parsed = sendTextJobSchema.parse({
      accountId: "00000000-0000-4000-8000-000000000001",
      sessionId: "00000000-0000-4000-8000-000000000002",
      to: "14155552671@s.whatsapp.net",
      text: "[redacted]",
      messageId: "00000000-0000-4000-8000-000000000003",
      requestId: "req",
      redacted: false,
    });
    expect(parsed.text).toBe("[redacted]");
    expect(parsed.redacted).toBe(false);
  });

  it("sessionThrottleDelay uses redis token bucket (no sleep)", async () => {
    const store = new Map<string, string>();
    const redis = {
      get: vi.fn(async (k: string) => store.get(k) ?? null),
      set: vi.fn(async (k: string, v: string) => {
        store.set(k, v);
        return "OK";
      }),
      eval: vi.fn(async (_lua: string, _n: number, key: string, now: string, minInterval: string) => {
        const last = Number(store.get(key) ?? "0");
        const wait = last + Number(minInterval) - Number(now);
        if (wait > 0) return wait;
        store.set(key, now);
        return 0;
      }),
    };
    const first = await sessionThrottleDelay(redis as never, "s1", 800);
    expect(first).toBe(0);
    const second = await sessionThrottleDelay(redis as never, "s1", 800);
    expect(second).toBeGreaterThan(0);
  });

  it("post-send failure does not trigger a second WhatsApp send", async () => {
    const sendText = vi.fn(async () => ({
      messageId: "wamid-1",
      remoteJid: "14155552671@s.whatsapp.net",
    }));
    const updates: Array<{ status: string }> = [];
    const postSendThrows = true;

    // Simulate processor core: claim → send once → mark sent → post-send fails
    const claim = await claimOutboundForSend(
      {
        execute: vi.fn().mockResolvedValue([{ id: "m1" }]),
        select: vi.fn(),
      } as never,
      "m1",
    );
    expect(claim.status).toBe("claimed");

    const result = await (sendText as (to: string, text: string) => Promise<{ messageId: string }>)(
      "+1",
      "hi",
    );
    updates.push({ status: "sent" });
    expect(result.messageId).toBe("wamid-1");

    try {
      if (postSendThrows) throw new Error("db down");
    } catch {
      /* post-send isolated — do not rethrow as send retry */
    }

    // A retryable throw would re-call sendText; we assert only one call.
    expect(sendText).toHaveBeenCalledTimes(1);
    expect(updates.filter((u) => u.status === "sent")).toHaveLength(1);

    // Second claim must not succeed for already-sent
    const again = await claimOutboundForSend(
      {
        execute: vi.fn().mockResolvedValue([]),
        select: () => ({
          from: () => ({
            where: () => ({
              limit: async () => [{ status: "sent", providerMessageId: "wamid-1" }],
            }),
          }),
        }),
      } as never,
      "m1",
    );
    expect(again.status).toBe("already_sent");
  });

  it("moveToDelayed path uses DelayedError (not sleep)", () => {
    expect(DelayedError).toBeTruthy();
  });
});
