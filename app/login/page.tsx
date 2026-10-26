"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setMsg(null);
    const { error } = await createClient().auth.signInWithPassword({
      email: String(f.get("email") ?? "").trim(),
      password: String(f.get("password") ?? ""),
    });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.message });
    router.push("/catalog");
    router.refresh();
  }

  async function onReset() {
    const email = (document.getElementById("email") as HTMLInputElement).value.trim();
    if (!email) return setMsg({ ok: false, text: "Type your email above first." });
    const { error } = await createClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}/auth/callback?next=/account`,
    });
    setMsg(error ? { ok: false, text: error.message } : { ok: true, text: "Check your email for a reset link." });
  }

  return (
    <main className="narrow">
      <Link className="brand" href="/" style={{ marginBottom: 28 }}>
        <span className="brand-mark">QZ</span><span>QuantZara</span>
      </Link>
      <div className="panel stack">
        <div>
          <p className="eyebrow">Distributors</p>
          <h1 style={{ fontSize: "1.7rem" }}>Log in</h1>
        </div>
        <form className="stack" onSubmit={onSubmit}>
          <div className="field"><label htmlFor="email">Email</label><input className="input" id="email" name="email" type="email" required autoComplete="email" /></div>
          <div className="field"><label htmlFor="password">Password</label><input className="input" id="password" name="password" type="password" required autoComplete="current-password" /></div>
          {msg && <p className={`form-msg ${msg.ok ? "ok" : "error"}`} role="status">{msg.text}</p>}
          <button className="btn btn-cta" type="submit" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
        </form>
        <div className="muted small" style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <button type="button" onClick={onReset} style={{ background: "none", border: 0, color: "var(--accent-soft)", cursor: "pointer", padding: 0, font: "inherit" }}>Forgot password?</button>
          <span>New here? <Link href="/signup" style={{ color: "var(--accent-soft)" }}>Apply</Link></span>
        </div>
      </div>
    </main>
  );
}
