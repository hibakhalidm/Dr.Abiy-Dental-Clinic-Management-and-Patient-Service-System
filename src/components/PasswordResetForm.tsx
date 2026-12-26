"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { LanguageSwitcher, LocalizedContent } from "@/components/LanguageProvider";

export function PasswordResetForm({ token = "" }: { token?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage(""); setError(""); setBusy(true);
    try {
      const response = await fetch(token ? "/api/auth/password-reset/complete" : "/api/auth/password-reset", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(token ? { token, password } : { email }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update your password.");
      setMessage(data.message || "Request received.");
      setEmail(""); setPassword("");
    } catch (submitError) { setError(submitError instanceof Error ? submitError.message : "Please try again."); }
    finally { setBusy(false); }
  }

  return <LocalizedContent><main className="auth-page"><section className="auth-panel" style={{ maxWidth: 480, margin: "40px auto" }}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><Link href="/login" className="text-link">← Back to sign in</Link><LanguageSwitcher /></div><h1>{token ? "Choose a new password" : "Reset your password"}</h1><p>{token ? "Use a password with at least 10 characters." : "We’ll send a one-time reset link if the account is active and email delivery is configured."}</p><form className="form-stack" onSubmit={submit}>{token ? <div className="field"><label htmlFor="new-password">New password</label><input id="new-password" type="password" minLength={10} maxLength={100} required value={password} onChange={(event) => setPassword(event.target.value)} /></div> : <div className="field"><label htmlFor="reset-email">Email address</label><input id="reset-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></div>}{error && <div className="form-error" role="alert">{error}</div>}{message && <div className="demo-box" role="status">{message}</div>}<button className="button" disabled={busy}>{token ? <LockKeyhole size={14} /> : null}{busy ? "Please wait…" : token ? "Update password" : "Send reset link"}<ArrowRight size={14} /></button></form></section></main></LocalizedContent>;
}
