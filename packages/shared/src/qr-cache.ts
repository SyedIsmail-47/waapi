import { decodeKey32, decryptPayloadJson, encryptPayloadJson } from "./payload-crypto.js";

export type QrCacheValue = {
  value: string;
  updatedAt: string;
  expiresAt: string;
};

export function qrCacheAad(sessionId: string): string {
  return `qr:${sessionId}`;
}

export function encryptQrCache(
  sessionId: string,
  cache: QrCacheValue,
  keyRaw: string,
  version: string,
): string {
  const envelope = encryptPayloadJson(
    JSON.stringify(cache),
    qrCacheAad(sessionId),
    decodeKey32(keyRaw, "PAYLOAD_ENCRYPTION_KEY"),
    version,
  );
  return JSON.stringify(envelope);
}

export function decryptQrCache(
  sessionId: string,
  raw: string,
  resolveKey: (version: string) => Buffer,
): QrCacheValue {
  const parsed = JSON.parse(raw) as Record<string, unknown>;
  if (parsed && typeof parsed === "object" && "__enc" in parsed) {
    const json = decryptPayloadJson(parsed, qrCacheAad(sessionId), resolveKey);
    return JSON.parse(json) as QrCacheValue;
  }
  const legacy = parsed as {
    value?: string;
    qr?: string;
    updatedAt?: string;
    at?: string;
    expiresAt: string;
  };
  return {
    value: legacy.value ?? legacy.qr ?? "",
    updatedAt: legacy.updatedAt ?? legacy.at ?? new Date().toISOString(),
    expiresAt: legacy.expiresAt,
  };
}
