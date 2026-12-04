import Header from "@/components/Header";
import { type LinkedAccount, listLinked } from "@/lib/social/accounts";
import { configuredMethods } from "@/lib/social/config";
import { requireApproved } from "@/lib/supabase/server";
import { AssignSelect } from "./AssignSelect";
import { UnlinkButton } from "./UnlinkButton";
import "./accounts.css";

function Logo({ id }: { id: "instagram" | "facebook" | "x" }) {
  if (id === "facebook") {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.6-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H7.9v3h2.6V21h3Z" /></svg>;
  }
  return id === "x" ? (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M17.8 3h3.1l-6.8 7.8L22 21h-6.2l-4.9-6.4L5.3 21H2.2l7.3-8.3L2 3h6.4l4.4 5.8L17.8 3Zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5Z" /></svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4.2" /><circle cx="17.4" cy="6.6" r="1" fill="currentColor" stroke="none" /></svg>
  );
}

function AccountList({ accounts }: { accounts: LinkedAccount[] }) {
  if (!accounts.length) return null;
  return (
    <ul className="acct-list">
      {accounts.map((a) => (
        <li key={a.id}>
          <span className="acct-pic" aria-hidden="true">
            {a.picture_url ? <img src={a.picture_url} alt="" referrerPolicy="no-referrer" /> : a.username.charAt(0).toUpperCase()}
          </span>
          <span className="acct-name">@{a.username}</span>
          <AssignSelect accountId={a.id} label={`@${a.username}`} value={a.category} />
          <UnlinkButton accountId={a.id} label={`@${a.username}`} />
        </li>
      ))}
    </ul>
  );
}

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ linked?: string; count?: string; error?: string }> }) {
  const { supabase, user } = await requireApproved();
  const { linked: justLinked, count, error } = await searchParams;
  const linked = await listLinked(supabase, user.id);
  const ready = configuredMethods();
  const igDirect = linked.filter((l) => l.platform === "instagram" && l.via !== "facebook");
  const igViaFb = linked.filter((l) => l.platform === "instagram" && l.via === "facebook");
  const x = linked.filter((l) => l.platform === "x");
  const n = Number(count) || 0;

  return (
    <>
      <Header active="accounts" />
      <main className="container" style={{ paddingTop: 36, paddingBottom: 48, maxWidth: 900 }}>
        <p className="eyebrow">Linked accounts</p>
        <h1 style={{ fontSize: "clamp(1.8rem, 3.4vw, 2.6rem)" }}>Post with one tap</h1>
        <p className="section-blurb">
          Link your accounts once, as many as you like. Every video then has a <strong style={{ color: "var(--text)" }}>Post for me</strong> button:
          pick the accounts and it posts and tracks the links for you.
        </p>
        <p className="muted small" style={{ marginTop: 8 }}>
          Assign an account to a catalog and it only shows (and auto posts) there: an account on Futures Four never appears on Pro Desk.
          Accounts on All catalogs show everywhere.
        </p>

        {justLinked && (
          <p className="form-msg ok" style={{ marginTop: 18 }} role="status">
            ✓ {justLinked === "x" ? "X account linked." : n > 1 ? `${n} Instagram accounts linked.` : "Instagram linked."} You can now post straight from any video.
          </p>
        )}
        {error && <p className="form-msg error" style={{ marginTop: 18 }} role="status">{error}</p>}

        <div className="link-grid">
          <section className={`link-card instagram ${igDirect.length ? "is-linked" : ""}`} aria-labelledby="lk-ig">
            <div className="link-top">
              <span className="link-logo"><Logo id="instagram" /></span>
              <div>
                <h2 id="lk-ig">Instagram login</h2>
                <p className="muted small">One Instagram account at a time</p>
              </div>
              <span className={`badge ${igDirect.length ? "green" : ""}`} style={{ marginLeft: "auto" }}>{igDirect.length ? `${igDirect.length} linked` : "Not linked"}</span>
            </div>

            <AccountList accounts={igDirect} />

            {!igDirect.length && (
              <ol className="link-steps">
                <li>Your Instagram must be a Professional account (Creator or Business). Switch for free in Instagram → Settings → Account type.</li>
                <li>Accept the QuantZara tester invite: Instagram → Settings → Apps and websites → Tester invites.</li>
                <li>Tap Log in with Instagram and approve.</li>
              </ol>
            )}
            {igDirect.length > 0 && (
              <p className="muted small" style={{ margin: 0 }}>
                Instagram asks you to log in: use the account you want to add. Until Meta approves QuantZara, that account must accept the tester
                invite first (Instagram → Settings → Apps and websites → Tester invites).
              </p>
            )}
            {ready.instagram ? (
              <a className={`btn ${igDirect.length ? "btn-ghost" : "btn-cta"} link-btn`} href="/api/connect/instagram">{igDirect.length ? "Add another Instagram account" : "Log in with Instagram"}</a>
            ) : (
              <button className="btn btn-ghost link-btn" disabled>Coming soon</button>
            )}
          </section>

          <section className={`link-card facebook ${igViaFb.length ? "is-linked" : ""}`} aria-labelledby="lk-fb">
            <div className="link-top">
              <span className="link-logo"><Logo id="facebook" /></span>
              <div>
                <h2 id="lk-fb">Facebook login</h2>
                <p className="muted small">All your Instagram accounts at once</p>
              </div>
              <span className={`badge ${igViaFb.length ? "green" : ""}`} style={{ marginLeft: "auto" }}>{igViaFb.length ? `${igViaFb.length} linked` : "Not linked"}</span>
            </div>

            <AccountList accounts={igViaFb} />

            {!igViaFb.length && (
              <ol className="link-steps">
                <li>Make each Instagram account a Professional account (Creator or Business).</li>
                <li>Add each one in <a href="https://business.facebook.com/latest/settings/instagram_account_v2" target="_blank" rel="noopener noreferrer">Meta Business Suite</a>, which connects it to a Facebook Page.</li>
                <li>Tap Log in with Facebook. Every account shows up, with no tester invites. Posts still go to Instagram.</li>
              </ol>
            )}
            {igViaFb.length > 0 && <p className="muted small" style={{ margin: 0 }}>Made a new account? Add it in Meta Business Suite, then tap the button again.</p>}
            {ready.facebook ? (
              <a className={`btn ${igViaFb.length ? "btn-ghost" : "btn-cta"} link-btn`} href="/api/connect/facebook">{igViaFb.length ? "Add new accounts" : "Log in with Facebook"}</a>
            ) : (
              <button className="btn btn-ghost link-btn" disabled>Coming soon</button>
            )}
          </section>

          <section className={`link-card x ${x.length ? "is-linked" : ""}`} aria-labelledby="lk-x">
            <div className="link-top">
              <span className="link-logo"><Logo id="x" /></span>
              <div>
                <h2 id="lk-x">X</h2>
                <p className="muted small">Posts video posts</p>
              </div>
              <span className={`badge ${x.length ? "green" : ""}`} style={{ marginLeft: "auto" }}>{x.length ? `${x.length} linked` : "Not linked"}</span>
            </div>

            <AccountList accounts={x} />

            {!x.length && (
              <ol className="link-steps">
                <li>Tap Link X below.</li>
                <li>Log in to X if asked, then tap Authorize app.</li>
              </ol>
            )}
            {x.length > 0 && <p className="muted small" style={{ margin: 0 }}>To add another X account, switch to it on x.com first, then tap the button.</p>}
            {ready.x ? (
              <a className={`btn ${x.length ? "btn-ghost" : "btn-cta"} link-btn`} href="/api/connect/x">{x.length ? "Link another X account" : "Link X"}</a>
            ) : (
              <button className="btn btn-ghost link-btn" disabled>Coming soon</button>
            )}
          </section>
        </div>

        <p className="muted small" style={{ marginTop: 18 }}>
          QuantZara only posts when you press Post. You can unlink any time, and we never see your password.
        </p>
      </main>
    </>
  );
}
