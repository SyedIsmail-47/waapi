/**
 * Prerender static marketing pages (no SPA). Safe for Cloudflare Pages.
 * Injects brand + legal placeholders from env — no secrets.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  PLANS,
  PUBLIC_PLAN_CODES,
  CURRENT_TERMS_VERSION,
  BRAND_NAME_FALLBACK,
} from "@waapi/shared";

const __dirname = dirname(fileURLToPath(import.meta.url));
const siteRoot = resolve(__dirname, "..");
const dist = resolve(siteRoot, process.env.SITE_DIST?.trim() || "dist");

const brand = (process.env.BRAND_NAME?.trim() || BRAND_NAME_FALLBACK);
const legalName = process.env.LEGAL_NAME?.trim() || "LEGAL_NAME";
const legalAddress = process.env.LEGAL_ADDRESS?.trim() || "[registered address]";
const merchantOfRecord = process.env.MERCHANT_OF_RECORD === "true";
const appUrl = (process.env.PUBLIC_APP_URL?.trim() || "https://app.example.com").replace(/\/$/, "");
const contactEmail = process.env.CONTACT_EMAIL?.trim() || "support@example.com";
const strictLegal =
  process.env.NODE_ENV === "production" || merchantOfRecord;

function assertNoPlaceholders() {
  if (!strictLegal) return;
  const errors = [];
  if (!legalName || legalName === "LEGAL_NAME" || /^\[.*\]$/.test(legalName)) {
    errors.push("LEGAL_NAME is a placeholder");
  }
  if (
    !legalAddress ||
    legalAddress.includes("[registered") ||
    legalAddress === "LEGAL_ADDRESS"
  ) {
    errors.push("LEGAL_ADDRESS is a placeholder");
  }
  if (
    !contactEmail ||
    contactEmail === "support@example.com" ||
    /@example\.(com|test|org)$/i.test(contactEmail)
  ) {
    errors.push("CONTACT_EMAIL is a placeholder");
  }
  for (const code of PUBLIC_PLAN_CODES) {
    const envKey = `PLAN_PRICE_${code.toUpperCase()}`;
    const label = planPriceLabel(code).trim();
    if (
      !label ||
      /contact support|tbd|todo|placeholder|\$0\b/i.test(label)
    ) {
      errors.push(`${envKey} / ${code} price is a placeholder (set ${envKey})`);
    }
  }
  if (errors.length) {
    console.error("site build blocked (production/MOR legal guard):");
    for (const e of errors) console.error(` - ${e}`);
    process.exit(1);
  }
}
assertNoPlaceholders();

/** Resolve public plan price labels (env override for production). */
function planPriceLabel(code) {
  const envKey = `PLAN_PRICE_${code.toUpperCase()}`;
  const fromEnv = process.env[envKey]?.trim();
  return fromEnv || PLANS[code].priceLabel;
}

const nav = [
  ["Home", "/"],
  ["Pricing", "/pricing/"],
  ["Docs", "/docs/"],
  ["Contact", "/contact/"],
];

const legalNav = [
  ["Terms", "/terms/"],
  ["Privacy", "/privacy/"],
  ["Refund", "/refund/"],
  ["AUP", "/aup/"],
];

