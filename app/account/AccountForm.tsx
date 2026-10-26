"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";

export default function AccountForm({ profile }: { profile: Profile }) {
  const router = useRouter();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.from("profiles").update({
      full_name: get("full_name"), handles: get("handles"), languages: get("languages"),
    }).eq("id", profile.id);
    let pwError = null;
    const password = String(f.get("password") ?? "");
    if (!error && password) ({ error: pwError } = await supabase.auth.updateUser({ password }));
    setBusy(false);
    const err = error ?? pwError;
    setMsg(err ? { ok: false, text: err.message } : { ok: true, text: "Saved." });
    if (!err) router.refresh();
  }

  return (
    <form className="panel stack" onSubmit={onSubmit}>
      <div>
        <p className="eyebrow">Account</p>
        <h1 style={{ fontSize: "1.7rem" }}>My details</h1>
        <p className="muted small" style={{ marginTop: 6 }}>{profile.email}</p>
      </div>
      <div className="field"><label htmlFor="full_name">Full name</label><input className="input" id="full_name" name="full_name" defaultValue={profile.full_name} /></div>
      <div className="field"><label htmlFor="handles">Your channels</label><textarea className="textarea" id="handles" name="handles" defaultValue={profile.handles} /></div>
      <div className="field"><label htmlFor="languages">Languages</label><input className="input" id="languages" name="languages" defaultValue={profile.languages} /></div>
      <div className="field"><label htmlFor="password">New password (optional)</label><input className="input" id="password" name="password" type="password" minLength={8} autoComplete="new-password" /></div>
      {msg && <p className={`form-msg ${msg.ok ? "ok" : "error"}`} role="status">{msg.text}</p>}
      <button className="btn btn-cta" type="submit" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
    </form>
  );
}
