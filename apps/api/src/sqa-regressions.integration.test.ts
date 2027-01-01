import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { BuiltApp } from "./app.js";

describe("SQA regressions", () => {
  let app: BuiltApp;

  beforeAll(async () => {
    process.env.NODE_ENV = "test";
    process.env.DEV_RETURN_TOKENS = "true";
    process.env.SIGNUPS_MODE = "open";
    process.env.TURNSTILE_DISABLED = "true";
    const { buildApp } = await import("./app.js");
    app = await buildApp({ logger: false });
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
  });

  async function registerVerifyLogin(label: string) {
    const email = `${label}-${crypto.randomUUID()}@example.test`;
    const password = "correct-horse-battery-staple";
    const registered = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { email, password, name: label, acceptTerms: true },
    });
    expect(registered.statusCode).toBe(201);
    const token = registered.json<{ verificationToken: string }>().verificationToken;
    const verified = await app.inject({
      method: "POST",
      url: "/api/v1/auth/verify-email",
      payload: { token },
    });
    expect(verified.statusCode).toBe(204);
    const login = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email, password },
    });
    expect(login.statusCode).toBe(200);
    return login.json<{ accessToken: string; refreshToken: string }>();
  }

  it("replays a failed send with the original error instead of 202", async () => {
    const auth = await registerVerifyLogin("idem-fail");
    const created = await app.inject({
      method: "POST",
      url: "/api/v1/sessions",
      headers: { authorization: `Bearer ${auth.accessToken}` },
      payload: { name: "not-connected" },
    });
    expect(created.statusCode).toBe(201);
    const sessionId = created.json<{ id: string }>().id;
    const key = `idem-${crypto.randomUUID()}`;
    const payload = { sessionId, to: "+14155552671", text: "hello" };

    const first = await app.inject({
      method: "POST",
      url: "/api/v1/send-message",
      headers: { authorization: `Bearer ${auth.accessToken}`, "idempotency-key": key },
      payload,
    });
    expect(first.statusCode).toBe(409);
    expect(first.json().error.code).toBe("SESSION_NOT_CONNECTED");

    const retry = await app.inject({
      method: "POST",
      url: "/api/v1/send-message",
      headers: { authorization: `Bearer ${auth.accessToken}`, "idempotency-key": key },
      payload,
    });
    expect(retry.statusCode).toBe(409);
    expect(retry.json().error.code).toBe("SESSION_NOT_CONNECTED");
  });

  it("rejects the previous access token after logout-all", async () => {
    const auth = await registerVerifyLogin("logout-all-jwt");
    const logout = await app.inject({
      method: "POST",
      url: "/api/v1/auth/logout-all",
      headers: { authorization: `Bearer ${auth.accessToken}` },
    });
    expect(logout.statusCode).toBe(204);

    const me = await app.inject({
      method: "GET",
      url: "/api/v1/auth/me",
      headers: { authorization: `Bearer ${auth.accessToken}` },
    });
    expect(me.statusCode).toBe(401);
    expect(me.json().error.code).toBe("TOKEN_REVOKED");
  });

  it("rejects a garbage messages cursor with 400", async () => {
    const auth = await registerVerifyLogin("bad-cursor");
    const listed = await app.inject({
      method: "GET",
      url: "/api/v1/messages?cursor=not-a-valid-cursor",
      headers: { authorization: `Bearer ${auth.accessToken}` },
    });
    expect(listed.statusCode).toBe(400);
    expect(listed.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("returns health in the live { status: ok } shape", async () => {
    const health = await app.inject({ method: "GET", url: "/health" });
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: "ok" });
  });

  it("returns the standard error body when /ready is unavailable", async () => {
    const ready = await app.inject({ method: "GET", url: "/ready" });
    expect([200, 503]).toContain(ready.statusCode);
    if (ready.statusCode === 503) {
      expect(ready.json().error.code).toBe("NOT_READY");
      expect(ready.json().error.requestId).toBeTruthy();
    } else {
      expect(ready.json()).toEqual({ status: "ready" });
    }
  });
});
