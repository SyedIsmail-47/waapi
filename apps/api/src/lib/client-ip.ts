import type { FastifyRequest } from "fastify";

function trustCloudflare(): boolean {
  const raw = process.env.TRUST_CLOUDFLARE;
  if (raw == null) return false;
  return ["1", "true", "yes", "on"].includes(raw.toLowerCase());
}

function normalizeIp(ip: string): string {
  return ip.startsWith("::ffff:") ? ip.slice(7) : ip;
}

function isPrivateOrLoopback(ip: string): boolean {
  const value = normalizeIp(ip);
  if (value === "127.0.0.1" || value === "::1" || value === "localhost") return true;
  if (value.startsWith("10.")) return true;
  if (value.startsWith("192.168.")) return true;
  if (value.startsWith("169.254.")) return true;
  const match = /^172\.(\d+)\./.exec(value);
  if (match) {
    const second = Number(match[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

function peerAddress(request: FastifyRequest): string {
  const remote = request.raw?.socket?.remoteAddress;
  if (typeof remote === "string" && remote.trim()) return remote;
  return request.ip;
}

/**
 * Single client-IP helper for lockout, rate limits, and audit.
 *
 * - When TRUST_CLOUDFLARE=true: prefer CF-Connecting-IP only if the TCP peer is a
 *   private/loopback proxy (nginx/Cloudflare hop). Direct public clients cannot
 *   spoof the header.
 * - Otherwise: use request.ip from Fastify with trustProxy = TRUST_PROXY_HOPS.
 */
export function clientIp(request: FastifyRequest): string {
  if (trustCloudflare() && isPrivateOrLoopback(peerAddress(request))) {
    const cf = request.headers["cf-connecting-ip"];
    if (typeof cf === "string" && cf.trim()) {
      return cf.split(",")[0]!.trim();
    }
  }
  return request.ip;
}
