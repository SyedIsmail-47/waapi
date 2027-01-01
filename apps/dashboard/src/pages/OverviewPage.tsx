import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorState, LoadingState } from "@/components/feedback/states";
import { StatusBadge } from "@/components/sessions/StatusBadge";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api-client";

type SessionRow = {
  id: string;
  name: string;
  status: string;
  phoneNumber: string | null;
};

type BillingSnapshot = {
  planName: string;
  status: string;
  maxSessions: number;
  sendsPerDay: number;
  trialEndsAt: string | null;
};

type MessageRow = {
  id: string;
  sessionId: string;
  remoteJid: string | null;
  createdAt: string;
};

export function OverviewPage() {
  const sessions = useQuery({
    queryKey: ["sessions"],
    queryFn: () => api<SessionRow[]>("/api/v1/sessions"),
  });
  const billing = useQuery({
    queryKey: ["billing"],
    queryFn: () => api<BillingSnapshot>("/api/v1/billing"),
  });
  const messages = useQuery({
    queryKey: ["messages", "overview"],
    queryFn: () => api<{ items: MessageRow[] }>("/api/v1/messages?limit=8"),
  });

  const rows = sessions.data ?? [];
  const connected = rows.filter((row) => row.status === "connected").length;
  const needsScan = rows.filter((row) => row.status === "need_scan" || row.status === "connecting").length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        title="Overview"
        description="Plan usage, WhatsApp session health, and the next setup steps."
        actions={
          <Button asChild>
            <Link to="/sessions">Manage sessions</Link>
          </Button>
        }
      />

      {sessions.isLoading || billing.isLoading ? <LoadingState /> : null}
      {sessions.error || billing.error ? (
        <ErrorState
          message={
            (sessions.error || billing.error) instanceof ApiError
              ? ((sessions.error || billing.error) as ApiError).message
              : "Could not load overview"
          }
        />
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <article className="card-surface p-5">
          <p className="text-sm text-muted">Plan</p>
          <p className="mt-2 font-display text-2xl font-semibold">{billing.data?.planName ?? "—"}</p>
          <p className="mt-1 text-sm text-muted">{billing.data?.status ?? "Loading"}</p>
        </article>
        <article className="card-surface p-5">
          <p className="text-sm text-muted">Sessions</p>
          <p className="mt-2 font-display text-2xl font-semibold">
            {rows.length}
            <span className="text-base font-medium text-muted"> / {billing.data?.maxSessions ?? "—"}</span>
          </p>
          <p className="mt-1 text-sm text-muted">
            {connected} connected · {needsScan} waiting to scan
          </p>
        </article>
        <article className="card-surface p-5">
          <p className="text-sm text-muted">Sends / day</p>
          <p className="mt-2 font-display text-2xl font-semibold">{billing.data?.sendsPerDay ?? "—"}</p>
          <p className="mt-1 text-sm text-muted">
            {billing.data?.trialEndsAt
              ? `Trial ends ${new Date(billing.data.trialEndsAt).toLocaleString()}`
              : "Plan send cap"}
          </p>
        </article>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="card-surface p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold">Sessions</h2>
            <Link className="text-sm text-accent underline" to="/sessions">
              View all
            </Link>
          </div>
          {rows.length === 0 && !sessions.isLoading ? (
            <p className="text-sm text-muted">No sessions yet. Create one to show a QR code.</p>
          ) : (
            <ul className="divide-y divide-line">
              {rows.slice(0, 5).map((row) => (
                <li key={row.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <Link className="font-medium text-ink hover:underline" to={`/sessions/${row.id}`}>
                      {row.name}
                    </Link>
                    <p className="text-xs text-muted">{row.phoneNumber ?? "No phone yet"}</p>
                  </div>
                  <StatusBadge status={row.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card-surface p-5">
          <h2 className="font-display text-lg font-semibold">Get live</h2>
          <ol className="mt-4 space-y-3 text-sm text-muted">
            <li>1. Create a session and scan the QR with WhatsApp.</li>
            <li>2. Create a session API key. It is shown once.</li>
            <li>3. Send text with `POST /api/v1/send-message`.</li>
            <li>4. Register a webhook for session and message events.</li>
          </ol>
          <Button asChild variant="secondary" className="mt-5">
            <Link to="/docs">Open quickstart</Link>
          </Button>
        </section>
      </div>

      <section className="card-surface p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold">Recent message metadata</h2>
          <Link className="text-sm text-accent underline" to="/messages">
            Message log
          </Link>
        </div>
        {(messages.data?.items.length ?? 0) === 0 ? (
          <p className="text-sm text-muted">No message metadata yet. Bodies are not stored by default.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {messages.data?.items.map((item) => (
              <li key={item.id} className="flex flex-wrap justify-between gap-2 py-3">
                <span>{item.remoteJid ?? "Unknown destination"}</span>
                <span className="text-muted">{new Date(item.createdAt).toLocaleString()}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
