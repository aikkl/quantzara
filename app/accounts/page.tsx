import Header from "@/components/Header";
import { type LinkedAccount, listLinked } from "@/lib/social/accounts";
import { configuredMethods } from "@/lib/social/config";
import { requireApproved } from "@/lib/supabase/server";
import { AccountPic } from "./AccountPic";
import { AssignSelect } from "./AssignSelect";
import { UnlinkButton } from "./UnlinkButton";
import "./accounts.css";

function Logo({ id }: { id: "instagram" | "facebook" | "x" | "tiktok" }) {
  if (id === "tiktok") {
    return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" /></svg>;
  }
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
          <AccountPic url={a.picture_url} name={a.username} />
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
  const tiktok = linked.filter((l) => l.platform === "tiktok");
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
            ✓ {justLinked === "x" ? "X account linked." : justLinked === "tiktok" ? "TikTok account linked." : n > 1 ? `${n} Instagram accounts linked.` : "Instagram linked."} You can now post straight from any video.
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

          <section className={`link-card tiktok ${tiktok.length ? "is-linked" : ""}`} aria-labelledby="lk-tt">
            <div className="link-top">
              <span className="link-logo"><Logo id="tiktok" /></span>
              <div>
                <h2 id="lk-tt">TikTok</h2>
                <p className="muted small">Posts videos to your profile</p>
              </div>
              <span className={`badge ${tiktok.length ? "green" : ""}`} style={{ marginLeft: "auto" }}>{tiktok.length ? `${tiktok.length} linked` : "Not linked"}</span>
            </div>

            <AccountList accounts={tiktok} />

            {!tiktok.length && (
              <ol className="link-steps">
                <li>Tap Link TikTok below.</li>
                <li>Log in to TikTok if asked, then tap Continue to let QuantZara post for you.</li>
                <li>On each video you choose who can see the post, and whether to allow comments, Duet and Stitch.</li>
              </ol>
            )}
            <p className="muted small" style={{ margin: 0 }}>
              Until TikTok approves QuantZara, posts can only go up as Only me, and your TikTok account must be set to private
              (TikTok → Settings → Privacy).{tiktok.length > 0 && " To add another account, switch to it on tiktok.com first, then tap the button."}
            </p>
            {ready.tiktok ? (
              <a className={`btn ${tiktok.length ? "btn-ghost" : "btn-cta"} link-btn`} href="/api/connect/tiktok">{tiktok.length ? "Link another TikTok account" : "Link TikTok"}</a>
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
