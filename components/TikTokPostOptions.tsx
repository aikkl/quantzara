"use client";

import { useEffect, useRef, useState } from "react";
import type { TikTokCreator, TikTokPostSettings, TikTokPrivacy } from "@/lib/social/tiktok";

const PRIVACY_LABEL: Record<TikTokPrivacy, string> = {
  PUBLIC_TO_EVERYONE: "Everyone", MUTUAL_FOLLOW_FRIENDS: "Friends", FOLLOWER_OF_CREATOR: "Followers", SELF_ONLY: "Only me",
};
const DISCLOSE_HINT = "You need to indicate if your content promotes yourself, a third party, or both.";
const MUSIC_URL = "https://www.tiktok.com/legal/page/global/music-usage-confirmation/en";
const BRANDED_URL = "https://www.tiktok.com/legal/page/global/bc-policy/en";

/** settings: ready to post with these. blocked: why this account can't be posted to yet. */
export type TikTokChoice = { settings: TikTokPostSettings | null; blocked: string | null };
const NOTHING: TikTokChoice = { settings: null, blocked: null };

/**
 * TikTok's own post settings for one account, as TikTok requires them: who is posting, a visibility
 * the creator picks themself (no default), comment / Duet / Stitch switched on by hand, the
 * commercial content disclosure, and the agreement line above the Post button.
 */
