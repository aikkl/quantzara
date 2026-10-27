import Header from "@/components/Header";
import { listLinked } from "@/lib/social/accounts";
import { configuredPlatforms } from "@/lib/social/config";
import { requireApproved } from "@/lib/supabase/server";
import { UnlinkButton } from "./UnlinkButton";
import "./accounts.css";

const PLATFORMS = [
  {
    id: "instagram" as const,
    name: "Instagram",
    posts: "Reels",
    steps: [
      "Your Instagram must be a Professional account (Creator or Business). Switch for free in Instagram → Settings → Account type.",
      "Accept the QuantZara tester invite: Instagram → Settings → Apps and websites → Tester invites.",
      "Tap Link Instagram below and approve.",
    ],
  },
  {
    id: "x" as const,
    name: "X",
    posts: "video posts",
    steps: ["Tap Link X below.", "Log in to X if asked, then tap Authorize app."],
  },
];

function Logo({ id }: { id: "instagram" | "x" }) {
  return id === "x" ? (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5Z" /></svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4.2" /><circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none" /></svg>
  );
}

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ linked?: string; error?: string }> }) {
  const { supabase, user } = await requireApproved();
  const { linked: justLinked, error } = await searchParams;
  const linked = await listLinked(supabase, user.id);
  const ready = configuredPlatforms();

  return (
    <>
      <Header active="accounts" />
      <main className="container" style={{ paddingTop: 36, paddingBottom: 48, maxWidth: 900 }}>
        <p className="eyebrow">Linked accounts</p>
        <h1 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.6rem)" }}>Post with one tap</h1>
        <p className="section-blurb">
          Link your accounts once. After that, every video has a <strong style={{ color: "var(--text)" }}>Submit post</strong> button that
          posts it for you and tracks the link automatically.
        </p>

        {justLinked && <p className="form-msg ok" style={{ marginTop: 18 }} role="status">✓ {justLinked === "x" ? "X" : "Instagram"} linked. You can now post straight from any video.</p>}
        {error && <p className="form-msg error" style={{ marginTop: 18 }} role="status">{error}</p>}

        <div className="link-grid">
          {PLATFORMS.map((p) => {
            const acct = linked.find((l) => l.platform === p.id);
            return (
              <section key={p.id} className={`link-card ${p.id} ${acct ? "is-linked" : ""}`} aria-labelledby={`lk-${p.id}`}>
                <div className="link-top">
                  <span className="link-logo"><Logo id={p.id} /></span>
                  <div>
                    <h2 id={`lk-${p.id}`}>{p.name}</h2>
                    <p className="muted small">Posts {p.posts}</p>
                  </div>
                  <span className={`badge ${acct ? "green" : ""}`} style={{ marginLeft: "auto" }}>{acct ? "Linked" : "Not linked"}</span>
                </div>

                {acct ? (
                  <div className="stack" style={{ gap: 10 }}>
                    <p className="linked-as">✓ Linked as <strong>@{acct.username}</strong></p>
                    <div className="actions">
                      <a className="btn btn-ghost btn-sm" href={`/api/connect/${p.id}`}>Re-link</a>
                      <UnlinkButton platform={p.id} />
                    </div>
                  </div>
                ) : (
                  <>
                    <ol className="link-steps">
                      {p.steps.map((s) => <li key={s}>{s}</li>)}
                    </ol>
                    {ready[p.id] ? (
                      <a className="btn btn-cta link-btn" href={`/api/connect/${p.id}`}>Link {p.name}</a>
                    ) : (
                      <button className="btn btn-ghost link-btn" disabled>Coming soon</button>
                    )}
                  </>
                )}
              </section>
            );
          })}
        </div>

        <p className="muted small" style={{ marginTop: 18 }}>
          QuantZara only posts when you press Submit post. You can unlink any time, and we never see your password.
        </p>
      </main>
    </>
  );
}
