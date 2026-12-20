import { describe, expect, it } from "vitest";
import { decodeKey32 } from "./payload-crypto.js";
import { decryptQrCache, encryptQrCache } from "./qr-cache.js";

describe("QR Redis cache", () => {
  const key = Buffer.alloc(32, 11).toString("base64");
  const sessionId = "11111111-1111-4111-8111-111111111111";
  const cache = {
    value: "qr-payload-should-not-be-logged",
    updatedAt: "2026-12-20T00:00:00.000Z",
    expiresAt: "2026-12-20T00:00:45.000Z",
  };

  it("round-trips an encrypted cache envelope", () => {
    const raw = encryptQrCache(sessionId, cache, key, "v1");
    expect(raw).not.toContain(cache.value);
    const parsed = decryptQrCache(sessionId, raw, () => decodeKey32(key, "PAYLOAD_ENCRYPTION_KEY"));
    expect(parsed).toEqual(cache);
  });

  it("still reads legacy plaintext cache rows", () => {
    const parsed = decryptQrCache(sessionId, JSON.stringify(cache), () =>
      decodeKey32(key, "PAYLOAD_ENCRYPTION_KEY"),
    );
    expect(parsed.value).toBe(cache.value);
  });
});
