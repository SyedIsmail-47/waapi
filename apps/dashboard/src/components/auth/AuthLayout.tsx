import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { BRAND_NAME } from "@/brand";

export function AuthLayout({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      <aside className="hidden flex-col justify-between bg-[#0d2a26] px-10 py-12 text-white lg:flex">
        <div>
          <p className="text-sm font-medium uppercase tracking-[0.18em] text-teal-200/80">
            WhatsApp API
          </p>
          <p className="mt-4 font-display text-4xl font-semibold">{BRAND_NAME}</p>
          <p className="mt-4 max-w-md text-sm leading-6 text-teal-50/80">
            Connect a number by QR, send text through the HTTP API, and receive signed webhooks
            from one operator console.
          </p>
        </div>
        <p className="max-w-md text-xs leading-5 text-teal-100/70">
          Unofficial product. Not affiliated with WhatsApp or Meta. Linking a number carries ban
          risk.
        </p>
      </aside>
      <main className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-6">
          <header className="space-y-2">
            <Link to="/login" className="font-display text-2xl font-semibold text-ink lg:hidden">
              {BRAND_NAME}
            </Link>
            <h1 className="font-display text-3xl font-semibold text-ink">{title}</h1>
            {description ? <p className="text-sm text-muted">{description}</p> : null}
          </header>
          {children}
        </div>
      </main>
    </div>
  );
}
