import { PageHeader } from "@/components/layout/PageHeader";

const sample = `curl -X POST "$API_URL/api/v1/send-message" \\
  -H "Authorization: Bearer SESSION_API_KEY" \\
  -H "Idempotency-Key: $(uuidgen)" \\
  -H "Content-Type: application/json" \\
  -d '{"sessionId":"SESSION_ID","to":"+14155552671","text":"Hello from Rodexco Connect"}'`;

export function DocsPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Quickstart"
        description="Connect a number, create a key, send text, and receive signed webhooks."
      />
      <ol className="grid gap-4">
        {[
          ["Create a session", "Open Sessions, give the number a name, then connect and scan the QR in WhatsApp → Linked devices."],
          ["Create a session API key", "On the session page, create a key. Copy it immediately. It is shown once and stored only as a hash."],
          ["Send a text message", "POST /api/v1/send-message with the session id, destination, and text. Idempotency-Key is required."],
          ["Register a webhook", "Save an HTTPS URL and a secret of at least 16 characters. Deliveries include an HMAC signature and timestamp."],
        ].map(([title, copy], index) => (
          <li key={title} className="card-surface p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-accent">Step {index + 1}</p>
            <h2 className="mt-1 font-display text-lg font-semibold">{title}</h2>
            <p className="mt-2 text-sm text-muted">{copy}</p>
          </li>
        ))}
      </ol>
      <section className="card-surface p-5">
        <h2 className="font-display text-lg font-semibold">Send example</h2>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-[#0d2a26] p-4 text-xs leading-6 text-teal-50">
          {sample}
        </pre>
        <p className="mt-3 text-sm text-muted">
          This product currently sends text messages. Message bodies are not stored in the dashboard log by default.
        </p>
      </section>
    </div>
  );
}