function esc(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function layout({ title, path, body }) {
  const navHtml = nav
    .map(
      ([label, href]) =>
        `<a class="text-sm text-muted hover:text-accent ${path === href ? "text-accent" : ""}" href="${href}">${esc(label)}</a>`,
    )
    .join("\n          ");
  const legalHtml = legalNav
    .map(([label, href]) => `<a class="hover:text-accent" href="${href}">${esc(label)}</a>`)
    .join(" · ");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${esc(title)} · ${esc(brand)}</title>
  <meta name="description" content="${esc(brand)} — unofficial WhatsApp API for developers. Not affiliated with WhatsApp or Meta." />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="${path === "/" ? "/styles.css" : "/styles.css"}" />
</head>
<body class="min-h-screen flex flex-col">
  <header class="sticky top-0 z-20 border-b border-line bg-panel/85 backdrop-blur">
    <div class="mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 py-4">
      <a href="/" class="font-display text-xl font-semibold tracking-tight text-ink">${esc(brand)}</a>
      <nav class="flex flex-wrap items-center gap-4">
          ${navHtml}
        <a class="rounded-lg border border-line bg-panel px-3 py-1.5 text-sm font-medium text-ink hover:bg-accent-soft" href="${esc(appUrl)}/login">Sign in</a>
        <a class="rounded-lg border border-accent bg-accent px-3 py-1.5 text-sm font-medium text-white hover:opacity-90" href="${esc(appUrl)}/signup">Start trial</a>
      </nav>
    </div>
  </header>
  <main class="mx-auto w-full max-w-6xl flex-1 px-4 py-12">
${body}
  </main>
  <footer class="border-t border-line bg-panel">
    <div class="mx-auto max-w-6xl space-y-3 px-4 py-8 text-sm text-muted">
      <p><strong class="text-ink">${esc(brand)}</strong> is an unofficial product. It is <strong>not affiliated with WhatsApp or Meta</strong>. Using unofficial clients carries a <strong>ban risk</strong> for WhatsApp accounts.</p>
      <p>${legalHtml}</p>
      <p>© ${new Date().getFullYear()} ${esc(legalName)}. Terms version ${esc(CURRENT_TERMS_VERSION)}.</p>
    </div>
  </footer>
</body>
</html>
`;
}

function reviewNote() {
  return `<p class="mb-6 border border-line bg-panel px-3 py-2 text-sm text-muted">These pages are the current operator terms for ${esc(brand)}. Have qualified counsel review them before a public paid launch.</p>`;
}

function pageHome() {
  const pricing = PUBLIC_PLAN_CODES.map((code) => {
    const p = PLANS[code];
    return `<article class="rounded-2xl border border-line bg-panel p-5 shadow-card">
      <h3 class="text-lg font-semibold">${esc(p.name)}</h3>
      <p class="mt-1 text-muted">${esc(planPriceLabel(code))}</p>
      <ul class="mt-4 space-y-1 text-sm text-muted">
        <li>${p.maxSessions} session${p.maxSessions === 1 ? "" : "s"}</li>
        <li>${p.sendsPerDay.toLocaleString()} sends / day</li>
      </ul>
    </article>`;
  }).join("\n");

  return layout({
    title: "Home",
    path: "/",
    body: `
    <section class="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
      <div class="space-y-6">
        <p class="text-sm font-semibold uppercase tracking-[0.18em] text-accent">WhatsApp HTTP API</p>
        <h1 class="font-display text-4xl font-semibold tracking-tight sm:text-5xl">${esc(brand)}</h1>
        <p class="max-w-xl text-lg text-muted">Connect a WhatsApp number by QR, send text through a REST API, and receive signed webhooks from one dashboard. Built for closed-beta teams.</p>
        <div class="flex flex-wrap gap-3">
          <a class="rounded-lg border border-accent bg-accent px-4 py-2 text-sm font-medium text-white" href="${esc(appUrl)}/signup">Start trial</a>
          <a class="rounded-lg border border-line bg-panel px-4 py-2 text-sm" href="/docs/">Quickstart</a>
        </div>
        <p class="text-sm text-muted">Unofficial product. Not affiliated with WhatsApp or Meta. Ban risk applies.</p>
      </div>
      <div class="rounded-2xl border border-line bg-panel p-5 shadow-card">
        <p class="text-sm font-medium text-ink">Send a text message</p>
        <pre class="mt-3 overflow-x-auto rounded-xl bg-[#0d2a26] p-4 text-xs leading-6 text-teal-50">curl -X POST "$API_URL/api/v1/send-message" \\
  -H "Authorization: Bearer SESSION_API_KEY" \\
  -H "Idempotency-Key: unique-key" \\
  -H "Content-Type: application/json" \\
  -d '{"sessionId":"SESSION_ID","to":"+14155552671","text":"Hello"}'</pre>
      </div>
    </section>

    <section class="mt-16">
      <h2 class="font-display text-3xl font-semibold">How it works</h2>
      <div class="mt-6 grid gap-4 md:grid-cols-3">
        <article class="rounded-2xl border border-line bg-panel p-5 shadow-card">
          <p class="text-sm font-semibold text-accent">1. Connect</p>
          <h3 class="mt-2 text-lg font-semibold">Scan a QR code</h3>
          <p class="mt-2 text-sm text-muted">Create a session in the dashboard and link WhatsApp from Linked devices.</p>
        </article>
        <article class="rounded-2xl border border-line bg-panel p-5 shadow-card">
          <p class="text-sm font-semibold text-accent">2. Send</p>
          <h3 class="mt-2 text-lg font-semibold">Call the HTTP API</h3>
          <p class="mt-2 text-sm text-muted">Use a session API key to queue a text message with an idempotency key.</p>
        </article>
        <article class="rounded-2xl border border-line bg-panel p-5 shadow-card">
          <p class="text-sm font-semibold text-accent">3. Receive</p>
          <h3 class="mt-2 text-lg font-semibold">Verify signed webhooks</h3>
          <p class="mt-2 text-sm text-muted">Get session status, QR updates, inbound metadata, and send results on your endpoint.</p>
        </article>
      </div>
    </section>

    <section class="mt-16">
      <h2 class="font-display text-3xl font-semibold">What the product does today</h2>
      <div class="mt-6 grid gap-4 sm:grid-cols-2">
        <article class="rounded-2xl border border-line bg-panel p-5"><h3 class="font-semibold">Session dashboard</h3><p class="mt-2 text-sm text-muted">Create, rename, connect, disconnect, and delete WhatsApp sessions.</p></article>
        <article class="rounded-2xl border border-line bg-panel p-5"><h3 class="font-semibold">Text sending</h3><p class="mt-2 text-sm text-muted">Queue outbound text with per-session throttling and idempotent retries.</p></article>
        <article class="rounded-2xl border border-line bg-panel p-5"><h3 class="font-semibold">Signed webhooks</h3><p class="mt-2 text-sm text-muted">HMAC signatures, timestamps, retries, and a delivery log.</p></article>
        <article class="rounded-2xl border border-line bg-panel p-5"><h3 class="font-semibold">Keys and tokens</h3><p class="mt-2 text-sm text-muted">Session API keys and personal access tokens are shown once and stored hashed.</p></article>
      </div>
    </section>

    <section class="mt-16">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <h2 class="font-display text-3xl font-semibold">Pricing</h2>
        <a class="text-sm text-accent underline" href="/pricing/">See plan details</a>
      </div>
      <p class="mt-2 text-muted">Trial includes ${PLANS.trial.maxSessions} session and ${PLANS.trial.sendsPerDay} sends/day. Paid upgrades are arranged with support during closed beta.</p>
      <div class="mt-6 grid gap-4 sm:grid-cols-3">${pricing}</div>
    </section>

    <section class="mt-16">
      <h2 class="font-display text-3xl font-semibold">FAQ</h2>
      <div class="mt-6 space-y-4">
        <article class="rounded-2xl border border-line bg-panel p-5"><h3 class="font-semibold">Is this the official WhatsApp API?</h3><p class="mt-2 text-sm text-muted">No. ${esc(brand)} uses an unofficial client and is not affiliated with WhatsApp or Meta.</p></article>
        <article class="rounded-2xl border border-line bg-panel p-5"><h3 class="font-semibold">Can I send images or group messages?</h3><p class="mt-2 text-sm text-muted">The current API sends text messages. Media and group sending are not part of this release.</p></article>
        <article class="rounded-2xl border border-line bg-panel p-5"><h3 class="font-semibold">Do you store message bodies?</h3><p class="mt-2 text-sm text-muted">The dashboard message log stores metadata only by default.</p></article>
        <article class="rounded-2xl border border-line bg-panel p-5"><h3 class="font-semibold">How do I upgrade?</h3><p class="mt-2 text-sm text-muted">During closed beta, contact ${esc(contactEmail)}. Card checkout is not collected in the dashboard yet.</p></article>
      </div>
    </section>`,
  });
}

function pagePricing() {
  const cards = PUBLIC_PLAN_CODES.map((code) => {
    const p = PLANS[code];
    return `<article class="rounded-2xl border border-line bg-panel p-5 shadow-card">
      <h2 class="text-xl font-semibold">${esc(p.name)}</h2>
      <p class="mt-1 text-muted">${esc(planPriceLabel(code))}</p>
      <ul class="mt-4 space-y-1 text-sm text-muted">
        <li>${p.maxSessions} session${p.maxSessions === 1 ? "" : "s"}</li>
        <li>${p.sendsPerDay.toLocaleString()} sends / day</li>
        <li>${p.sendsPerMinute} sends / minute</li>
        <li>Text API and signed webhooks</li>
      </ul>
    </article>`;
  }).join("\n");
  return layout({
    title: "Pricing",
    path: "/pricing/",
    body: `
    <h1 class="font-display text-4xl font-semibold">Pricing</h1>
    <p class="mt-2 max-w-xl text-muted">Trial includes ${PLANS.trial.maxSessions} session and ${PLANS.trial.sendsPerDay} sends/day for a short window. Paid plans: contact support to upgrade during closed beta.</p>
    <div class="mt-8 grid gap-4 sm:grid-cols-3">${cards}</div>`,
  });
}

function pageDocs() {
  return layout({
    title: "Docs",
    path: "/docs/",
    body: `
    <h1 class="font-display text-4xl font-semibold">Quickstart</h1>
    <ol class="mt-6 list-decimal space-y-3 pl-5 text-muted">
      <li>Create an account in the <a class="text-accent underline" href="${esc(appUrl)}/signup">dashboard</a> (invite code required in closed beta).</li>
      <li>Verify your email, then sign in.</li>
      <li>Create a session and scan the QR code with WhatsApp.</li>
      <li>Create a session API key and <code class="rounded bg-line/40 px-1">POST /api/v1/send-message</code> with an <code class="rounded bg-line/40 px-1">Idempotency-Key</code> header.</li>
      <li>Register a webhook endpoint; deliveries are HMAC-signed.</li>
    </ol>
    <pre class="mt-8 overflow-x-auto rounded-2xl bg-[#0d2a26] p-4 text-xs leading-6 text-teal-50">curl -X POST "$API_URL/api/v1/send-message" \\
  -H "Authorization: Bearer SESSION_API_KEY" \\
  -H "Idempotency-Key: unique-key" \\
  -H "Content-Type: application/json" \\
  -d '{"sessionId":"SESSION_ID","to":"+14155552671","text":"Hello"}'</pre>
    <p class="mt-6 text-sm text-muted">Full OpenAPI lives on the API host at <code>/docs</code> when enabled.</p>`,
  });
}

function pageTerms() {
  const mor = merchantOfRecord
    ? `<p>Payment processing may be handled by a third-party merchant of record. Card data is never stored by ${esc(brand)}.</p>`
    : `<p>During closed beta, paid upgrades are arranged with support. ${esc(brand)} does not store card numbers.</p>`;
  return layout({
    title: "Terms",
    path: "/terms/",
    body: `
    ${reviewNote()}
    <h1 class="font-display text-4xl font-semibold">Terms of Service</h1>
    <div class="prose mt-6 max-w-3xl space-y-4 text-muted">
      <p>These Terms of Service govern access to ${esc(brand)}, an HTTP API and dashboard for WhatsApp sessions. The service is operated by <strong class="text-ink">${esc(legalName)}</strong>, ${esc(legalAddress)}. Contact: <a class="text-accent underline" href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a>.</p>
      <p><strong class="text-ink">${esc(brand)} is not affiliated with WhatsApp or Meta.</strong> WhatsApp is a trademark of Meta Platforms, Inc. The service uses an unofficial WhatsApp client. Connecting a number can lead to restriction or a ban of that WhatsApp account. You accept that risk before scanning a QR code.</p>
      <p>You must be able to form a binding contract and must use an account email you control. You are responsible for account credentials, API keys, personal access tokens, and every action taken with them. Show-once secrets cannot be recovered by ${esc(legalName)}.</p>
      <p>You may use the service only for lawful messaging that the recipient expects or has agreed to receive. You must follow the <a class="text-accent underline" href="/aup/">Acceptable Use Policy</a>. Spam, phishing, malware, harassment, scraping of other tenants, and attempts to bypass rate limits or security controls are prohibited.</p>
      <p>You are responsible for the WhatsApp numbers you connect, the content you send, webhook endpoints you register, and compliance with laws that apply to your messages, including consent and marketing rules. ${esc(legalName)} does not review message bodies as a moderation service.</p>
      <p>Session connections, delivery, and webhook retries are provided on an as-available basis. Unofficial WhatsApp connectivity can fail, require a new QR scan, or stop without notice. Delivery status may be unknown after a crash window; the service will not automatically resend those messages.</p>
      ${mor}
      <p>We may suspend or close an account that creates risk for other customers, the service, or WhatsApp numbers, or that violates these terms. You may stop using the service and request account deletion. Deletion removes account data we control, subject to short-lived backups and records we must keep for security or law.</p>
      <p>The service, including software, branding, and documentation, belongs to ${esc(legalName)} or its licensors. You keep rights in your own content. You grant ${esc(legalName)} a limited license to process that content only to operate the service.</p>
      <p>To the extent allowed by law, ${esc(brand)} is provided without warranties of uninterrupted operation, fitness for a particular purpose, or non-infringement. ${esc(legalName)} is not liable for WhatsApp bans, lost messages, or indirect damages arising from use of an unofficial client. Liability for paid closed-beta fees is limited to the fees you paid for the affected billing period.</p>
      <p>These terms are governed by the laws applicable in Georgia, USA, without regard to conflict-of-law rules. If a provision is unenforceable, the rest remains in effect.</p>
      <p>We may update these terms. The version below is stored when you accept them at signup. Continued use after a version change means you accept the updated terms when we require a new acceptance.</p>
      <p>Questions: <a class="text-accent underline" href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a>.</p>
      <p>Version: ${esc(CURRENT_TERMS_VERSION)}.</p>
    </div>`,
  });
}

function pagePrivacy() {
  return layout({
    title: "Privacy",
    path: "/privacy/",
    body: `
    ${reviewNote()}
    <h1 class="font-display text-4xl font-semibold">Privacy Policy</h1>
    <div class="mt-6 max-w-3xl space-y-4 text-muted">
      <p>This Privacy Policy explains how <strong class="text-ink">${esc(legalName)}</strong>, ${esc(legalAddress)}, processes personal data for ${esc(brand)}. Contact: <a class="text-accent underline" href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a>.</p>
      <p>We collect account data you provide: email address, optional name, password hash, terms-acceptance record, and support messages. We store session metadata such as session name, connection status, and phone number after a successful WhatsApp link. WhatsApp authentication material is stored encrypted. API keys and personal access tokens are stored as hashes plus a short visible prefix.</p>
      <p>We process outbound and inbound message metadata needed to operate the API, including destination identifiers, timestamps, delivery state, and webhook delivery logs. Application logs do not store message bodies, tokens, API keys, or auth state. Message payload logs, when enabled, store metadata only by default and are purged on the configured retention schedule.</p>
      <p>We use this data to create and secure accounts, connect sessions, send and receive messages you request, deliver signed webhooks, prevent abuse, provide support, and meet legal obligations. We do not sell personal data.</p>
      <p>Service providers may process data for hosting, email delivery, DNS, and bot protection. They may process data only to provide those services. If you register a webhook URL, we send event payloads to that endpoint under your instructions.</p>
      <p>The dashboard uses essential authentication cookies and local session state. Production signup may use Cloudflare Turnstile to reduce automated abuse.</p>
      <p>We keep account and session data while the account is active. After deletion, we remove data we control, except short-lived encrypted backups and records required for security, billing disputes, or law. Backup copies expire on the backup rotation schedule.</p>
      <p>You may request access, correction, or deletion of account data by emailing <a class="text-accent underline" href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a>. We may need to verify that the request comes from the account owner.</p>
      <p>${esc(brand)} is not directed at children. Do not create an account if you are not able to agree to the Terms of Service.</p>
      <p>We use administrative, technical, and physical safeguards appropriate to a multi-tenant API, including encryption of auth state, hashed secrets, tenant-scoped queries, and signed webhooks. No method of transmission or storage is completely secure.</p>
      <p>We may update this policy. The current version is published on this page.</p>
      <p>Version: ${esc(CURRENT_TERMS_VERSION)}.</p>
    </div>`,
  });
}

function pageRefund() {
  return layout({
    title: "Refund",
    path: "/refund/",
    body: `
    ${reviewNote()}
    <h1 class="font-display text-4xl font-semibold">Refund Policy</h1>
    <div class="mt-6 max-w-3xl space-y-4 text-muted">
      <p>${esc(legalName)} operates ${esc(brand)} from ${esc(legalAddress)}.</p>
      <p>During closed beta, plan upgrades are arranged with support rather than self-serve checkout. If you paid for a closed-beta period and the service was not provided, email <a class="text-accent underline" href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a> with the account email and payment details.</p>
      <p>WhatsApp restrictions or bans, unofficial-client disconnects, and message failures caused by WhatsApp or the connected number are not refund events by themselves. We may still review a request if the paid ${esc(brand)} service itself was unavailable.</p>
    </div>`,
  });
}

function pageAup() {
  return layout({
    title: "Acceptable Use",
    path: "/aup/",
    body: `
    ${reviewNote()}
    <h1 class="font-display text-4xl font-semibold">Acceptable Use Policy</h1>
    <div class="mt-6 max-w-3xl space-y-4 text-muted">
      <p>This policy applies to every ${esc(brand)} account operated by ${esc(legalName)}, ${esc(legalAddress)}.</p>
      <p>You may not use the service for unsolicited bulk messaging, phishing, malware, fraud, harassment, or unlawful content. You may not connect a WhatsApp number you do not control. You may not probe, overload, or bypass authentication, tenant isolation, rate limits, webhook SSRF protections, or other security controls.</p>
      <p>You may not use the service in a way that violates WhatsApp’s terms or applicable messaging and privacy laws. ${esc(brand)} is unofficial and is not a way to avoid those rules.</p>
      <p>Violations may result in immediate suspension or termination. Report abuse to <a class="text-accent underline" href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a>.</p>
    </div>`,
  });
}

function pageContact() {
  return layout({
    title: "Contact",
    path: "/contact/",
    body: `
    <h1 class="font-display text-4xl font-semibold">Contact</h1>
    <div class="mt-6 max-w-2xl rounded-2xl border border-line bg-panel p-6 shadow-card">
      <p class="text-muted">${esc(brand)} is operated by ${esc(legalName)}, ${esc(legalAddress)}.</p>
      <p class="mt-4 text-muted">Email <a class="text-accent underline" href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a> for billing, invites, privacy requests, and support.</p>
    </div>`,
  });
}

const pages = {
  "index.html": pageHome(),
  "pricing/index.html": pagePricing(),
  "docs/index.html": pageDocs(),
  "terms/index.html": pageTerms(),
  "privacy/index.html": pagePrivacy(),
  "refund/index.html": pageRefund(),
  "aup/index.html": pageAup(),
  "contact/index.html": pageContact(),
};

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

// Write HTML first so Tailwind content scan can see class names
for (const [rel, html] of Object.entries(pages)) {
  const out = resolve(dist, rel);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html, "utf8");
}

const tw = resolve(siteRoot, "node_modules/tailwindcss/lib/cli.js");
execFileSync(
  process.execPath,
  [
    tw,
    "-i",
    resolve(siteRoot, "src/input.css"),
    "-o",
    resolve(dist, "styles.css"),
    "--minify",
  ],
  { cwd: siteRoot, stdio: "inherit" },
);

writeFileSync(
  resolve(dist, "_redirects"),
  `/*    /index.html   200\n`,
  "utf8",
);

console.log(`Built ${Object.keys(pages).length} pages → ${dist}`);
