import { signWebhookPayload, verifyWebhookDelivery } from "@waapi/shared";

export function signPayload(secret: string, timestamp: number, body: string): string {
  return signWebhookPayload(secret, timestamp, body);
}

export const signWebhook = signPayload;

export function verifySignature(
  secret: string,
  timestamp: number,
  body: string,
  signature: string,
): boolean {
  return verifyWebhookDelivery({ secret, timestamp, body, signature });
}
