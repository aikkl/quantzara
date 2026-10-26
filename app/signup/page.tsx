"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    setMsg(null);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({
      email: get("email"),
      password: String(f.get("password") ?? ""),
      options: {
        emailRedirectTo: `${location.origin}/auth/callback?next=/pending`,
        data: { full_name: get("full_name"), pitch: get("pitch") },
      },
    });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.message });
    if (data.session) return router.push("/pending");
    setMsg({ ok: true, text: "Check your email to confirm your address. After that we'll review your application." });
  }

  return (
    <main className="narrow">
      <Link className="brand" href="/" style={{ marginBottom: 28 }}>
        <span className="brand-mark">QZ</span><span>QuantZara</span>
      </Link>
      <div className="panel stack">
        <div>
          <p className="eyebrow">Apply</p>
          <h1 style={{ fontSize: "1.7rem" }}>Become a distributor</h1>
          <p className="muted small" style={{ marginTop: 6 }}>We review every application. You'll get catalog access once approved.</p>
        </div>
        <form className="stack" onSubmit={onSubmit}>
          <div className="field"><label htmlFor="full_name">Full name</label><input className="input" id="full_name" name="full_name" required autoComplete="name" /></div>
          <div className="field"><label htmlFor="email">Email</label><input className="input" id="email" name="email" type="email" required autoComplete="email" /></div>
          <div className="field"><label htmlFor="password">Password</label><input className="input" id="password" name="password" type="password" minLength={8} required autoComplete="new-password" /></div>
          <div className="field">
            <label htmlFor="pitch">Why do you want to join us?</label>
            <textarea className="textarea" id="pitch" name="pitch" required placeholder="Tell us a bit about you and where you'd post our videos." />
          </div>
          {msg && <p className={`form-msg ${msg.ok ? "ok" : "error"}`} role="status">{msg.text}</p>}
          <button className="btn btn-cta" type="submit" disabled={busy}>{busy ? "Sending…" : "Send application"}</button>
        </form>
        <p className="muted small">Already applied? <Link href="/login" style={{ color: "var(--accent-soft)" }}>Log in</Link></p>
      </div>
    </main>
  );
}
