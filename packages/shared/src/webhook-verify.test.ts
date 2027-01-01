import { describe, expect, it } from "vitest";
import {
  signWebhookPayload,
  verifyWebhookDelivery,
  WEBHOOK_MAX_SKEW_SECONDS,
} from "./webhook-verify.js";

describe("verifyWebhookDelivery", () => {
  const secret = "webhook-secret-16xx";
  const body = '{"type":"webhook.test"}';
  const now = 1_800_000_000;

  it("accepts a fresh HMAC signature", () => {
    const signature = signWebhookPayload(secret, now, body);
    expect(
      verifyWebhookDelivery({ secret, timestamp: now, body, signature, nowSeconds: now }),
    ).toBe(true);
    expect(
      verifyWebhookDelivery({
        secret,
        timestamp: now,
        body,
        signature: `sha256=${signature}`,
        nowSeconds: now,
      }),
    ).toBe(true);
  });

  it("rejects timestamps outside the replay window", () => {
    const timestamp = now - WEBHOOK_MAX_SKEW_SECONDS - 1;
    const signature = signWebhookPayload(secret, timestamp, body);
    expect(
      verifyWebhookDelivery({ secret, timestamp, body, signature, nowSeconds: now }),
    ).toBe(false);
  });
});
