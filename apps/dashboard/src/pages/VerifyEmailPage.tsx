import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { LoadingState } from "@/components/feedback/states";
import { api, ApiError } from "@/lib/api-client";

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [message, setMessage] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (!token) {
      setStatus("error");
      setMessage("Missing verification token.");
      return;
    }
    if (started.current) return;
    started.current = true;
    void api("/api/v1/auth/verify-email", {
      method: "POST",
      json: { token },
      token: null,
      skipAuthRefresh: true,
    })
      .then(() => setStatus("ok"))
      .catch((err) => {
        setStatus("error");
        setMessage(err instanceof ApiError ? err.message : "Verification failed");
      });
  }, [token]);

  return (
    <AuthLayout title="Email verification">
      {status === "loading" ? <LoadingState label="Verifying email…" /> : null}
      {status === "ok" ? (
        <p className="text-muted">
          Email verified.{" "}
          <Link className="text-accent underline" to="/login">
            Sign in
          </Link>
        </p>
      ) : null}
      {status === "error" ? (
        <p className="text-warn" role="alert">
          {message}
        </p>
      ) : null}
    </AuthLayout>
  );
}
