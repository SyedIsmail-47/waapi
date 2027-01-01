import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

const adminSecret = process.env.ADMIN_API_SECRET ?? "";
const internalBase = process.env.INTERNAL_BASE_URL ?? "http://127.0.0.1:3001";
const mailpitBase = process.env.MAILPIT_URL ?? "http://127.0.0.1:8025";
const password = "correct-horse-battery-staple";

async function mailToken(
  request: APIRequestContext,
  email: string,
  kind: "verify-email" | "reset-password",
): Promise<string> {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const search = await request.get(
      `${mailpitBase}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`,
    );
    if (search.ok()) {
      const body = (await search.json()) as { messages?: Array<{ ID: string }> };
      for (const msg of body.messages ?? []) {
        const detail = await request.get(`${mailpitBase}/api/v1/message/${msg.ID}`);
        if (!detail.ok()) continue;
        const payload = (await detail.json()) as { Text?: string; HTML?: string };
        const haystack = `${payload.Text ?? ""}\n${payload.HTML ?? ""}`;
        const match = haystack.match(new RegExp(`${kind}\\?token=([A-Za-z0-9._~-]+)`));
        if (match?.[1]) return match[1];
      }
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Mailpit did not receive a ${kind} email for the test account`);
}

async function registerViaUi(page: Page, email: string, name: string): Promise<string | undefined> {
  await page.goto("/signup");
  await page.getByLabel("Name (optional)").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password (min 10)").fill(password);
  await page.getByTestId("accept-terms").check();
  const pending = page.waitForResponse(
    (res) => res.url().includes("/api/v1/auth/register") && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page.getByText(/Check your email for a verification link/i)).toBeVisible();
  const registered = await pending;
  expect(registered.ok()).toBeTruthy();
  const body = (await registered.json()) as { verificationToken?: string };
  return body.verificationToken;
}

async function registerVerify(
  request: APIRequestContext,
  email: string,
  name: string,
): Promise<{ accessToken: string }> {
  const created = await request.post("/api/v1/auth/register", {
    data: { email, password, name, acceptTerms: true },
  });
  expect(created.ok()).toBeTruthy();
  const createdBody = (await created.json()) as { verificationToken?: string };
  const token = createdBody.verificationToken ?? (await mailToken(request, email, "verify-email"));
  const verify = await request.post("/api/v1/auth/verify-email", { data: { token } });
  expect(verify.status()).toBe(204);
  return apiLogin(request, email);
}

async function loginUi(page: Page, email: string, pass = password) {
  await page.goto("/login");
  await expect(page.getByLabel("Email")).toBeVisible({ timeout: 15_000 });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(pass);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible({ timeout: 30_000 });
}

async function signOutUi(page: Page) {
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible({ timeout: 15_000 });
}

async function apiLogin(request: APIRequestContext, email: string, pass = password) {
  const login = await request.post("/api/v1/auth/login", {
    data: { email, password: pass },
  });
  expect(login.ok()).toBeTruthy();
  return (await login.json()) as { accessToken: string };
}

test.describe("dashboard product flows", () => {
  test("signup UI → verify page → login → logout → logout-all", async ({ page, request }) => {
    const email = `ui-signup-${Date.now()}@example.com`;
    const uiToken = await registerViaUi(page, email, "Ui Signup");

    const unverified = await request.post("/api/v1/auth/login", {
      data: { email, password },
    });
    expect(unverified.status()).toBe(403);

    const token = uiToken ?? (await mailToken(request, email, "verify-email"));
    await page.goto(`/verify-email?token=${encodeURIComponent(token)}`);
    await expect(page.getByText(/Email verified/i)).toBeVisible();

    await loginUi(page, email);
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await signOutUi(page);

    await loginUi(page, email);
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Sign out all devices" }).click();
    await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  test("forgot password and reset password", async ({ page, request }) => {
    const email = `reset-${Date.now()}@example.com`;
    await registerVerify(request, email, "Reset");

    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByText(/If that email exists, we sent a reset link/i)).toBeVisible();

    const token = await mailToken(request, email, "reset-password");
    await page.goto(`/reset-password?token=${token}`);
    await page.getByLabel("New password").fill("correct-horse-battery-staple-3");
    await page.getByRole("button", { name: "Reset password" }).click();
    await expect(page.getByText(/Password updated/i)).toBeVisible();
    await loginUi(page, email, "correct-horse-battery-staple-3");
  });

  test("session, PAT, session key, webhook, billing, password, tenant isolation", async ({
    page,
    request,
  }) => {
    test.setTimeout(180_000);
    test.skip(!adminSecret, "ADMIN_API_SECRET required for fake scan");
    const accountEmail = `owner-${Date.now()}@example.com`;
    await registerVerify(request, accountEmail, "Owner");
    await loginUi(page, accountEmail);
    await page.getByRole("link", { name: "Sessions", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Sessions" })).toBeVisible();

    await page.getByLabel("New session name").fill("flow-session");
    await page.getByRole("button", { name: "Create session" }).click();
    await expect(page.getByRole("link", { name: "flow-session" })).toBeVisible();
    await page.getByRole("link", { name: "flow-session" }).click();
    await page.getByRole("button", { name: "Connect / show QR" }).click();
    const qrDialog = page.getByRole("dialog");
    await expect(qrDialog.getByRole("heading", { name: "Connect WhatsApp" })).toBeVisible();
    await expect(qrDialog.getByText(/Ban risk/i)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(qrDialog).toHaveCount(0);

    await page.getByLabel("Rename").fill("flow-renamed");
    await page.getByRole("button", { name: "Save name" }).click();
    await expect(page.getByRole("heading", { name: "flow-renamed" })).toBeVisible({
      timeout: 15_000,
    });

    const tokens = await apiLogin(request, accountEmail);
    const sessions = await request.get("/api/v1/sessions", {
      headers: { authorization: `Bearer ${tokens.accessToken}` },
    });
    const rows = (await sessions.json()) as Array<{ id: string; name: string }>;
    const session = rows.find((r) => r.name === "flow-renamed" || r.name === "flow-session");
    expect(session).toBeTruthy();

    await request.post(`/api/v1/sessions/${session!.id}/connect`, {
      headers: { authorization: `Bearer ${tokens.accessToken}` },
    });
    const scan = await request.post(
      `${internalBase}/internal/admin/fake/sessions/${session!.id}/scan`,
      {
        headers: { "x-admin-secret": adminSecret, "content-type": "application/json" },
        data: { phoneNumber: `+1555${String(Date.now()).slice(-7)}` },
      },
    );
    expect(scan.status()).toBe(202);
    await expect
      .poll(async () => {
        const st = await request.get(`/api/v1/sessions/${session!.id}/status`, {
          headers: { authorization: `Bearer ${tokens.accessToken}` },
        });
        return ((await st.json()) as { status: string }).status;
      })
      .toBe("connected");
    await page.reload();
    await expect(page.getByText("Connected")).toBeVisible();

    await page.getByLabel("Name", { exact: true }).fill("flow-key");
    await page.getByRole("button", { name: "Create key" }).click();
    await expect(page.getByText(/will not be shown again/i)).toBeVisible();
    const sessionKey = (await page.locator("code").first().textContent())?.trim() ?? "";
    expect(sessionKey.length).toBeGreaterThan(10);
    await page.getByRole("button", { name: "Done" }).click();

    await page.getByRole("link", { name: "API tokens", exact: true }).click();
    await page.getByLabel("Name").fill("flow-pat");
    await page.getByRole("button", { name: "Create token" }).click();
    await expect(page.getByText(/will not be shown again/i)).toBeVisible();
    const pat = (await page.locator("code").first().textContent())?.trim() ?? "";
    expect(pat.length).toBeGreaterThan(10);
    await page.getByRole("button", { name: "Done" }).click();

    const sendKey = await request.post("/api/v1/send-message", {
      headers: {
        authorization: `Bearer ${sessionKey}`,
        "idempotency-key": `e2e-key-${Date.now()}`,
      },
      data: { sessionId: session!.id, to: "+14155552671", text: "hello from e2e" },
    });
    expect(sendKey.status()).toBe(202);

    const sendPat = await request.post("/api/v1/send-message", {
      headers: {
        authorization: `Bearer ${pat}`,
        "idempotency-key": `e2e-pat-${Date.now()}`,
      },
      data: { sessionId: session!.id, to: "+14155552671", text: "hello from pat" },
    });
    expect(sendPat.status()).toBe(202);

    await page.goto(`/sessions/${session!.id}`);
    await page.getByLabel("URL").fill("https://example.com/waapi-e2e");
    await page.getByLabel(/Secret/i).fill("webhook-secret-16");
    await page.getByRole("button", { name: "Save webhook" }).click();
    await expect(page.getByRole("button", { name: "Send test" })).toBeEnabled({ timeout: 15_000 });
    await page.getByRole("button", { name: "Send test" }).click();
    await expect(page.getByText("session.status")).toBeVisible({ timeout: 20_000 });

    await page.goto("/settings/billing");
    await expect(page.getByRole("heading", { name: "Billing" })).toBeVisible();
    await expect(page.getByText("trialing")).toBeVisible();
    await expect(page.getByRole("button", { name: "Upgrade to Starter" })).toHaveCount(0);
    await expect(page.getByText(/Contact support to upgrade/i)).toBeVisible();

    await page.goto("/settings");
    await page.getByLabel("Current password").fill(password);
    await page.getByLabel("New password (min 10)").fill("correct-horse-battery-staple-2");
    await page.getByRole("button", { name: "Update password" }).click();
    await expect(page.getByText(/Password updated/i)).toBeVisible();
    const stale = await request.get("/api/v1/auth/me", {
      headers: { authorization: `Bearer ${tokens.accessToken}` },
    });
    expect(stale.status()).toBe(401);

    const otherEmail = `other-${Date.now()}@example.com`;
    await registerVerify(request, otherEmail, "Other");
    await signOutUi(page);
    await loginUi(page, otherEmail);
    await page.goto(`/sessions/${session!.id}`);
    await expect(page.getByText("Session not found.")).toBeVisible({ timeout: 15_000 });

    await page.goto("/settings");
    await signOutUi(page);
    await loginUi(page, accountEmail, "correct-horse-battery-staple-2");
    await page.goto(`/sessions/${session!.id}`);
    await page.getByRole("button", { name: "Disconnect" }).click();
    await page.getByRole("button", { name: "Disconnect", exact: true }).last().click();
    await expect(page.getByText(/Disconnected|Connecting|Need scan/i)).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole("button", { name: "Logout WhatsApp" }).click();
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await expect(page.getByText("Logged out")).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete session" }).click();
    await expect(page.getByRole("heading", { name: "Sessions" })).toBeVisible({ timeout: 20_000 });
  });
});
