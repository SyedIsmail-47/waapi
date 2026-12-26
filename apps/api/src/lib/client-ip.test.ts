import { afterEach, describe, expect, it } from "vitest";
import { clientIp } from "./client-ip.js";
import { authRateLimitKey } from "./auth-rate-limit.js";

function req(
  ip: string,
  headers: Record<string, string> = {},
  remoteAddress = "127.0.0.1",
) {
  return { ip, headers, raw: { socket: { remoteAddress } } } as never;
}

describe("clientIp", () => {
  afterEach(() => {
    delete process.env.TRUST_CLOUDFLARE;
  });

  it("ignores forged CF-Connecting-IP and X-Forwarded-For when TRUST_CLOUDFLARE=false", () => {
    process.env.TRUST_CLOUDFLARE = "false";
    const ip = clientIp(
      req("10.0.0.5", {
        "cf-connecting-ip": "203.0.113.9",
        "x-forwarded-for": "198.51.100.1",
      }),
    );
    expect(ip).toBe("10.0.0.5");
  });

  it("uses CF-Connecting-IP only when TRUST_CLOUDFLARE=true and the peer is a trusted proxy", () => {
    process.env.TRUST_CLOUDFLARE = "true";
    expect(clientIp(req("10.0.0.5", { "cf-connecting-ip": "203.0.113.9" }))).toBe(
      "203.0.113.9",
    );
  });

  it("ignores CF-Connecting-IP from a public TCP peer even when TRUST_CLOUDFLARE=true", () => {
    process.env.TRUST_CLOUDFLARE = "true";
    expect(
      clientIp(req("198.51.100.20", { "cf-connecting-ip": "203.0.113.9" }, "198.51.100.20")),
    ).toBe("198.51.100.20");
  });
});

describe("auth rate-limit buckets", () => {
  it("uses distinct keys per route so exhausting one does not affect another", () => {
    process.env.TRUST_CLOUDFLARE = "false";
    const request = req("203.0.113.10");
    const loginKey = authRateLimitKey("login", request);
    const registerKey = authRateLimitKey("register", request);
    expect(loginKey).not.toBe(registerKey);
    expect(loginKey).toContain("auth:login:");
    expect(registerKey).toContain("auth:register:");
    expect(loginKey).toContain("203.0.113.10");
  });
});
