import type { Metadata } from "next";
import LegalPage, { Contact } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Privacy policy · QuantZara" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy">
      <p>
        QuantZara (quantzara.com) is the distributor portal of TradeZara. Distributors pick trading videos from our catalog, post them to
        their own social media accounts and track each post. This policy explains what we collect, why, and how to delete it.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Your QuantZara account:</strong> your email address, the name you give us, and your password (stored hashed by our login provider; we never see it).</li>
        <li><strong>Your activity:</strong> the videos you claim, the post links you add, and view counts you report.</li>
        <li>
          <strong>Linked social accounts (Instagram, Facebook, X, TikTok):</strong> when you choose to link an account we store its account ID, username,
          profile picture and an access token that lets us post for you. Tokens are encrypted (AES-256-GCM). We never see or store your social media passwords.
        </li>
      </ul>

      <h2>How we use Instagram and Facebook data</h2>
      <ul>
        <li><strong>Profile basics</strong> (instagram_business_basic / instagram_basic): to show which account is linked (username and picture) and to know where to post.</li>
        <li><strong>Publishing</strong> (instagram_business_content_publish / instagram_content_publish): to publish a Reel to the account you pick, only when you press <em>Post</em>. We never post on our own.</li>
        <li><strong>Pages</strong> (pages_show_list, pages_read_engagement, business_management): when you log in with Facebook, to find the Instagram accounts connected to the Facebook Pages you manage. We don&apos;t post to your Pages.</li>
      </ul>
      <h2>How we use TikTok data</h2>
      <p>You link TikTok by logging in on TikTok itself and approving QuantZara. We then use only what you approved:</p>
      <ul>
        <li>
          <strong>What we read</strong> (user.info.basic): your TikTok open ID (the ID TikTok gives QuantZara for your account), your display name
          and your profile picture. We use them to show which account is linked and to post to the right one.
        </li>
        <li>
          <strong>Before each post</strong> (video.publish): your TikTok name, username and picture, the visibility options your account allows,
          whether comments, Duet and Stitch are switched off in your TikTok settings, and the longest video you may post. We show these on
          the post form so you can choose, and we don&apos;t store them.
        </li>
        <li>
          <strong>What we send</strong> (video.publish): the catalog video you picked, the caption you wrote or edited, and the settings you chose
          for that post (who can see it, comments, Duet, Stitch, and any commercial content disclosure). It is sent only when you press
          <em> Post</em>. We never post to TikTok on our own or on a schedule.
        </li>
        <li><strong>What we keep</strong>: the open ID, name, picture and an encrypted access token, until you unlink the account.</li>
      </ul>
      <p>
        We don&apos;t read your TikTok videos, followers, likes, comments or messages. To remove access, press <strong>Unlink</strong> on the{" "}
        <a href="/accounts">Linked accounts</a> page: we delete the stored token and details at once and tell TikTok to revoke QuantZara&apos;s access.
        You can also remove QuantZara inside TikTok: Settings and privacy → Security &amp; permissions → Manage app permissions.
      </p>

      <p>We don&apos;t read your messages, followers or other content, we don&apos;t use your data for ads, and we never sell it.</p>

      <h2>Who else handles your data</h2>
      <ul>
        <li><strong>Supabase</strong> stores your account and our database.</li>
        <li><strong>Cloudflare R2</strong> stores catalog videos and thumbnails.</li>
        <li><strong>Vercel</strong> hosts the website.</li>
        <li><strong>Instagram, Facebook, X and TikTok</strong> receive the videos and captions you choose to post.</li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        Linked account tokens are kept until you unlink the account, then deleted immediately. Your account and activity are kept while your account
        is open. You can ask us to delete everything at any time; see <a href="/data-deletion">Delete your data</a>.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>Unlink any account on the Linked accounts page; its token is deleted at once.</li>
        <li>
          Remove QuantZara from Instagram (Settings → Apps and websites), Facebook (Settings → Business integrations) or TikTok
          (Settings and privacy → Security &amp; permissions → Manage app permissions) at any time.
        </li>
        <li>Ask for a copy of your data, a correction, or deletion by contacting us.</li>
      </ul>

      <h2>Children</h2>
      <p>QuantZara is for adults (18+). We don&apos;t knowingly collect data from anyone under 18.</p>

      <h2>Changes</h2>
      <p>If we change this policy we&apos;ll update the date above.</p>

      <h2>Contact</h2>
      <p>Questions or requests: <Contact />.</p>
    </LegalPage>
  );
}