export default function TikTokPostOptions({ accountId, name, durationSec, onChange }: {
  accountId: string;
  /** The linked account's name, shown until TikTok answers with the creator's own. */
  name: string;
  durationSec?: number | null; onChange: (accountId: string, choice: TikTokChoice) => void;
}) {
  const [creator, setCreator] = useState<TikTokCreator | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [privacy, setPrivacy] = useState<TikTokPrivacy | "">("");
  const [allow, setAllow] = useState({ comment: false, duet: false, stitch: false });
  const [disclose, setDisclose] = useState(false);
  const [brand, setBrand] = useState({ organic: false, content: false });
  const report = useRef(onChange);
  report.current = onChange;

  // The latest creator info, every time the form shows this account.
  useEffect(() => {
    let off = false;
    setCreator(null);
    setLoadError(null);
    fetch(`/api/tiktok/creator?account=${accountId}`, { cache: "no-store" })
      .then((r) => r.json()).catch(() => ({ error: "Network error. Try again." }))
      .then((r: { creator?: TikTokCreator; error?: string }) => {
        if (off) return;
        if (r.creator) setCreator(r.creator); else setLoadError(r.error || "TikTok didn't answer. Try again.");
      });
    return () => { off = true; };
  }, [accountId, attempt]);

  const tooLong = !!creator && !!durationSec && creator.maxDurationSec > 0 && durationSec > creator.maxDurationSec;
  const undisclosed = disclose && !brand.organic && !brand.content;
  const blocked = loadError ? loadError
    : !creator ? "Checking your TikTok account…"
    : tooLong ? `This video is longer than this TikTok account can post (${creator.maxDurationSec} seconds at most).`
    : !privacy ? "Choose who can see your TikTok post."
    : undisclosed ? DISCLOSE_HINT
    : null;
  const settings: TikTokPostSettings | null = creator && privacy && !blocked ? {
    privacy,
    allowComment: allow.comment && !creator.commentDisabled, allowDuet: allow.duet && !creator.duetDisabled, allowStitch: allow.stitch && !creator.stitchDisabled,
    brandOrganic: disclose && brand.organic, brandContent: disclose && brand.content,
  } : null;

  const snapshot = JSON.stringify({ settings, blocked });
  useEffect(() => { report.current(accountId, JSON.parse(snapshot) as TikTokChoice); }, [accountId, snapshot]);
  useEffect(() => () => report.current(accountId, NOTHING), [accountId]);

  if (loadError) {
    return (
      <div className="tt-box">
        <strong>TikTok @{name}</strong>
        <p className="form-msg error" role="status">{loadError}</p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAttempt((n) => n + 1)}>Check again</button>
      </div>
    );
  }
  if (!creator) return <div className="tt-box"><span className="muted small">Checking TikTok @{name}…</span></div>;

  const branded = disclose && brand.content;
  const interactions = [
    { key: "comment" as const, label: "Comment", off: creator.commentDisabled },
    { key: "duet" as const, label: "Duet", off: creator.duetDisabled },
    { key: "stitch" as const, label: "Stitch", off: creator.stitchDisabled },
  ];

  return (
    <div className="tt-box">
      <div className="tt-head">
        <span className="tt-avatar" aria-hidden="true">
          {creator.avatarUrl ? <img src={creator.avatarUrl} alt="" referrerPolicy="no-referrer" /> : (creator.nickname || "T").charAt(0).toUpperCase()}
        </span>
        <span>
          Posting to TikTok as <strong>{creator.nickname || creator.username}</strong>
          {creator.username && <><br /><span className="muted small">@{creator.username}</span></>}
        </span>
      </div>

      {tooLong && <p className="form-msg error" role="status">{blocked}</p>}

      <div className="field">
        <label htmlFor={`tt-privacy-${accountId}`}>Who can view this video</label>
        <select className="select" id={`tt-privacy-${accountId}`} value={privacy} onChange={(e) => setPrivacy(e.target.value as TikTokPrivacy)}>
          <option value="" disabled>Choose…</option>
          {creator.privacyOptions.map((p) => (
            <option key={p} value={p} disabled={p === "SELF_ONLY" && branded}
              title={p === "SELF_ONLY" && branded ? "Branded content visibility cannot be set to private." : undefined}>
              {PRIVACY_LABEL[p]}
            </option>
          ))}
        </select>
        {branded && creator.privacyOptions.includes("SELF_ONLY") && <span className="muted small">Branded content visibility cannot be set to private.</span>}
      </div>

      <div className="field">
        <span className="tt-label">Allow users to</span>
        <div className="tt-checks">
          {interactions.map((i) => (
            <label key={i.key} className={`publish-check ${i.off ? "is-off" : ""}`} title={i.off ? `${i.label} is turned off in this account's TikTok settings.` : undefined}>
              <input type="checkbox" disabled={i.off} checked={!i.off && allow[i.key]} onChange={(e) => setAllow((a) => ({ ...a, [i.key]: e.target.checked }))} />
              {i.label}
            </label>
          ))}
        </div>
      </div>

      <div className="field">
        <label className="publish-check">
          <input type="checkbox" role="switch" checked={disclose} onChange={(e) => setDisclose(e.target.checked)} />
          <span className="tt-label">Disclose video content</span>
        </label>
        <span className="muted small">Turn on to indicate whether this content promotes yourself, a brand, product or service.</span>
        {disclose && (
          <div className="tt-disclose">
            <label className="publish-check">
              <input type="checkbox" checked={brand.organic} onChange={(e) => setBrand((b) => ({ ...b, organic: e.target.checked }))} />
              <span><strong>Your brand</strong><br /><span className="muted small">You are promoting yourself or your own business.</span></span>
            </label>
            <label className={`publish-check ${privacy === "SELF_ONLY" ? "is-off" : ""}`}
              title={privacy === "SELF_ONLY" ? "Visibility for branded content can't be private." : undefined}>
              <input type="checkbox" disabled={privacy === "SELF_ONLY"} checked={brand.content} onChange={(e) => setBrand((b) => ({ ...b, content: e.target.checked }))} />
              <span><strong>Branded content</strong><br /><span className="muted small">You are promoting another brand or a third party.</span></span>
            </label>
            {privacy === "SELF_ONLY" && <span className="muted small">Visibility for branded content can&apos;t be private. Choose another visibility to use it.</span>}
            {undisclosed && <span className="tt-warn" role="status">{DISCLOSE_HINT}</span>}
            {(brand.organic || brand.content) && (
              <span className="tt-note" role="status">
                Your video will be labeled as &quot;{brand.content ? "Paid partnership" : "Promotional content"}&quot;.
              </span>
            )}
          </div>
        )}
      </div>

      <p className="tt-consent">
        By posting, you agree to TikTok&apos;s{" "}
        {branded && <><a href={BRANDED_URL} target="_blank" rel="noopener noreferrer">Branded Content Policy</a> and{" "}</>}
        <a href={MUSIC_URL} target="_blank" rel="noopener noreferrer">Music Usage Confirmation</a>.
      </p>
    </div>
  );
}
