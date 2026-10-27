// Looping CSS-only preview of one-tap posting: accounts linked, Submit post pressed,
// each platform uploads, processes and lands on "Posted".

const STEPS = [
  { n: "1", title: "Link your accounts once", text: "Tap Link Instagram and Link X. Approve once and you're set." },
  { n: "2", title: "Pick a video", text: "Choose any video in your style. The caption and hashtags are already written." },
  { n: "3", title: "Tap Submit post", text: "Choose where it goes and hit one button. No downloading, no re-uploading." },
  { n: "4", title: "Posted and tracked", text: "We publish it for you and add the link to My posts automatically." },
];

function Row({ name, handle, cls }: { name: string; handle: string; cls: string }) {
  return (
    <div className={`ot-job ${cls}`}>
      <span className="ot-logo" aria-hidden="true" />
      <div className="ot-job-main">
        <div className="ot-job-top">
          <strong>{name}</strong>
          <span className="ot-status">
            <span className="s1">Uploading…</span>
            <span className="s2">Processing…</span>
            <span className="s3">Posted ✓</span>
          </span>
        </div>
        <span className="muted small">{handle}</span>
        <span className="ot-bar"><i /></span>
      </div>
    </div>
  );
}

export default function OneTapDemo() {
  return (
    <div className="onetap">
      <ol className="ot-steps">
        {STEPS.map((s) => (
          <li key={s.n}>
            <span className="ot-n grad-text">{s.n}</span>
            <div>
              <h3>{s.title}</h3>
              <p className="muted small">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="ot-card" aria-hidden="true">
        <div className="ot-head">
          <strong>Post to my accounts</strong>
          <span className="badge green">2 linked</span>
        </div>
        <div className="ot-targets">
          <span className="ot-target ig"><b>✓</b> Instagram Reels</span>
          <span className="ot-target x"><b>✓</b> X</span>
        </div>
        <div className="ot-caption">
          <span />
          <span />
          <em>#trading #futures #tradezara</em>
        </div>
        <div className="ot-submit">Submit post<span className="ot-tap" /></div>
        <div className="ot-jobs">
          <Row name="Instagram Reels" handle="@yourchannel" cls="ig" />
          <Row name="X" handle="@yourchannel" cls="x" />
        </div>
        <div className="ot-done">
          <svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24" /><path d="M15 27l7 7 15-16" /></svg>
          Posted! Links added to My posts.
        </div>
      </div>
    </div>
  );
}
