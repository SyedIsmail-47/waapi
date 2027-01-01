import { createHmac, timingSafeEqual } from "node:crypto";

export const WEBHOOK_MAX_SKEW_SECONDS = 300;

export function signWebhookPayload(secret: string, timestamp: number, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

export function verifyWebhookDelivery(input: {
  secret: string;
  timestamp: number;
  body: string;
  signature: string;
  nowSeconds?: number;
  maxSkewSeconds?: number;
}): boolean {
  const now = input.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxSkew = input.maxSkewSeconds ?? WEBHOOK_MAX_SKEW_SECONDS;
  if (!Number.isFinite(input.timestamp) || Math.abs(now - input.timestamp) > maxSkew) {
    return false;
  }
  const supplied = input.signature.startsWith("sha256=")
    ? input.signature.slice(7)
    : input.signature;
  if (!/^[0-9a-f]{64}$/i.test(supplied)) return false;
  const expected = signWebhookPayload(input.secret, input.timestamp, input.body);
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(supplied, "hex"));
}
