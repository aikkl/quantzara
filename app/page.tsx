import Link from "next/link";
import Header from "@/components/Header";
import OneTapDemo from "@/components/OneTapDemo";
import ProcessDemo from "@/components/ProcessDemo";
import { LANES } from "@/lib/lanes";
import { getSession } from "@/lib/supabase/server";
import Dashboard from "./Dashboard";
import Workspaces from "./Workspaces";
import "./landing.css";

// The home page still shows the original five styles, numbered 01 to 05.
const HOME_LANES = LANES.filter((l) => l.id !== "rihan" && l.id !== "founderx" && l.id !== "foundersoft" && l.id !== "zerosix" && l.id !== "founderquant")
  .map((l, i) => ({ ...l, num: String(i + 1).padStart(2, "0") }));

const REASONS = [
  { icon: "▶", title: "The videos are already made", text: "Every video is edited, branded and ready to post. You never open an editor." },
  { icon: "#", title: "Captions and hashtags included", text: "Each video comes with a caption and hashtags. One click copies them." },
  { icon: "✓", title: "Tracking in one place", text: "Paste your post link once. Your views and review status live on one page." },
];

export default async function Home({ searchParams }: { searchParams: Promise<{ tour?: string }> }) {
  const { supabase, user, profile } = await getSession();
  const approved = profile && (profile.status === "approved" || profile.role === "admin");
  if (user && profile && approved && !(await searchParams).tour) {
    // Admins pick a workspace (Social media or Manga); distributors go straight to their dashboard.
    if (profile.role === "admin") return <Workspaces profile={profile} />;
    return <Dashboard supabase={supabase} userId={user.id} profile={profile} />;
  }
  const primary = !user
    ? { href: "/signup", label: "Apply to distribute" }
    : approved
      ? { href: "/catalog", label: "Open the catalog" }
      : { href: "/pending", label: "Check my application" };

  return (
    <>
      <Header />
      <main>
        <section className="hero">
          <div>
            <p className="eyebrow">The TradeZara distributor portal</p>
            <h1>Post our videos.<br /><span className="grad-text">Grow with TradeZara.</span></h1>
            <p className="lede">
              QuantZara is where our content distributors pick trading videos, post them on their channels and
              track every post. Five content styles, one catalog, ready to post.
            </p>
            <div className="hero-actions">
              <Link className="btn btn-cta" href={primary.href}>{primary.label}</Link>
              {!user && <Link className="btn btn-ghost" href="/login">I already have an account</Link>}
            </div>
          </div>
          <div className="hero-art" aria-hidden="true">
            <img className="host blend" src="/assets/host/pose-arms-crossed.webp" alt="" />
            <img className="anime" src="/assets/anime/akane-wave.webp" alt="" />
          </div>
        </section>

        <div className="container">
          <section className="section" aria-labelledby="goal">
            <p className="eyebrow">The goal</p>
            <h2 id="goal" className="sr-only">Our goal</h2>
            <div className="panel goal">
              <div className="goal-num grad-text">200<small>videos a day</small></div>
              <div>
                <h3>200 posts a day, across five content styles.</h3>
                <p className="muted">
                  Anime lessons, pro breakdowns, other languages, trader stories and TradeZara product videos.
                  Together, our distributors put TradeZara in front of new traders every single day.
                </p>
                <div className="chips">
                  {HOME_LANES.map((l) => <span className="badge violet" key={l.id}>{l.kicker}</span>)}
                </div>
              </div>
            </div>
          </section>

          <section className="section" aria-labelledby="easy">
            <p className="eyebrow">Why it&apos;s easy</p>
            <h2 id="easy">You post. We do the rest.</h2>
            <div className="reasons">
              {REASONS.map((r) => (
                <div className="panel reason" key={r.title}>
                  <span className="ico-wrap" aria-hidden="true">{r.icon}</span>
                  <h3>{r.title}</h3>
                  <p className="muted small">{r.text}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="section" aria-labelledby="how">
            <p className="eyebrow">How it works</p>
            <h2 id="how">From catalog to posted in a few clicks</h2>
            <p className="section-blurb">Once you&apos;re approved: pick a video, download it, copy the caption and hashtags, post it, and drop your link.</p>
            <ProcessDemo />
          </section>

          <section className="section" aria-labelledby="onetap">
            <p className="eyebrow">New · One-tap posting</p>
            <h2 id="onetap">Link once. Post with one tap.</h2>
            <p className="section-blurb">
              Connect your Instagram and X once. After that, every video has a Submit post button: we upload it,
              publish it on your accounts and track the link for you.
            </p>
            <OneTapDemo />
          </section>

          <section className="section" aria-labelledby="sides">
            <p className="eyebrow">The catalog</p>
            <h2 id="sides">Five content styles</h2>
            <p className="section-blurb">Pick the style that fits your audience, or post across all of them.</p>
            <div className="lanes">
              {HOME_LANES.map((l) => (
                <div className="lane" key={l.id}>
                  <img className={l.id === "anime" ? "" : "blend"} src={l.art} alt="" />
                  <div className="lane-meta">
                    <p className="eyebrow" style={{ margin: 0 }}><span className="num">{l.num}</span> {l.kicker}</p>
                    <h3>{l.title}</h3>
                    <p className="muted small">{l.blurb}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {!user && (
            <section className="section" style={{ textAlign: "center" }}>
              <h2>Ready to post with us?</h2>
              <p className="muted" style={{ margin: "8px 0 20px" }}>Apply in two minutes. We review every application.</p>
              <Link className="btn btn-cta" href="/signup">Apply to distribute</Link>
            </section>
          )}
        </div>
      </main>

      <footer className="footer">
        QuantZara is the distributor portal of <a href="https://tradezara.com" target="_blank" rel="noopener">TradeZara</a>.
        Educational content only, not financial advice.
        <span className="footer-links"><a href="/privacy">Privacy</a> · <a href="/terms">Terms</a> · <a href="/data-deletion">Delete your data</a></span>
      </footer>
    </>
  );
}
